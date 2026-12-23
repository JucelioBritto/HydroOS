import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
async function listAllFiles(storage: ReturnType<ReturnType<typeof createClient>['storage']['from']>, folder: string): Promise<string[]> {
  const files: string[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await storage.list(folder, { limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw error;
    const entries = data ?? [];
    for (const entry of entries) {
      const path = `${folder}/${entry.name}`;
      if (entry.id === null) files.push(...await listAllFiles(storage, path));
      else files.push(path);
    }
    if (entries.length < 1000) break;
    offset += 1000;
  }
  return files;
}
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return Response.json({ error: 'Método não permitido.' }, { status: 405, headers: cors });
  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return Response.json({ error: 'Sessão necessária.' }, { status: 401, headers: cors });
  let body: { confirm?: boolean; confirmationText?: string };
  try { body = await req.json(); } catch { return Response.json({ error: 'Solicitação inválida.' }, { status: 400, headers: cors }); }
  if (body.confirm !== true || body.confirmationText !== 'EXCLUIR MINHA CONTA') return Response.json({ error: 'Confirmação em duas etapas necessária.' }, { status: 400, headers: cors });
  const url = Deno.env.get('SUPABASE_URL'); const anon = Deno.env.get('SUPABASE_ANON_KEY'); const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anon || !service) return Response.json({ error: 'Serviço não configurado.' }, { status: 503, headers: cors });
  const caller = createClient(url, anon, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
  const { data: { user }, error: authError } = await caller.auth.getUser();
  if (authError || !user) return Response.json({ error: 'Sessão inválida ou expirada.' }, { status: 401, headers: cors });
  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { error: auditError } = await admin.from('audit_logs').insert({ actor_user_id: null, action: 'account_deletion_requested', entity_type: 'user', entity_id: null, details: { request_source: 'self_service' } });
  if (auditError) return Response.json({ error: 'Não foi possível registrar a solicitação com segurança. A conta não foi excluída.' }, { status: 500, headers: cors });
  const bucket = admin.storage.from('labels-private');
  let labelPaths: string[];
  try { labelPaths = await listAllFiles(bucket, user.id); }
  catch { return Response.json({ error: 'Não foi possível listar os arquivos privados. A conta não foi excluída.' }, { status: 500, headers: cors }); }
  for (let offset = 0; offset < labelPaths.length; offset += 100) {
    const { error: fileDeleteError } = await bucket.remove(labelPaths.slice(offset, offset + 100));
    if (fileDeleteError) return Response.json({ error: 'Não foi possível limpar os arquivos privados. A conta não foi excluída.' }, { status: 500, headers: cors });
  }
  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) return Response.json({ error: 'A exclusão foi solicitada, mas não foi concluída. Fale com o suporte.' }, { status: 500, headers: cors });
  await admin.from('audit_logs').insert({ actor_user_id: null, action: 'account_deleted', entity_type: 'user', entity_id: null, details: { personal_data_removed: true, request_source: 'self_service' } });
  return Response.json({ deleted: true }, { status: 200, headers: cors });
});
