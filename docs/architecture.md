# Plano e arquitetura do AgroLeite Gestão

O produtor precisa registrar uma ordenha sem internet, conferir carências e saber o custo operacional por litro. Cada etapa preserva identificadores, históricos e vínculos entre fazenda e operação.

## Entrega por fases

1. Fundação. Identidade, produtor, propriedade, operação local. No serviço compartilhado, autenticação, organizações, permissões e sincronização com detecção de conflito.
2. Rebanho. Cadastro, ficha, pesagens, reprodução, ordenhas, carências e histórico de baixa.
3. Alimentação. Ingredientes, dietas, volumosos, estoque, compras, áreas e manejo de piquetes.
4. Economia. Caixa separado de custos, indicadores com fórmulas, depreciação e simulações.
5. Comercial. Relatórios, agenda, notificações, assinaturas e painel administrativo restrito.
6. Validação. Cenários de campo, segurança, diferentes aparelhos e conectividade, empacotamento e publicação.

## Componentes

```mermaid
flowchart LR
    UI[Painel React] --> Forms[Formulários]
    Forms --> Actions[Casos de uso TypeScript]
    Actions --> Domain[Regras e indicadores]
    Actions --> Local[Repositório local por revisão]
    Local --> DB[(IndexedDB)]
    Worker[Service worker] --> Cache[Recursos públicos da versão]
    Git[GitHub master] --> Tests[Testes e build]
    Tests --> CF[Cloudflare Pages]
    CF --> UI
    UI --> Login[Pages Functions]
    Login --> Conta[(Cloudflare D1)]
    Login --> Google[OAuth Google e Firebase Auth]
    Local --> Queue[Fila transacional por conta]
    Queue --> API[API de propriedades]
    API --> Context[Sessão e vínculo por fazenda]
    Context --> Conta
    API --> Domain
    API --> Storage[Fotos privadas por fazenda]
    Storage --> Conta
    Admin[Painel comercial] -. métricas restritas .-> API
```

A necessidade de um único link Pages com atualizações via GitHub motivou uma aplicação web instalável em React e TypeScript. PWA permite distribuir atualizações pelo endereço já compartilhado, usar formulários acessíveis e instalar sem passar por lojas. Uma versão Flutter independente exigiria manter duas implementações dos fluxos e dos cálculos offline. O painel usa IndexedDB, banco transacional disponível no navegador sem extensão. Uma distribuição nativa deverá validar SQLite, biometria, notificações do sistema e o ciclo de atualização nas lojas.

## Mapa de telas

- Início. Guia de quatro passos, atalhos, exemplo isolado ou produção real, alertas, agenda e saldo. O sino abre o detalhe dos alertas. O ícone de nuvem exibe a fila da conta, pendências, última sincronização e opção de abertura offline. O disco indica dados locais.
- Fazendas e piquetes. Cadastro, seleção, edição, equipe, convites e áreas. A seleção limita as telas ao cadastro ativo.
- Rebanho. Busca, filtros, ficha, cadastro, situação e histórico. A ficha abre identificação, produção, reprodução, saúde, alimentação, pesagens, movimentações e histórico.
- Ordenha, manejo sanitário e reprodução. Formulários por animal, lotes, previsão de liberação e eventos para agenda.
- Nutrição e estoque. Inventário, movimentações, saldos, formulações e preços de vigência.
- Financeiro, vendas e relatórios. Período, lançamentos, liquidação, correções, fluxo, custo e exportação.
- Meu perfil. Produtor, histórico e cópia dos dados. No celular, Mais reúne todos os módulos.

## Persistência e regras

Cada gravação trabalha numa cópia do estado e só a exibe após a conclusão da transação do IndexedDB. Divergência de revisão entre abas exige recarregar para não sobrescrever o outro lançamento. O identificador de cada operação é UUID. Registros de exemplo são voláteis. O cadastro anterior permanece intacto no armazenamento de origem. Produções antigas sem vínculo individual permanecem fora do saldo de venda. A exportação JSON inclui fotos e dados pessoais, devendo ser guardada em local protegido.

A carência começa na primeira aplicação e termina no instante da última dose acrescido das horas informadas. Recalcular uma ordenha contra os tratamentos cadastrados permite detectar carências retroativas. Quando a carência atinge uma ordenha anterior, o consumo interno declarado permanece no histórico e gera um aviso para revisão. Só o restante entra em descarte ou bloqueio. Todo o volume fica impedido de venda. Uma entrega que excedeu o volume liberado gera alerta e impede novas vendas. Os registros de manejo usam hora civil de Brasília tanto no servidor como no aparelho. Auditoria usa instantes UTC, exibidos na hora do aparelho. Confirme o horário informado se a fazenda usar outro fuso.

O preço médio móvel é (saldo anterior × custo médio anterior + entrada × preço unitário) / novo saldo. Saídas conservam o custo médio do instante. Saldo negativo e lançamentos anteriores à última movimentação são recusados. A dieta copia os custos do dia informado. Uma compra gera uma despesa vinculada e compõe o caixa apenas na liquidação. O cálculo operacional abate a compra e soma consumo e perdas de estoque. Investimentos e custos econômicos ficam separados. O custo por litro exige produção e despesa operacional positivas. Uma venda gera uma única receita vinculada.

Os relatórios usam a fazenda aberta e o período informado. A ficha inclui a identificação atual e filtra eventos por data. O estoque reconstitui o saldo até a data final. O financeiro separa datas de competência e de pagamento. Os perfis sem acesso a valores recebem dados restritos da API e só geram relatórios operacionais. O app prepara o documento em um Web Worker no aparelho. O botão de compartilhamento depende da compatibilidade com arquivos na Web Share API. Proteja os documentos baixados, que podem conter informações pessoais.

O service worker guarda uma lista fechada de recursos de interface. A primeira abertura requer internet. O app procura versões ao abrir, reconectar, retomar a aba e a cada minuto em primeiro plano. Depois do download completo, cada aba recarrega automaticamente quando não houver formulário em edição, janela de lançamento ou sincronização em andamento. A API envia dados da conta ao D1. O GitHub recebe só código e arte pública. Leia o [modelo e o protocolo de sincronização](dados.md). O armazenamento local não substitui autenticação e isolamento em dispositivo compartilhado.
