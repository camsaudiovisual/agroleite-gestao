import { privacyVersion } from "./legalVersion.ts";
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
      <small>Versão de {new Date(privacyVersion + "T00:00:00").toLocaleDateString("pt-BR", { dateStyle: "long" })}</small>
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
          <h2>Dados no aparelho e permissões</h2>
          <p>
            A opção Dados neste aparelho guarda os cadastros da fazenda, fotos,
            comprovantes e lançamentos no navegador. Qualquer pessoa que use o
            mesmo perfil do navegador poderá abrir esses registros locais. A
            fazenda de exemplo usa dados fictícios, mantidos apenas durante a
            visita. Os registros de uma conta ficam separados do perfil local. A
            cópia offline de uma conta fica no aparelho. A opção de reabrir sem
            conexão conserva a identificação até o fim da sessão. Use apenas em
            aparelhos pessoais.
          </p>
          <p>
            O acesso à câmera, quando autorizado por você, serve exclusivamente
            para ler QR Codes e códigos de barras de brincos localmente no
            aparelho; nenhuma imagem ou vídeo da câmera é gravado ou enviado ao
            servidor. As notificações no aparelho são opcionais, configuráveis
            por categoria e podem ser pausadas a qualquer momento.
          </p>
          <h2>Infraestrutura, finalidade e base legal (LGPD)</h2>
          <p>
            O Cloudflare Pages hospeda o app. O Cloudflare D1 armazena a
            identificação, sessões, datas de acesso, planos, conferência de
            pagamentos (sem dados de cartão de crédito), solicitações de suporte
            e os registros sincronizados das fazendas, incluindo fotos de
            animais, comprovantes anexados (imagens ou PDF), rebanho, manejo de
            pastagens, estoque e finanças. Os usuários convidados veem apenas os
            dados permitidos pelo perfil atribuído pelo titular; perfis sem
            acesso financeiro não recebem valores nem comprovantes. Google,
            Firebase e Cloudflare podem processar informações fora do Brasil. O
            tratamento segue a Lei nº 13.709/2018 (LGPD) para execução do
            serviço contratado, atendimento ao titular e proteção contra abuso.
          </p>
          <p>
            Ao criar a conta, registramos a versão dos documentos e o horário
            do aceite. Até a confirmação do e-mail, usamos um identificador
            codificado para vincular o aceite ao cadastro por até sete dias.
          </p>
          <p>
            Cookies técnicos preservam a sessão e conferem o retorno do Google.
            Para reduzir abuso, usamos no controle de tentativas uma
            representação codificada e temporária do endereço de rede ou e-mail.
            O app guarda as preferências de tema e notificações e os arquivos
            públicos necessários ao uso sem internet.
          </p>
          <h2>Conservação e direitos do titular</h2>
          <p>
            Os desafios do Google expiram em dez minutos. Sessões com Google
            duram até sete dias e sessões por senha até uma hora. Use Sair de
            todos os aparelhos em Meu perfil para encerrar as sessões no
            serviço. Ao usar o aparelho de outra pessoa, saia e não guarde uma
            cópia dos dados ali.
          </p>
          <p>
            Nos termos do art. 18 da LGPD, você pode exercer seus direitos de
            confirmação de tratamento, acesso, portabilidade/exportação,
            correção, esclarecimentos e eliminação diretamente em Meu perfil.
            Pedidos são registrados para análise da titularidade e das
            obrigações legais de guarda, com acompanhamento pelo próprio painel.
            A solicitação não limpa automaticamente os navegadores ou cópias
            exportadas; guarde uma cópia segura antes de remover os dados locais.
          </p>
        </>
      ) : (
        <>
          <h2>Finalidade do aplicativo</h2>
          <p>
            O AgroLeite Gestão apoia a gestão operacional, reprodutiva,
            nutricional, de pastagens e financeira de propriedades leiteiras.
            Avalie os resultados antes de tomar decisões zootécnicas ou
            contábeis e mantenha a guarda dos documentos fiscais e registros
            originais exigidos por lei.
          </p>
          <h2>Uso responsável e documentos</h2>
          <p>
            Use uma conta própria e registre apenas dados e comprovantes que
            você tem autorização para tratar. Não compartilhe credenciais.
            Restrinja o acesso ao aparelho e proteja os arquivos, relatórios e
            etiquetas exportados. Os comprovantes anexados auxiliam a conferência
            interna e não substituem a guarda legal de notas fiscais originais.
          </p>
          <h2>Carência, reprodução e indicadores</h2>
          <p>
            Os cálculos de carência sanitária, previsão de parto, secagem,
            autonomia de silagem, rotação de piquetes e custos por litro
            dependem da exatidão dos lançamentos e das datas informadas.
            Confirme doses, carências, diagnósticos e protocolos com o
            médico-veterinário e a bula do produto. Os relatórios auxiliam a
            gestão e devem ser conferidos com a contabilidade da propriedade.
          </p>
          <h2>Planos, vigência e disponibilidade</h2>
          <p>
            Cada organização opera dentro dos limites de propriedades, animais e
            equipe do plano vigente. Em caso de vencimento ou cancelamento, os
            registros já salvos permanecem disponíveis para consulta e exportação
            pelo titular até a regularização, sem exclusão automática imediata.
            Conexão é necessária para a primeira abertura, login, sincronização
            e recuperação da conta. Limpar o navegador pode remover registros
            locais ainda não sincronizados.
          </p>
          <h2>Suporte e cobrança</h2>
          <p>
            Envie solicitações de suporte, privacidade ou exclusão por Meu
            perfil. Não há cobrança automática em cartão sem autorização prévia
            do titular; eventuais assinaturas são conferidas pelos canais
            oficiais informados no painel. A equipe nunca solicita sua senha por
            mensagem.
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
