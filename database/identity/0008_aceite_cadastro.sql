ALTER TABLE desafios_google ADD COLUMN termos_versao TEXT;
ALTER TABLE desafios_google ADD COLUMN aceito_em INTEGER;

-- O usuário só existe no D1 após a confirmação da identidade.
CREATE TABLE aceites_pendentes (
  identidade TEXT PRIMARY KEY,
  versao TEXT NOT NULL,
  aceito_em INTEGER NOT NULL,
  expira_em INTEGER NOT NULL
) STRICT;
CREATE INDEX aceites_expiracao ON aceites_pendentes(expira_em);
