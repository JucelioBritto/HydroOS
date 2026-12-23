import { requireSupabase } from '../lib/supabase';
import { RegistrationConsent, validateRegistrationConsent } from '../domain/quiz';
import { makeRedirectUri } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

WebBrowser.maybeCompleteAuthSession();

export async function registerWithEmail(email: string, password: string, consent: RegistrationConsent) {
  const validation = validateRegistrationConsent(consent);
  if (!validation.valid) throw new Error(validation.errors.join(' '));
  if (password.length < 10) throw new Error('A senha precisa ter pelo menos 10 caracteres.');
  const client = requireSupabase();
  const { data, error } = await client.auth.signUp({ email: email.trim().toLowerCase(), password, options: { data: {
    terms_of_use_consent: consent.termsOfUse, age_18_consent: consent.age18,
    consumption_privacy_consent: consent.consumptionPrivacy, location_privacy_consent: consent.locationPrivacy,
    marketing_consent: consent.marketing,
  } } });
  if (error) throw new Error('Não foi possível criar sua conta. Confira os dados e tente novamente.');
  return data;
}
export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await requireSupabase().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error) throw new Error('Não foi possível entrar. Verifique seu e-mail e senha.'); return data;
}
export async function signInWithGoogle() {
  const client = requireSupabase();
  const redirectTo = makeRedirectUri({ scheme: 'hydroos', path: 'auth/callback' });
  const { data, error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: Platform.OS !== 'web' } });
  if (error) throw new Error('Não foi possível iniciar o acesso com Google.');
  if (Platform.OS !== 'web' && data.url) {
    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type === 'success') {
      const code = new URL(result.url).searchParams.get('code');
      if (code) { const { error: exchangeError } = await client.auth.exchangeCodeForSession(code); if (exchangeError) throw new Error('Não foi possível concluir a autenticação Google.'); }
    }
  }
  return data;
}
export async function requestPasswordReset(email: string) {
  const { error } = await requireSupabase().auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: 'hydroos://auth/reset-password' });
  if (error) throw new Error('Não foi possível solicitar a recuperação agora. Tente novamente.');
}
export async function signOut() { const { error } = await requireSupabase().auth.signOut(); if (error) throw new Error('Não foi possível sair da conta agora.'); }
export async function hasRequiredConsents(userId: string): Promise<boolean> {
  const client = requireSupabase();
  const { data, error } = await client.from('user_consents').select('consent_type,granted')
    .eq('user_id', userId).in('consent_type', ['termos_uso', 'maior_18'])
    .order('recorded_at', { ascending: false }).limit(10);
  if (error || !data) return false;
  const latest = new Map<string, boolean>();
  for (const row of data) if (!latest.has(row.consent_type)) latest.set(row.consent_type, row.granted);
  return latest.get('termos_uso') === true && latest.get('maior_18') === true;
}
export async function recordConsent(consentType: 'termos_uso' | 'maior_18' | 'privacidade_consumo' | 'marketing' | 'privacidade_localizacao', granted: boolean) {
  const client = requireSupabase();
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) throw new Error('Entre na sua conta para atualizar este consentimento.');
  const { error } = await client.from('user_consents').insert({ user_id: user.id, consent_type: consentType, granted });
  if (error) throw new Error('Não foi possível registrar a alteração de consentimento.');
}
export async function currentUserId(): Promise<string | null> { const { data } = await requireSupabase().auth.getUser(); return data.user?.id ?? null; }
export async function assertAdminMfaAal2(): Promise<boolean> {
  const client = requireSupabase();
  const [{ data: role }, { data: assurance }] = await Promise.all([
    client.rpc('has_role', { uid: (await client.auth.getUser()).data.user?.id, wanted_role: 'admin' }),
    client.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  return role === true && assurance?.currentLevel === 'aal2';
}
export async function hasAdminRole(): Promise<boolean> {
  const client = requireSupabase();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) return false;
  const { data, error: roleError } = await client.rpc('has_role', { uid: user.id, wanted_role: 'admin' });
  return !roleError && data === true;
}
export async function enrollAdminTotp() {
  if (!await hasAdminRole()) throw new Error('Apenas um usuário admin pode configurar MFA administrativo.');
  const { data, error } = await requireSupabase().auth.mfa.enroll({ factorType: 'totp', friendlyName: 'HydroOS Admin' });
  if (error) throw new Error('Não foi possível iniciar o cadastro do autenticador.');
  return { factorId: data.id, secret: data.totp.secret, uri: data.totp.uri };
}
export async function verifyAdminTotp(factorId: string, code: string) {
  if (!/^\d{6}$/.test(code)) throw new Error('Informe o código de 6 dígitos do autenticador.');
  const client = requireSupabase();
  const { data: challenge, error: challengeError } = await client.auth.mfa.challenge({ factorId });
  if (challengeError) throw new Error('Não foi possível validar o autenticador.');
  const { error } = await client.auth.mfa.verify({ factorId, challengeId: challenge.id, code });
  if (error) throw new Error('Código incorreto ou expirado. Confira o autenticador e tente novamente.');
  if (!await assertAdminMfaAal2()) throw new Error('A sessão não alcançou o nível MFA exigido para o painel.');
}
