# Acesso ao AgroLeite Gestão

O endereço público é https://agroleite-gestao.pages.dev. As telas de cadastro e acesso estão em /criar-conta, /entrar e /painel. O exemplo usa /painel?demo=1. O perfil que dispensa cadastro fica em /registros. Cada conta usa um espaço próprio no IndexedDB. Em /painel, o app sincroniza as fazendas da conta. A rota /registros não sincroniza. A tela de sincronização explica o alcance dos registros.

Consulte também a [gestão de acesso comercial e suporte](comercial.md).

## Serviços e publicação

1. No Google Cloud, crie um cliente OAuth Web com a origem acima e o retorno exato https://agroleite-gestao.pages.dev/api/auth/google/callback. Use somente openid, email e profile. Mantenha o projeto separado de outros aplicativos. Em produção, configure a página inicial, a política em /privacidade e os termos em /termos. Confira o público e o status de publicação.
2. No Firebase do mesmo projeto, habilite E-mail/senha. Configure a política de 12 a 128 caracteres, modelos em português do Brasil e domínio autorizado agroleite-gestao.pages.dev. Não é necessário habilitar o Firebase Hosting.
3. No Cloudflare Pages, defina GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET e FIREBASE_API_KEY como segredos de produção. Não coloque valores no código, nas variáveis VITE ou no repositório. Mantenha o vínculo CONTAS exclusivamente no banco agroleite-gestao-contas. Confira a identidade de destino antes de cada migração.
4. O cadastro depende da migração [0008](../database/identity/0008_aceite_cadastro.sql) antes do novo código. Liste as migrações com `npx wrangler@4.177.0 d1 migrations list agroleite-gestao-contas --remote`. Aplique somente alterações revisadas com `npx wrangler@4.177.0 d1 migrations apply agroleite-gestao-contas --remote`. A publicação no Pages vem do GitHub e compila as funções em functions/api junto com o pacote público.
5. Verifique GET /api/auth/session sem autenticação. A resposta tem user nulo e sinalizadores de configuração. Esses campos não comprovam uma autenticação completa. Teste uma conta própria de ponta a ponta.

## Sessão e ações

O servidor cria um desafio de uso único, vinculado a cookie de navegador e PKCE. Após a autorização verifica assinatura do token do Google, emissor, público, expiração, nonce e e-mail confirmado. A sessão opaca usa cookie Secure, HttpOnly, SameSite=Lax. O banco guarda somente seu resumo. O login por senha encaminha a requisição para o Firebase e consulta o endereço confirmado após a autenticação. A senha não é persistida pelo AgroLeite. Não envie dados de login nos chamados.

A chave única do provedor é independente do endereço de e-mail. Cadastros com provedores diferentes não são unidos automaticamente. Mensagens de recuperação são genéricas. Meu perfil permite finalizar uma sessão ou todas, baixar os dados da conta e registrar pedidos de suporte e exclusão. A solicitação é registrada para atendimento e não significa exclusão concluída.

## Teste manual

- Entre pelo Google e confirme a criação automática de uma única conta. Saia e entre novamente. Cancele uma tentativa e confira a mensagem em português.
- Crie uma conta de e-mail controlada pelo testador com senha longa. Antes da confirmação, valide o bloqueio de entrada. Confirme o e-mail, entre, recupere a senha, saia de todas as sessões e confira dois navegadores.
- Verifique a separação de duas contas, do perfil local e do exemplo. Faça uma exportação e confira que não há credenciais.
- Simule falta de rede. O perfil local deve reabrir após a primeira visita concluída. Para iniciar uma sessão autenticada é preciso internet. Aba aberta pode ser recarregada sem rede até o vencimento da sessão. Em aparelho pessoal, a opção de reabrir offline permite também fechar e reabrir o navegador dentro desse prazo.
- Exercite solicitações de privacidade com dados de teste, incluindo o tratamento na equipe comercial. Revise informações do controlador e prazos antes da oferta comercial.
