import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return Response.json({ error: 'Método não permitido.' }, { status: 405, headers: cors });
  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return Response.json({ error: 'Entre na conta para abrir este material.' }, { status: 401, headers: cors });
  let body: { documentId?: string };
  try { body = await req.json(); } catch { return Response.json({ error: 'Solicitação inválida.' }, { status: 400, headers: cors }); }
  if (!body.documentId || !/^[0-9a-f-]{36}$/i.test(body.documentId)) return Response.json({ error: 'Documento inválido.' }, { status: 400, headers: cors });
  const url = Deno.env.get('SUPABASE_URL'); const anon = Deno.env.get('SUPABASE_ANON_KEY'); const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anon || !service) return Response.json({ error: 'Serviço não configurado.' }, { status: 503, headers: cors });
  const userClient = createClient(url, anon, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return Response.json({ error: 'Sessão inválida.' }, { status: 401, headers: cors });
  const admin = createClient(url, service, { auth: { persistSession: false } });
  const [{ data: doc, error: docError }, { data: profile }] = await Promise.all([
    admin.from('pdf_documents').select('storage_path,plan,allow_download,status').eq('id', body.documentId).single(),
    admin.from('profiles').select('plan').eq('id', user.id).maybeSingle(),
  ]);
  if (docError || !doc || doc.status !== 'publicado') return Response.json({ error: 'Material indisponível.' }, { status: 404, headers: cors });
  const { data: role } = await admin.from('user_roles').select('role').eq('user_id', user.id).eq('role', 'admin').maybeSingle();
  const isAdmin = Boolean(role);
  if (!isAdmin && doc.plan === 'assinante' && profile?.plan !== 'assinante') return Response.json({ error: 'Este material é exclusivo para assinantes.' }, { status: 403, headers: cors });
  const { data: signed, error } = await admin.storage.from('pdfs-private').createSignedUrl(doc.storage_path, 300, { download: doc.allow_download });
  if (error || !signed) return Response.json({ error: 'Não foi possível abrir o PDF.' }, { status: 500, headers: cors });
  return Response.json({ signedUrl: signed.signedUrl, expiresIn: 300, allowDownload: doc.allow_download }, { status: 200, headers: cors });
});
