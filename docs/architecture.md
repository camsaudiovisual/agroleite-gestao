# Plano AgroLeite Gestão

## Fases

1. Fundação: autenticação, organização, propriedades, membros, RLS e sync offline.
2. Rebanho: animais, pesagens, produção, reprodução e sanidade.
3. Alimentação: ingredientes, dietas, volumosos, pastagens e estoque.
4. Economia: receitas, despesas, custos, depreciação e rentabilidade.
5. Comercial: relatórios, notificações, planos, assinaturas e painel admin.
6. Validação: campo, segurança, desempenho e lojas.

## Componentes

- App Flutter com Clean Architecture, Riverpod e Drift/SQLite.
- API Supabase Auth, PostgREST, Storage e Edge Functions transacionais.
- PostgreSQL com UUID, `farm_id`, auditoria, índices, versionamento e RLS.
- Sync local com UUID idempotente, outbox, pull incremental por `updated_at`, tombstones e conflito explícito em financeiro/sanidade.
- Admin web sem acesso a dados privados de produção, salvo autorização legítima.

## Mapa de telas

Acesso > organização/propriedade > Início > Rebanho > ficha animal > Ordenha > Manejo > Financeiro > Configurações. Admin SaaS fica separado para clientes, planos, assinaturas, suporte e métricas agregadas.

## Direção visual

Verde pinho `#173F35`, verde capim `#5B8F45`, creme `#F7F4EC`, carvão `#24312B`, âmbar `#C98524`, vermelho `#B94A48`. O painel segue a referência MilhoGestor com sidebar fixa no desktop, barra inferior no celular, cards compactos e tema claro/escuro persistente. Alvos de toque de 48px, contraste AA, ações com texto e ícone e estados offline/erro/vazio.
