# AgroLeite Gestão

[Usar o painel](https://agroleite-gestao.pages.dev/painel) · [Explorar a fazenda de exemplo](https://agroleite-gestao.pages.dev/painel?demo=1)

MVP para pequenos e médios produtores de leite. O painel abre com Google, e-mail e senha, acesso local ou um exemplo separado. O exemplo fica na memória e desaparece ao sair. Os cadastros reais desta versão ficam no navegador do aparelho, em IndexedDB. Instalar o app ou atualizar o site não transfere cadastros para outro celular. Exporte os dados em Meu perfil antes de limpar o navegador.

## O que funciona

- Produtor local, várias fazendas, piquetes, busca do rebanho, ficha individual, foto, genealogia, pesagem, baixa com histórico e eventos reprodutivos.
- Ordenha individual ou por lote com volumes discriminados. Registro de tratamentos, carência em horas e bloqueio da venda. A carência usa os dados informados pelo responsável. Use a bula e a prescrição do médico-veterinário.
- Insumos e volumosos por lote, compras integradas ao financeiro, custo médio, consumo, perdas, dietas com preços históricos e estoque mínimo.
- Vendas, contas pendentes e liquidadas, caixa, despesa operacional, custo por litro, agenda, alertas locais, histórico, exportações CSV e JSON, impressão e PDF pelo navegador.
- Tema claro e escuro, instalação como aplicativo web, operação local sem rede depois de carregar e concluir o primeiro cache. Abra o mesmo endereço no navegador instalado.

## Desenvolvimento

Use Node.js 24 ou mais recente. Execute `npm ci`, `npm test`, `npm run build` e `npm run preview`. Para desenvolvimento, use `npm run dev`. O servidor fica em 127.0.0.1. Para trabalhar sem uma conta, abra /registros. O fluxo de conta exige as [configurações de identidade](docs/acesso.md).

Com Playwright para Python, Chromium e WebKit instalados, execute `python -X utf8 tests/browser.py` para conferir os temas e `python -X utf8 tests/flows.py` para os fluxos de produção. O teste usa um servidor temporário de loopback e perfis limpos.

## Publicação

O fluxo em `.github/workflows/deploy-cloudflare.yml` testa cada push em `master`, compila o site e publica exclusivamente `dist/` no Cloudflare Pages do projeto `agroleite-gestao`. O token da conta fica no segredo `CLOUDFLARE_API_TOKEN` do GitHub Actions. O arquivo público `/versao.json` identifica o commit. Confira o identificador e o painel depois de publicar. Para reverter uma atualização, publique uma correção compatível com os cadastros existentes. Nunca apague a base local para trocar de versão.

## Limites

O provedor de acesso se conecta ao Google e ao Firebase Authentication através das Pages Functions. O cadastro de acesso usa Cloudflare D1. Os registros das fazendas ficam no navegador e ainda não sincronizam entre aparelhos. O modelo SaaS, lojas nativas e validação em fazendas reais são etapas separadas. Consulte [arquitetura e fases](docs/architecture.md).

## Fotografias

O rebanho Nelore é de [Melquizedeque Almeida](https://www.pexels.com/photo/nelore-cattle-grazing-in-lush-green-pasture-38908512/). O Nelore de Porto Feliz, SP, foi fotografado por [Matheus Lara](https://www.pexels.com/photo/close-up-of-nelore-cattle-in-sao-paulo-pasture-31026900/). Fotos sob [licença do Pexels](https://www.pexels.com/license/). As imagens ilustram a identidade do app e não identificam animais cadastrados.
