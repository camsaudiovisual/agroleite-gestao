-- Somente o serviço de identidade do AgroLeite acessa estas tabelas.
PRAGMA foreign_keys=ON;

CREATE TABLE usuarios (
  id TEXT PRIMARY KEY,
  provedor TEXT NOT NULL CHECK(provedor IN ('google','firebase')),
  sujeito TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  nome TEXT NOT NULL,
  criado_em INTEGER NOT NULL,
  ultimo_acesso INTEGER NOT NULL,
  suspenso_em INTEGER,
  UNIQUE(provedor,sujeito)
) STRICT;
CREATE TABLE sessoes (
  resumo TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  criada_em INTEGER NOT NULL,
  expira_em INTEGER NOT NULL,
  CHECK(expira_em>criada_em)
) STRICT;
CREATE INDEX sessoes_do_usuario ON sessoes(usuario_id);
CREATE INDEX expiracao_sessoes ON sessoes(expira_em);
CREATE TABLE desafios_google (
  resumo TEXT PRIMARY KEY,
  navegador TEXT NOT NULL,
  expira_em INTEGER NOT NULL
) STRICT;
CREATE INDEX expiracao_desafios ON desafios_google(expira_em);
CREATE TABLE limites (
  chave TEXT PRIMARY KEY,
  reinicio INTEGER NOT NULL,
  usos INTEGER NOT NULL DEFAULT 1
) STRICT;
CREATE INDEX expiracao_limites ON limites(reinicio);
CREATE TABLE eventos_conta (
  id TEXT PRIMARY KEY,
  usuario_id TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em INTEGER NOT NULL,
  tipo TEXT NOT NULL CHECK(tipo IN ('entrada','saida','sair_todos','pedido_exclusao','aviso_privacidade','dados_exportados','pedido_suporte','consentimento','retirada_consentimento')),
  versao TEXT
) STRICT;
CREATE INDEX eventos_do_usuario ON eventos_conta(usuario_id,criado_em);
CREATE TABLE chamados (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  assunto TEXT NOT NULL CHECK(assunto IN ('cadastro','privacidade','exclusao','assinatura','suporte')),
  descricao TEXT NOT NULL CHECK(length(descricao) BETWEEN 1 AND 1400),
  situacao TEXT NOT NULL DEFAULT 'aberto' CHECK(situacao IN ('aberto','respondido','concluido')),
  resposta TEXT,
  criado_em INTEGER NOT NULL,
  atualizado_em INTEGER NOT NULL
) STRICT;
CREATE INDEX chamados_em_aberto ON chamados(situacao,atualizado_em);
CREATE INDEX chamados_do_usuario ON chamados(usuario_id,criado_em);
CREATE UNIQUE INDEX unico_pedido_de_exclusao ON chamados(usuario_id) WHERE assunto='exclusao' AND situacao<>'concluido';
CREATE TABLE equipe_comercial (
  usuario_id TEXT PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  criado_em INTEGER NOT NULL
) STRICT;
