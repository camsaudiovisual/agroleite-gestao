# AgroLeite Gestão

MVP responsivo em português-BR para uso em campo. Abra `index.html` no navegador. O app persiste animais, ordenhas, tratamentos, estoque e lançamentos financeiros no dispositivo via `localStorage`.

- Repositório: https://github.com/camsaudiovisual/agroleite-gestao
- Prévia Cloudflare: https://agroleite-gestao.camsaudiovisual.workers.dev/
- Fluxo: cada push em `master` executa `.github/workflows/deploy-cloudflare.yml`.
- O painel tem modo claro e escuro, alternância persistente no topo e layout de app com sidebar desktop e navegação inferior no celular.

## Arquitetura alvo

Flutter para Android/iOS, Clean Architecture por módulo, Riverpod, Drift/SQLite offline, Supabase Auth/PostgreSQL/Storage e painel web administrativo separado. Este ambiente não tem Flutter instalado, então o MVP executável foi entregue como PWA web sem dependências externas.

## Próxima fase

Conectar autenticação, RLS por `farm_id`, fila idempotente de sincronização, anexos, relatórios, notificações, planos SaaS e painel comercial. Publicação Cloudflare e GitHub exigem autenticação da conta e repositório de destino.
