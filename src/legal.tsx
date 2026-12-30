import { Update } from "./offline.tsx";
export function Legal({ privacy }: { privacy: boolean }) {
  const title = privacy ? "Política de Privacidade" : "Termos de Uso";
  document.title = title + " · AgroLeite Gestão";
  return (
    <main className="legal">
      <Update />
      <div className="actions">
        <a href="/">AgroLeite Gestão</a>
        <a href="/painel">Acessar painel</a>
      </div>
      <h1>{title}</h1>
      <small>Versão de 30 de dezembro de 2026</small>
      {privacy ? (
        <>
          <h2>Quem trata seus dados</h2>
          <p>
            A equipe do AgroLeite Gestão opera este serviço em
            agroleite-gestao.pages.dev. Para falar sobre seus dados, abra Meu
            perfil, escolha Suporte, privacidade e exclusão de conta e selecione
            Privacidade.
          </p>
          <h2>Conta e acesso</h2>
          <p>
            Ao continuar com o Google, o AgroLeite solicita o identificador da
            sua conta, nome e e-mail confirmado para criar ou localizar seu
            cadastro. O Google recebe sua autenticação. O AgroLeite não acessa
            sua senha do Google, arquivos, contatos ou mensagens.
          </p>
          <p>
            Ao optar pelo e-mail, o servidor encaminha a senha por conexão
            criptografada ao Firebase Authentication. O AgroLeite não grava a
            senha no seu banco de contas. O Firebase controla a confirmação, a
            entrada e a recuperação. Um cadastro por e-mail pode existir no
            Firebase antes da confirmação.
          </p>
          <p>
            Usamos os dados do Google somente para identificar você, permitir a
            entrada e prestar suporte à sua conta. Não vendemos esses dados nem
            os usamos para publicidade ou treinamento de modelos. Você pode
            retirar o acesso do AgroLeite nas{" "}
            <a href="https://myaccount.google.com/connections">
              conexões da sua Conta do Google
            </a>
            .
          </p>
          <h2>Dados no aparelho</h2>
          <p>
            A opção Dados neste aparelho guarda os cadastros da fazenda, fotos e
            lançamentos no navegador. Qualquer pessoa que use o mesmo perfil do
            navegador poderá abrir esses registros locais. A fazenda de exemplo
            usa dados fictícios, mantidos apenas durante a visita. Os registros
            de uma conta ficam separados do perfil local. A cópia offline de uma
            conta fica no aparelho. A opção de reabrir sem conexão conserva a
            identificação até o fim da sessão. Use apenas em aparelhos pessoais.
          </p>
          <h2>Infraestrutura e finalidade</h2>
          <p>
            O Cloudflare Pages hospeda o app. O Cloudflare D1 armazena a
            identificação, sessões, datas de acesso, solicitações de suporte e
            os registros sincronizados das fazendas, incluindo fotos, rebanho,
            estoque e finanças. Os usuários convidados veem os dados conforme o
            perfil dado pelo titular. Google, Firebase e Cloudflare podem
            processar informações fora do Brasil. Os dados são usados para a
            prestação do serviço, atendimento e proteção das contas.
          </p>
          <p>
            Cookies técnicos preservam a sessão e conferem o retorno do Google.
            Para reduzir abuso, usamos no controle de tentativas uma
            representação codificada e temporária do endereço de rede ou e-mail.
            O app guarda a escolha de tema e os arquivos públicos necessários ao
            uso sem internet.
          </p>
          <h2>Conservação e seus direitos</h2>
          <p>
            Os desafios do Google expiram em dez minutos. Sessões com Google
            duram até sete dias e sessões por senha até uma hora. Use Sair de
            todos os aparelhos em Meu perfil para encerrar as sessões no
            serviço. Ao usar o aparelho de outra pessoa, saia e não guarde uma
            cópia dos dados ali.
          </p>
          <p>
            Em Meu perfil, exporte seus registros e as informações de acesso,
            solicite correção, esclarecimentos ou exclusão. Pedidos são
            registrados para análise da titularidade e das obrigações de guarda.
            A equipe acompanha o pedido pelo próprio painel. A solicitação não
            limpa automaticamente os navegadores ou cópias exportadas. Guarde
            uma cópia segura antes de remover os dados locais.
          </p>
        </>
      ) : (
        <>
          <h2>Finalidade do aplicativo</h2>
          <p>
            O AgroLeite Gestão ajuda a organizar cadastros, manejos e contas de
            propriedades leiteiras. Esta versão está em validação. Avalie os
            resultados antes de tomar decisões e mantenha uma cópia dos
            registros originais.
          </p>
          <h2>Uso responsável</h2>
          <p>
            Use uma conta própria e registre apenas dados que você tem
            autorização para tratar. Não compartilhe credenciais. Restrinja o
            acesso ao aparelho e proteja os arquivos exportados.
          </p>
          <h2>Carência e indicadores</h2>
          <p>
            Os cálculos dependem dos lançamentos e das datas informadas.
            Confirme doses, carências e liberação com o médico-veterinário e a
            documentação do produto. Os relatórios auxiliam a gestão e devem ser
            conferidos com os registros contábeis da propriedade.
          </p>
          <h2>Disponibilidade</h2>
          <p>
            Conexão é necessária para a primeira abertura, login, confirmação e
            recuperação da conta. Limpar o navegador pode remover registros
            locais. A tela de armazenamento informa onde os dados são mantidos.
          </p>
          <h2>Suporte e acesso</h2>
          <p>
            Envie solicitações por Meu perfil. Não há cobrança automática nesta
            versão. A equipe não solicita sua senha por mensagem.
          </p>
        </>
      )}
      <div className="actions">
        <a className="btn primary" href="/painel">
          Acessar painel
        </a>
        <a href={privacy ? "/termos" : "/privacidade"}>
          {privacy ? "Termos de Uso" : "Política de Privacidade"}
        </a>
      </div>
    </main>
  );
}
