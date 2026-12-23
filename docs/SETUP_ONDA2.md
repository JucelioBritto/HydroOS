# Configuração manual da Onda 2 — HydroOS

Este guia descreve como preparar o ambiente e, se você decidir, conectar um projeto Supabase. A configuração não foi executada nesta sessão: não há projeto/credenciais Supabase nem CLI disponível. Não implante em produção sem validar a migração em um projeto descartável e revisar os avisos abaixo.

## Requisitos

- Node.js compatível com a versão do Expo instalada e npm.
- Para Supabase: conta/projeto Supabase e Supabase CLI (`npx supabase --version`).
- Para builds nativos: Xcode/macOS para iOS e Android Studio/SDK para Android. Os fluxos OAuth e os recursos de mídia ainda precisam de testes físicos.

## Rodar em modo local

```sh
git clone https://github.com/JucelioBritto/HydroOS.git
cd HydroOS
npm ci
cp .env.example .env
npm run web
```

O `.env` pode permanecer sem valores para explorar o modo local seguro. Os registros ficam no dispositivo e não são enviados sem conexão configurada e consentimento de sincronização. Não coloque chave `service_role` em `.env` do app nem em variável `EXPO_PUBLIC_*`.

Validações disponíveis:

```sh
npm run typecheck
npm run lint
npm test
npm run build:web
```

## Preparar um Supabase de teste

1. Crie um projeto separado para desenvolvimento/teste e guarde a senha do banco fora do repositório.
2. Antes de aplicar a migração, faça revisão de segurança e rode-a em um banco vazio. O arquivo `supabase/migrations/20261223000100_hydroos_foundation.sql` ainda não foi executado contra PostgreSQL nesta entrega.
3. Instale e autentique o Supabase CLI; associe o diretório ao projeto de teste (`supabase link --project-ref <PROJECT_REF>`). Confira o projeto ativo antes de qualquer comando de escrita.
4. Aplique a migração com `supabase db push` apenas no projeto de teste e confira as políticas/tabelas no Dashboard. Migrações do CLI são versionadas e devem ser executadas uma vez pelo fluxo de migração; não cole o SQL repetidamente no editor.
5. No Dashboard, copie o Project URL e a chave pública `anon` para `.env`:

   ```dotenv
   EXPO_PUBLIC_SUPABASE_URL=https://<PROJECT_REF>.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=<CHAVE_ANON_PUBLICA>
   ```

6. Reinicie Expo após alterar o ambiente (`npx expo start -c`). A chave `anon` é pública e depende de RLS; nunca use a chave `service_role` no app.
7. Configure o provedor Google no Dashboard de Supabase e os redirect URLs para web e esquemas nativos. Google OAuth em app nativo ainda requer configurar e testar o callback/deep link por plataforma; não considere esse caminho pronto para produção apenas por preencher as credenciais.
8. Implante as Edge Functions só no projeto de teste, após revisão:

   ```sh
   supabase functions deploy create-pdf-signed-url
   supabase functions deploy delete-account
   ```

   As funções usam `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` no ambiente Edge gerenciado. Confira os secrets do projeto pelo Dashboard; não os adicione ao app, Git ou logs. A função de exclusão é destrutiva e só deve ser testada com conta e arquivos descartáveis.

## Preparar uma conta administrativa

Não existe cadastro público de administradores. Crie a conta de teste pelo app, confirme o e-mail se habilitado, copie o UUID pelo Dashboard e conceda o papel somente no banco/projeto de teste por canal administrativo confiável:

```sql
insert into public.user_roles (user_id, role)
values ('<UUID_DA_CONTA_DE_TESTE>', 'admin')
on conflict (user_id, role) do nothing;
```

Entre novamente e configure TOTP. O painel administrativo exige papel `admin` e nível de sessão AAL2. Nunca conceda o papel com `user_metadata` nem compartilhe o QR/segredo TOTP.

## Avisos de segurança e escopo

- Gabaritos de quiz são separados da tabela pública de perguntas; a tabela `quiz_question_answers` restringe acesso a administradores. Ainda não existe fluxo de quiz conectado ao backend para entregar/apurar questões.
- RLS/Storage/Edge Functions foram revisados estaticamente, mas não exercitados em Postgres/Supabase. Teste usuários distintos, `anon`, usuário comum e admin antes de dados reais.
- A exclusão recursiva de arquivos e a emissão de URL assinada não foram implantadas nem testadas. URL assinada é uma credencial temporária: não a publique.
- MFA exige configuração e confirmação em sessão; Google OAuth, OCR nativo, leitor PDF e operação de mídia precisam integração específica por plataforma.
- Não há dados editoriais ou quiz revisados no repositório. Não invente conteúdo técnico/terapêutico para preencher o banco; materiais precisam fonte, nível de evidência e aprovação editorial.
- O modo local é funcional para explorar interface e dados pessoais, mas não equivale a backup em nuvem. Exportação JSON é local quando Supabase não está configurado; verifique seu conteúdo antes de compartilhar.
- O `npm audit` encontrou alertas transitivos no toolchain Expo. Não execute `npm audit fix --force`: pode alterar/downgradear a stack. Reavalie as versões e a compatibilidade em branch separada antes de publicar.

## Publicação

Não publique nas lojas nem conecte produção até concluir revisão jurídica dos Termos/Privacidade, OAuth/deep links, migração e RLS em banco real, teste de exclusão/exportação, teste em iOS/Android, correção ou aceitação formal dos alertas de dependência e configuração de backups/monitoramento. IDs de pacote ainda são provisórios.
