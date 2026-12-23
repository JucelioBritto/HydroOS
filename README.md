# HydroOS

Aplicativo educativo em português do Brasil para explorar informações sobre água e registrar hábitos pessoais de consumo. O produto não oferece diagnóstico, tratamento nem prescrição e não é oficial da Enagic.

## Estado atual

Este repositório começou sem código-fonte de aplicação. A fundação foi criada com Expo SDK 58, React Native, TypeScript e alvo Web. Sem as variáveis públicas do Supabase, o app abre em modo local e mantém registros no dispositivo; nenhuma chave `service_role` é incluída no bundle.

## Desenvolvimento

```sh
npm ci
cp .env.example .env
npm run start
npm run web
npm run typecheck
npm run lint
npm test
npm run build:web
```

`EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY` são opcionais no modo local. Nunca adicione `.env` ao Git. Valores `EXPO_PUBLIC_*` são públicos por definição; nunca coloque segredos neles.

## Supabase

Consulte [docs/SETUP_ONDA2.md](docs/SETUP_ONDA2.md) antes de conectar credenciais ou implantar Edge Functions. As migrações ficam em `supabase/migrations/`; Storage usa buckets privados. O acesso a PDF é mediado por URLs assinadas temporárias.

## Limitações conhecidas

OCR nativo, OAuth Google em iOS/Android, player YouTube em WebView, leitor PDF, MFA TOTP e compartilhamento de arquivos precisam de integração e teste por plataforma. Veja o progresso em [docs/PROGRESS_ONDA2.md](docs/PROGRESS_ONDA2.md). A configuração de loja usa textos PT-BR, mas identificadores de pacote, contas de desenvolvedor e textos legais finais devem ser validados pelo proprietário.
