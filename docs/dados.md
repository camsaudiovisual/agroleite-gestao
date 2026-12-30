# Dados e sincronização

O AgroLeite usa uma base relacional Cloudflare D1, vinculada como `CONTAS` às Pages Functions do projeto `agroleite-gestao`. As credenciais ficam no ambiente de produção. O navegador nunca recebe acesso SQL. O único banco usado pela API é `agroleite-gestao-contas`.

## Instalação e manutenção

Os [scripts SQL versionados](../database/identity/) criam o esquema em ordem numérica. Use [as instruções de implantação](acesso.md) para listar e aplicar migrações pendentes. Não aplique o esquema completo de novo em um banco existente. Em desenvolvimento, troque `--remote` por `--local --persist-to .qa/d1`. Use `PRAGMA foreign_key_check` depois de cada migração. Mantenha compatibilidade com a versão web anterior até que os aparelhos atualizem o cache.

A recuperação do banco utiliza [Time Travel do D1](https://developers.cloudflare.com/d1/reference/time-travel/). Confira o intervalo disponível no plano corrente e guarde o marcador devolvido por `npx wrangler@4.177.0 d1 time-travel info agroleite-gestao-contas` antes de migrar. Para incidentes, preserve primeiro uma exportação protegida, suspenda gravações, ensaie em ambiente isolado e obtenha autorização para recuperar o banco. A restauração afeta todas as organizações. Confira sessões, recibos, chaves estrangeiras e alterações pendentes antes da reabertura. Esse recurso não recupera dados ainda sem sincronizar no aparelho.

## Modelo relacional

```mermaid
erDiagram
    usuarios ||--o{ sessoes : autentica
    usuarios ||--o| organizations : titular
    organizations ||--o{ farms : possui
    organizations ||--|| subscriptions : assina
    subscription_plans ||--o{ subscriptions : define
    organizations ||--o{ subscription_payments : paga
    usuarios ||--o{ memberships : integra
    farms ||--|{ memberships : autoriza
    farms ||--o{ invitations : convida
    farms ||--o{ access_logs : registra
    farms ||--o{ sync_queue : confirma
    sync_queue ||--|{ audit_logs : identifica
    farms ||--o{ animals : cria
    animals ||--o{ animal_events : historico
    animals ||--o{ health_events : manejo
    animals ||--o{ milk_records : ordenha
    farms ||--o{ milk_deliveries : entrega
    farms ||--o{ financial_entries : lanca
    farms ||--o{ assets : deprecia
    farms ||--o{ inventory_items : armazena
    inventory_items ||--o{ inventory_movements : movimenta
    diets ||--|{ diet_items : contem
    inventory_items ||--o{ diet_items : compoe
    farms ||--o{ diets : formula
    farms ||--o{ paddocks : divide
    paddocks ||--o{ paddock_events : maneja
    farms ||--o{ reminders : agenda
    farms ||--o{ attachments : anexa
```

O banco impõe chaves estrangeiras compostas com `farm_id`. O usuário autenticado precisa de vínculo na própria fazenda. Não há acesso implícito a outras fazendas da empresa. O servidor rejeita registros de outro vínculo mesmo que o cliente envie o identificador correto. A coluna `revision` aponta para o recibo da alteração. Baixa de animal é mudança de estado. Projeções SQL reutilizam pesagens, relações, reprodução, vacinações, compras, vendas e pagamentos sem duplicar valores.

## API do painel

A origem de produção é `https://agroleite-gestao.pages.dev`. Rotas em `/api` respondem com JSON privado, sem cache. Operações privadas exigem cookie de sessão válido e cabeçalho `X-AgroLeite-Conta` igual ao ID obtido em `GET /api/auth/session`. O cabeçalho protege contra troca de conta entre abas. O servidor determina a identidade pelo cookie. Para escrever, envie POST com JSON e a origem do site. As respostas usam 401 para sessão expirada, 403 para falta de permissão, 409 para versões divergentes, 413 para tamanho excessivo, 422 para regra do negócio e 429 para limite de tentativas.

| Rota | Uso |
| --- | --- |
| GET /fazendas | Lista apenas vínculos atuais, perfis, versões, plano e convites daquele e-mail |
| GET /fazendas/{id}?desde=0 | Busca toda a fazenda. Informe a última revisão para receber apenas registros alterados |
| POST /sincronizar | Recebe uma operação com chave UUID, fazenda, versão, tipo e campos. Retorna chave e versão confirmada |
| GET /equipe/{id} | Titular e administrador consultam vínculos e convites |
| POST /equipe/convidar | Informa farmId, email e role. A pessoa vê o convite no app por sete dias |
| POST /equipe/aceitar ou /equipe/recusar | Recebe id do convite. Exige o mesmo e-mail confirmado |
| POST /equipe/perfil ou /equipe/remover | Recebe farmId e id do membro. A mudança inclui o novo role |
| POST /equipe/cancelar | Cancela o id de convite na farmId |
| GET /conta e POST /conta/exportar | Consulta a conta e os chamados. A exportação registra um evento |
| POST /chamados | Recebe tipo de pedido, texto e confirmação para pedidos de exclusão |

Exemplo de criação da primeira fazenda, com identificadores ilustrativos. O cliente não envia o autor da auditoria.

```json
{
  "key":"11111111-1111-4111-8111-111111111111",
  "farmId":"22222222-2222-4222-8222-222222222222",
  "base":0,
  "kind":"fazenda",
  "fields":[["farm-name","Estância de exemplo"],["city","Lavras"],["state","MG"],["date","2026-12-30"]]
}
```

## Controle de acesso

- Proprietário administra a fazenda e todos os perfis. A titularidade é protegida no banco.
- Administrador altera a propriedade e administra gerentes, funcionários e consultores.
- Gerente registra manejo, animais, compras, custos, vendas e finanças.
- Funcionário registra ordenha, sanidade, reprodução, pesagem, manejo de piquetes, tarefas, consumo e perdas. Receitas, vendas, histórico financeiro, comprovantes e preços são filtrados na API.
- A migração `0007_pastagem_silos.sql` adiciona localização/qualidade de silos em `inventory_items`, meta de descanso (`restDays`) em `paddocks` e o histórico `paddock_events` para rotação de pastagens; comprovantes de vendas (`delivery`) e financeiro (`entry`) reutilizam a tabela `attachments`.
- Consultor acessa o manejo em consulta, sem dados financeiros.
- A [API comercial](comercial.md) usa a migração 0005 para controlar revisões, uso e auditoria. Equipe comercial é uma permissão separada. Não concede acesso operacional.
- O modo vencido ou cancelado mantém consulta e exportação. A gestão ainda pode revogar acesso.

## Sem internet e conflitos

1. O navegador grava a mudança e a fila da conta juntas na mesma transação do IndexedDB. A revisão local impede que duas abas sobrescrevam a mesma cópia.
2. Ao abrir, recuperar conexão ou voltar à aba, o app confere os vínculos e envia cada comando. Enquanto a aba está visível, verifica mudanças periodicamente. A fila fica no navegador se a sessão expirar. É preciso entrar de novo na mesma conta.
3. A API confere perfil, regras e revisão. Uma [transação em lote do D1](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch) confirma recibo, versão, dados e auditoria juntos. O mesmo comando reenviado devolve o recibo. A mesma chave com outro conteúdo é recusada.
4. Duas alterações concorrentes da mesma propriedade pedem revisão. A tela oferece reaplicação validada sobre a versão da nuvem ou arquivamento local com restauração. Uma colisão de brinco ou ordenha impede reaplicar. A fila de outra fazenda continua independente.
5. Mudança de perfil ou perda de vínculo invalida a cópia da fazenda quando o dispositivo sincroniza. Uma cópia offline não recebe revogações até reconectar. Nos dispositivos compartilhados, mantenha desativada a reabertura sem rede. Proteja o aparelho e os arquivos exportados.

## Testes manuais adicionais

Abra duas sessões do mesmo usuário em perfis de navegador separados. Registre ordenha no primeiro, sem internet. Recarregue offline. Reconecte, confira um único registro no segundo, altere a agenda nos dois e confira a revisão de conflito. Conceda acesso de funcionário, confira que o financeiro não aparece, altere para consultor e revogue. Verifique que uma conta de suporte sem vínculo não lê nenhuma fazenda. Em base de teste, vença a assinatura e confira consulta, exportação e bloqueio de gravação.
