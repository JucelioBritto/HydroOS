# Progresso da Onda 2 — HydroOS

## Estado da auditoria (Etapa 0)

- Branch de trabalho: `feat/onda2-fase1-seguranca`, criada a partir de `origin/main`.
- Commit de base: `59b52b8` (`Add project description to README`).
- Estado original do repositório: continha somente `README.md`; não havia código de aplicação nem arquivos de configuração.
- Stack detectada: **nenhuma**. Não foram encontrados `package.json`, `tsconfig.json`, Expo/React Native, Capacitor, configuração iOS/Android, navegação, estado, persistência, testes ou diretório `supabase/`.
- Scripts, dependências e arquitetura existentes: inexistentes; portanto, não há base técnica cuja compatibilidade com pré-visualização web ou build nativo possa ser confirmada.
- Linha de base automatizada: typecheck, lint, testes e build **não executáveis**, pois o repositório não contém projeto nem scripts. Os cinco testes mencionados no briefing não estão presentes no código recebido e não podem ser considerados aprovados.
- Decisão necessária para avançar: estabelecer uma fundação nova em vez de adaptar uma stack preexistente. A autorização do proprietário para iniciar o projeto foi recebida em 23/12/2026. Plano técnico inicial: Expo + React Native + TypeScript, incluindo alvo web onde bibliotecas e APIs permitirem. Essa decisão precisa ser validada ao construir e documentada nas etapas seguintes.
- Compatibilidade nativa e web ainda não comprovada. Recursos com dependência nativa deverão usar adapters/fallbacks e serão marcados para teste em aparelho real.
- Credenciais de Supabase/OAuth, publicação nas lojas, e teste físico iOS/Android não estão disponíveis nesta auditoria.

## Checklist das Etapas 0–6

### Etapa 0 — Auditoria técnica
- [x] Inspecionar repositório e verificar estado da branch-base.
- [x] Registrar stack, configuração, dependências, scripts e testes encontrados (nenhum código de app).
- [x] Registrar impossibilidade de rodar baseline inexistente.
- [x] Commit da auditoria (publicação da branch dedicada pendente até conclusão dos próximos passos).

### Etapa 1 — Supabase, autenticação, perfis/RBAC, MFA e LGPD
- [ ] Adapters local/Supabase e fallback sem configuração.
- [ ] Migrações SQL, RLS, Storage privado, dados de seed e `.env.example`.
- [ ] Fluxos de autenticação, consentimento, exportação/exclusão e MFA.
- [ ] Estados reutilizáveis de carregamento/erro/vazio.
- [ ] Testes e revisão de segurança.

### Etapa 2 — Hoje, relatórios e águas
- [ ] Preservar/integrar consumo e sincronização offline.
- [ ] Relatórios semanais, mensal, anual e total; exportação CSV/PDF.
- [ ] Gota animada acessível e respeitosa a Modo leve/redução de movimento.
- [ ] Testes de agregação e acessibilidade.

### Etapa 3 — Quiz
- [ ] Quiz diário e repetição espaçada.
- [ ] Trilhas, modos separados, aprovação de 70% e certificado verificável.
- [ ] Perguntas demo claramente marcadas como rascunhos.
- [ ] Testes de aprovação e separação de modos.

### Etapa 4 — Leitor de rótulos
- [ ] Câmera/galeria atrás de adapter compatível com preview.
- [ ] OCR local quando disponível e parser determinístico PT-BR.
- [ ] Conferência manual obrigatória; valores ilegíveis permanecem vazios.
- [ ] Testes de parser e de fallback.

### Etapa 5 — Aprender, vídeos, PDFs e administração
- [ ] Vídeos YouTube, progresso e acesso por plano.
- [ ] Biblioteca PDF com signed URLs, bookmarks, notas e marca d'água informativa.
- [ ] Fluxo editorial e conteúdo demo em rascunho.
- [ ] Admin restrito a role admin + MFA AAL2; somente métricas agregadas.
- [ ] Audit log append-only e testes de autorização/editorial.

### Etapa 6 — PT-BR, testes e documentação
- [ ] Revisar textos de loja/permissões e experiência PT-BR.
- [ ] Manter/validar os cinco testes originais quando fornecidos; adicionar testes críticos.
- [ ] Rodar typecheck, lint, testes e build da stack adotada.
- [ ] Criar `docs/SETUP_ONDA2.md` com setup manual e dependências externas.
- [ ] Registrar limitações de teste físico e credenciais no PR.

## Histórico de execução

| Data | Etapa | Resultado |
|---|---|---|
| 2026-12-23 | 0 | Auditoria concluída; repositório vazio além do README. Stack ainda não existia. |
