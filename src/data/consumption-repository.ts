import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { ConsumptionRecord } from '../domain/reports';
import { supabase } from '../lib/supabase';

type QueueItem = ConsumptionRecord & { userId?: string; attempts?: number };
const RECORDS_KEY = 'hydroos:consumption:v1';
const QUEUE_KEY = 'hydroos:offline-sync:v1';
async function getJson<T>(key: string, fallback: T): Promise<T> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}
export async function listConsumption(userId?: string): Promise<ConsumptionRecord[]> {
  const local = await getJson<ConsumptionRecord[]>(RECORDS_KEY, []);
  if (!supabase || !userId) return local;
  const { data, error } = await supabase.from('consumption_logs')
    .select('id,recorded_at,volume_ml,water_type,source,is_example').eq('user_id', userId).order('recorded_at', { ascending: true });
  if (error || !data) return local;
  const merged = new Map(local.map((item) => [item.id, item]));
  for (const row of data) merged.set(row.id, { id: row.id, timestamp: row.recorded_at, volumeMl: row.volume_ml, waterType: row.water_type, source: row.source, isExample: row.is_example });
  const records = [...merged.values()].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  await AsyncStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  return records;
}
export async function hasConsumptionConsent(userId: string): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.from('user_consents').select('granted')
    .eq('user_id', userId).eq('consent_type', 'privacidade_consumo')
    .order('recorded_at', { ascending: false }).limit(1).maybeSingle();
  return !error && data?.granted === true;
}
export async function recordConsumption(input: Omit<ConsumptionRecord, 'id' | 'timestamp'> & { id?: string; timestamp?: string }, userId?: string): Promise<ConsumptionRecord> {
  if (!Number.isFinite(input.volumeMl) || input.volumeMl <= 0) throw new Error('O volume precisa ser maior que zero.');
  const record: ConsumptionRecord = { ...input, id: input.id ?? Crypto.randomUUID(), timestamp: input.timestamp ?? new Date().toISOString() };
  const current = await listConsumption();
  if (!current.some((item) => item.id === record.id)) await AsyncStorage.setItem(RECORDS_KEY, JSON.stringify([...current, record]));
  const queue = await getJson<QueueItem[]>(QUEUE_KEY, []);
  if (userId && await hasConsumptionConsent(userId) && !queue.some((item) => item.id === record.id)) {
    queue.push({ ...record, userId, attempts: 0 }); await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    await syncPending(userId);
  }
  return record;
}
export async function pendingCount(): Promise<number> { return (await getJson<QueueItem[]>(QUEUE_KEY, [])).length; }
export async function migrateLocalRecords(userId: string): Promise<{ migrated: number }> {
  if (!await hasConsumptionConsent(userId)) throw new Error('Ative o consentimento de privacidade de consumo antes de migrar seus registros.');
  const local = await listConsumption();
  const queue = await getJson<QueueItem[]>(QUEUE_KEY, []);
  const existing = new Set(queue.map((item) => item.id));
  for (const record of local) if (!existing.has(record.id)) queue.push({ ...record, userId, attempts: 0 });
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  await syncPending(userId);
  return { migrated: local.length };
}
export async function syncPending(userId: string): Promise<number> {
  if (!supabase) return 0;
  const queue = await getJson<QueueItem[]>(QUEUE_KEY, []);
  let synced = 0;
  const remaining: QueueItem[] = [];
  for (const item of queue) {
    if (item.userId !== userId) { remaining.push(item); continue; }
    const { error } = await supabase.from('consumption_logs').upsert({ id: item.id, user_id: userId, recorded_at: item.timestamp, volume_ml: item.volumeMl, water_type: item.waterType, source: item.source, is_example: item.isExample }, { onConflict: 'id' });
    if (error) remaining.push({ ...item, attempts: (item.attempts ?? 0) + 1 }); else synced += 1;
  }
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
  return synced;
}
export async function exportAccountData(): Promise<Record<string, unknown>> {
  if (!supabase) return { exported_at: new Date().toISOString(), consumption_logs: await listConsumption() };
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { exported_at: new Date().toISOString(), consumption_logs: await listConsumption() };
  const requests = await Promise.all([
    supabase.from('profiles').select('display_name,plan,theme,light_mode,daily_goal_ml,created_at,updated_at').eq('id', user.id).maybeSingle(),
    supabase.from('user_consents').select('consent_type,granted,recorded_at,revoked_at,source').eq('user_id', user.id).order('recorded_at'),
    supabase.from('consumption_logs').select('id,recorded_at,volume_ml,water_type,source,is_example,created_at').eq('user_id', user.id).order('recorded_at'),
    supabase.from('water_labels').select('id,ph,calcium_mg_l,magnesium_mg_l,sodium_mg_l,potassium_mg_l,bicarbonate_mg_l,fluoride_mg_l,nitrate_mg_l,evaporation_residue_mg_l,source,classification,label_date,image_path,is_example,created_at,updated_at').eq('user_id', user.id),
    supabase.from('quiz_attempts').select('id,track_id,mode,total_questions,correct_answers,score_percent,passed,answers,created_at').eq('user_id', user.id),
    supabase.from('quiz_review_schedule').select('question_id,due_at,interval_days,completed_at').eq('user_id', user.id),
    supabase.from('quiz_track_certificates').select('track_id,verification_code,issued_at').eq('user_id', user.id),
    supabase.from('video_progress').select('video_id,watched,position_seconds,updated_at').eq('user_id', user.id),
    supabase.from('pdf_progress').select('pdf_id,last_page,bookmarks,notes,updated_at').eq('user_id', user.id),
  ]);
  const failed = requests.some((result) => result.error);
  if (failed) throw new Error('Não foi possível exportar todos os dados. Tente novamente quando estiver conectado.');
  return { exported_at: new Date().toISOString(), profile: requests[0].data, user_consents: requests[1].data, consumption_logs: requests[2].data, water_labels: requests[3].data, quiz_attempts: requests[4].data, quiz_review_schedule: requests[5].data, quiz_track_certificates: requests[6].data, video_progress: requests[7].data, pdf_progress: requests[8].data };
}
