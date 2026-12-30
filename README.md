# AgroLeite Gestão

[Página inicial](https://agroleite-gestao.pages.dev/) · [Usar o painel](https://agroleite-gestao.pages.dev/painel) · [Explorar a fazenda de exemplo](https://agroleite-gestao.pages.dev/painel?demo=1)

MVP para pequenos e médios produtores de leite. O painel abre com Google, e-mail e senha, acesso local ou um exemplo separado. O exemplo fica na memória e desaparece ao sair. As novas fazendas de contas conectadas são gravadas no IndexedDB e sincronizadas com o Cloudflare D1. O modo **Dados neste aparelho** e fazendas criadas na versão anterior ficam separados. Exporte uma cópia antes de limpar o navegador.

## O que funciona

- Contas Google e e-mail confirmado. Equipe com convites pessoais no painel, cinco perfis, seleção entre várias fazendas, piquetes, busca do rebanho, ficha individual, foto, genealogia, pesagem, baixa com histórico e eventos reprodutivos.
- Ordenha individual ou por lote com volumes discriminados. Registro de tratamentos, carência em horas e bloqueio da venda. A carência usa os dados informados pelo responsável. Use a bula e a prescrição do médico-veterinário.
- Insumos e volumosos por lote, compras integradas ao financeiro, custo médio, consumo, perdas, dietas com preços históricos e estoque mínimo.
- Vendas, contas pendentes e liquidadas, caixa, despesa operacional, custo por litro, COE, COT, custo total, depreciação de bens, remuneração do capital, simulador de preço e alimentação, agenda, alertas locais, histórico, exportações CSV e JSON e impressão do resumo da fazenda.
- Assistente local com consultas calculadas no aparelho sobre produção, vacas abaixo da média, silagem, custo alimentar, custo por litro e resultado financeiro, respeitando período e perfil.
- [Relatórios PDF e Excel](https://agroleite-gestao.pages.dev/painel?demo=1#relatorios) gerados no aparelho, inclusive offline. Filtre por período e, quando aplicável, categoria, animal ou centro de custo. Para compartilhar, gere o arquivo e escolha o destino oferecido pelo aparelho.
- [Painel comercial](docs/comercial.md) restrito à equipe autorizada, com planos, ciclos, testes, registro de pagamentos externos e atendimento. Meu perfil mostra o plano e o histórico do titular.
- Tema claro e escuro, instalação como aplicativo web, operação local sem rede depois de carregar e concluir o primeiro cache. Abra o mesmo endereço no navegador instalado.

## Desenvolvimento

Use Node.js 24 ou mais recente. Execute `npm ci`, `npm test`, `npm run build` e `npm run preview`. Para desenvolvimento, use `npm run dev`. O servidor fica em 127.0.0.1. Para trabalhar sem uma conta, abra /registros. O fluxo de conta exige as [configurações de identidade](docs/acesso.md).

Com Playwright para Python, Chromium e WebKit instalados, execute `python -X utf8 tests/browser.py` para conferir os temas e `python -X utf8 tests/flows.py` para os fluxos de produção. Execute `python -X utf8 tests/access.py` para verificar o acesso e `python -X utf8 tests/sync.py` para verificar duas sessões independentes, recarga offline e reconexão. Rode `python -X utf8 tests/landing.py` para validar a apresentação, o simulador e os menus. Rode `python -X utf8 tests/update.py` para testar uma troca de versão em duas abas com uma fazenda em edição. Com PyMuPDF instalado, execute `python -X utf8 tests/reports.py` para verificar o conteúdo dos arquivos PDF e XLSX gerados sem conexão e `python -X utf8 tests/economics.py` para validar bens, depreciação, simulador e consultas locais. Os testes usam 127.0.0.1, perfis limpos e uma identidade local de teste. Para verificar o SQL no emulador D1, execute `npm exec --yes --package=wrangler@4.177.0 -- node tests/d1.mjs`.

Consulte a [API, banco e sincronização](docs/dados.md). A [arte do ícone](docs/icone.md) inclui os tamanhos usados pelo navegador, iPhone e Android.

## Publicação

O fluxo em `.github/workflows/deploy-cloudflare.yml` testa cada push em `master`, compila o site e publica exclusivamente `dist/` no Cloudflare Pages do projeto `agroleite-gestao`. O token da conta fica no segredo `CLOUDFLARE_API_TOKEN` do GitHub Actions. O arquivo público `/versao.json` identifica o commit. Confira o identificador e o painel depois de publicar. O aplicativo busca novas versões ao abrir, ao reconectar, ao voltar para a aba e a cada minuto de uso. Cada aba aplica a atualização depois de concluir a edição e a sincronização em curso. Para reverter uma atualização, publique uma correção compatível com os cadastros existentes. Nunca apague a base local para trocar de versão.

## Limites

O provedor de acesso se conecta ao Google e ao Firebase Authentication através das Pages Functions. O Cloudflare D1 mantém contas, vínculos, auditoria e operações. A versão piloto não cobra assinaturas automaticamente. A distribuição pelas lojas e a validação em fazendas reais são etapas separadas. Consulte [arquitetura e fases](docs/architecture.md).

## Apresentação

A abertura usa a estrutura do MilhoGestor com imagens do AgroLeite. As telas dos aparelhos mostram a fazenda de exemplo, sem dados de clientes. O simulador calcula gastos divididos pelos litros do período. A estimativa da margem supõe venda integral ao preço informado e fica na sessão da aba. A ilustração de acesso foi criada com imagegen para o AgroLeite e mostra uma vaca Nelore e seu bezerro no pasto.

## Fotografias

O rebanho Nelore é de [Melquizedeque Almeida](https://www.pexels.com/photo/nelore-cattle-grazing-in-lush-green-pasture-38908512/). O Nelore de Porto Feliz, SP, foi fotografado por [Matheus Lara](https://www.pexels.com/photo/close-up-of-nelore-cattle-in-sao-paulo-pasture-31026900/). Fotos sob [licença do Pexels](https://www.pexels.com/license/). As imagens ilustram a identidade do app e não identificam animais cadastrados.
