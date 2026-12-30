# Painel comercial do AgroLeite Gestão

## Acesso e privacidade

Entre na conta verificada e abra Meu perfil, Painel comercial, ou acesse /administracao. O acesso exige internet. O serviço verifica a sessão e a associação à equipe comercial em cada chamada. A associação não cria vínculo com fazendas. O operador vê nome, e-mail, plano, vencimento, pagamentos da assinatura, quantidade de fazendas, pessoas e animais ativos e informações fornecidas nos chamados. Não há consulta comercial de produção, fotos, fichas, estoque ou lançamentos financeiros das fazendas.

A concessão inicial é feita no D1 pelo responsável da plataforma, após confirmar a identidade e autorização expressa. Procure o usuário ativo pelo e-mail verificado, confirme exatamente um resultado e use o identificador no comando parametrizado abaixo. Guarde a autorização e a data em local privado. Não há concessão por cadastro automático nem rota pública para essa alteração. Para retirar acesso, remova o vínculo comercial do identificador autorizado, encerre suas sessões administrativas e confira a recusa em nova consulta.

```sql
INSERT INTO equipe_comercial(usuario_id,criado_em)
SELECT id,unixepoch() FROM usuarios WHERE id=? AND suspenso_em IS NULL
ON CONFLICT(usuario_id) DO NOTHING;
```

## Operação

- A primeira fazenda de um titular cria sua organização no plano Inicial em piloto. O piloto não vence automaticamente. Uma organização pode reunir várias fazendas. Os limites contam fazendas, usuários distintos com acesso e animais ativos no conjunto. Um colaborador de duas fazendas da mesma organização conta uma vez.
- Planos permite atualizar limites, preços em reais e dias de teste dos quatro planos. Um preço em branco indica valor indefinido. Reduções preservam cadastros existentes. Novos cadastros ficam sujeitos aos limites.
- Em Assinantes, localize o titular por nome ou e-mail. Revise plano, ciclo, situação e justificativa. O primeiro dia conta no período de teste. Editar o mesmo plano em teste preserva o vencimento. A data de vencimento inclui o dia selecionado, pelo horário de Brasília. Uma assinatura ativa ou em teste passa a vencida na consulta seguinte ao término. Vencimento e cancelamento preservam consulta e exportação. Os envios pendentes ficam no aparelho e voltam à fila quando o acesso é restabelecido. Divergências de versão continuam exigindo revisão.
- Pagamento registra um recebimento externo já conferido. Informe o valor, a data, a referência única do comprovante, o novo vencimento e a justificativa. O registro ativa a assinatura no plano e ciclo atuais. Confirme os dados antes de salvar. O vencimento deve avançar e uma assinatura cancelada exige revisão prévia. A aplicação não movimenta dinheiro e não oferece estorno. Em caso de dúvida após queda da conexão, consulte Histórico antes de tentar novamente. A referência é normalizada e única em toda a plataforma.
- Suporte recebe pedidos de Meu perfil. A resposta atual substitui a anterior e fica disponível para o autor em Meu perfil. Não solicite senhas nem dados operacionais. Ao concluir um chamado, o atendimento fica fechado para edição. Pedidos de exclusão seguem tratamento separado. Confirme a identidade, verifique os vínculos com outras pessoas, avalie exportação, retenção e exclusão com o responsável pela privacidade, documente a decisão e responda ao titular. A resposta não exclui a conta nem conclui a exclusão.

## API e integridade

As rotas abaixo exigem cookie de sessão e cabeçalho X-AgroLeite-Conta. POST exige origem do aplicativo e JSON. Os resultados privados usam Cache-Control no-store. As listagens aceitam pagina a partir de 1 e devolvem até 20 linhas com hasMore.

| Método e rota | Escopo |
|---|---|
| GET /api/assinatura | Plano, uso e pagamentos da organização do titular autenticado |
| GET /api/comercial | Quatro planos e totais da plataforma |
| GET /api/comercial/clientes | Busca e situação da assinatura, com filtros busca e situacao |
| GET /api/comercial/pagamentos | Histórico de recebimentos pelo identificador cliente |
| GET /api/comercial/chamados | Caixa de atendimento com filtro situacao |
| POST /api/comercial/plano | Limites, teste e preços em centavos |
| POST /api/comercial/assinatura | Plano, situação, ciclo e vencimento |
| POST /api/comercial/pagamento | Recebimento externo e extensão da vigência na mesma transação |
| POST /api/comercial/chamado | Situação e resposta ao titular |

A migração 0005_comercial.sql acrescenta revision a planos, assinaturas e chamados. A visão subscription_summary calcula uso e situação. As escritas comerciais recebem id e revision. O lote valida o vínculo comercial e a revisão do registro, registra a operação em commercial_audit_logs e aplica a alteração na mesma transação. Pagamentos e auditoria são imutáveis. A auditoria não copia mensagens de suporte. Uma resposta HTTP 409 exige revisar o registro atualizado ou a referência já usada.

## Validação

Execute npm test, npm run build, python -X utf8 tests/commercial.py e o teste D1 indicado no README. Com contas de teste separadas, altere plano, vença uma assinatura, consulte e exporte como titular. Confira uma reativação, tente repetir a referência e abra o histórico. Envie e responda a um pedido. Retire o vínculo comercial e verifique a recusa. Faça isso em ambiente de teste, sem dados pessoais reais.
