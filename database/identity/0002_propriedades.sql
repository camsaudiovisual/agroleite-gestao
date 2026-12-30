-- Produtores e colaboradores. O identificador de organização pertence ao titular.
PRAGMA foreign_keys=ON;
CREATE TABLE organizations (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL UNIQUE REFERENCES usuarios(id),
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch())
) STRICT;
CREATE TABLE subscription_plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  animals INTEGER NOT NULL CHECK(animals BETWEEN 1 AND 100000),
  farms INTEGER NOT NULL CHECK(farms BETWEEN 1 AND 1000),
  users INTEGER NOT NULL CHECK(users BETWEEN 1 AND 10000),
  trial_days INTEGER NOT NULL CHECK(trial_days BETWEEN 0 AND 365),
  monthly_cents INTEGER CHECK(monthly_cents>=0),
  yearly_cents INTEGER CHECK(yearly_cents>=0),
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch())
) STRICT;
-- Limites iniciais do piloto, editáveis. Não há cobrança automática.
INSERT INTO subscription_plans (id,name,animals,farms,users,trial_days) VALUES
 ('inicial','Inicial',50,2,3,30),
 ('produtor','Produtor',150,4,8,30),
 ('profissional','Profissional',500,10,20,30),
 ('empresarial','Empresarial',2000,30,100,30);
CREATE TABLE subscriptions (
  organization_id TEXT PRIMARY KEY REFERENCES organizations(id),
  plan_id TEXT NOT NULL REFERENCES subscription_plans(id),
  status TEXT NOT NULL CHECK(status IN ('piloto','teste','ativa','vencida','cancelada')),
  cycle TEXT NOT NULL DEFAULT 'mensal' CHECK(cycle IN ('mensal','anual')),
  due_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  CHECK(status NOT IN ('ativa','teste') OR due_at IS NOT NULL)
) STRICT;
CREATE TABLE subscription_payments (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  cents INTEGER NOT NULL CHECK(cents>0),
  reference TEXT NOT NULL UNIQUE,
  paid_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  actor_id TEXT NOT NULL REFERENCES usuarios(id)
) STRICT;
CREATE INDEX subscription_history ON subscription_payments(organization_id,paid_at);
CREATE TABLE farms (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL CHECK(length(name)>0),
  city TEXT NOT NULL,
  state TEXT NOT NULL CHECK(length(state)=2),
  area REAL NOT NULL CHECK(area>=0),
  version INTEGER NOT NULL DEFAULT 0 CHECK(version>=0),
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch())
) STRICT;
CREATE INDEX farms_org ON farms(organization_id);
CREATE TABLE memberships (
  farm_id TEXT NOT NULL REFERENCES farms(id),
  user_id TEXT NOT NULL REFERENCES usuarios(id),
  role TEXT NOT NULL CHECK(role IN ('owner','admin','manager','employee','consultant')),
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY(farm_id,user_id)
) STRICT;
CREATE INDEX farms_user ON memberships(user_id,farm_id);
CREATE UNIQUE INDEX farm_owner ON memberships(farm_id) WHERE role='owner';
CREATE TABLE invitations (
  id TEXT PRIMARY KEY,
  farm_id TEXT NOT NULL REFERENCES farms(id),
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  email TEXT NOT NULL COLLATE NOCASE,
  role TEXT NOT NULL CHECK(role IN ('admin','manager','employee','consultant')),
  expires INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  status TEXT NOT NULL DEFAULT 'pendente' CHECK(status IN ('pendente','aceito','recusado','cancelado'))
) STRICT;
CREATE UNIQUE INDEX one_invite ON invitations(farm_id,email) WHERE status='pendente';
CREATE INDEX user_invites ON invitations(email,status,expires);
CREATE TABLE access_logs (
  id TEXT PRIMARY KEY,
  farm_id TEXT NOT NULL REFERENCES farms(id),
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  operation TEXT NOT NULL,
  target TEXT NOT NULL,
  previous_role TEXT,
  next_role TEXT,
  created_at INTEGER NOT NULL DEFAULT(unixepoch())
) STRICT;
CREATE INDEX access_history ON access_logs(farm_id,created_at);
CREATE VIEW farm_access AS
  SELECT f.id, f.name, f.city, f.state, f.area, f.version, f.organization_id, m.user_id, m.role, p.name AS plan,
   CASE WHEN s.status IN ('vencida','cancelada') OR (s.due_at IS NOT NULL AND s.due_at<=unixepoch()) THEN 1 ELSE 0 END AS readonly
  FROM farms f JOIN memberships m ON m.farm_id=f.id
  JOIN subscriptions s ON s.organization_id=f.organization_id JOIN subscription_plans p ON p.id=s.plan_id;
CREATE TRIGGER farms_limit BEFORE INSERT ON farms BEGIN
  SELECT CASE WHEN (SELECT COUNT(*) FROM farms WHERE organization_id=NEW.organization_id) >=
    (SELECT p.farms FROM subscriptions s JOIN subscription_plans p ON p.id=s.plan_id WHERE s.organization_id=NEW.organization_id)
    THEN RAISE(ABORT,'limite_fazendas') END;
END;
CREATE TRIGGER membership_limit BEFORE INSERT ON memberships BEGIN
  SELECT CASE WHEN NEW.role='owner' AND NOT EXISTS (
    SELECT 1 FROM farms f JOIN organizations o ON o.id=f.organization_id WHERE f.id=NEW.farm_id AND o.owner_id=NEW.user_id)
    THEN RAISE(ABORT,'titular_invalido') END;
  SELECT CASE WHEN NOT EXISTS(
    SELECT 1 FROM memberships m JOIN farms f ON f.id=m.farm_id JOIN farms dest ON f.organization_id=dest.organization_id
    WHERE dest.id=NEW.farm_id AND m.user_id=NEW.user_id)
    AND (SELECT COUNT(DISTINCT m.user_id) FROM memberships m JOIN farms f ON f.id=m.farm_id JOIN farms dest ON f.organization_id=dest.organization_id WHERE dest.id=NEW.farm_id)
    >=(SELECT p.users FROM farms f JOIN subscriptions s ON f.organization_id=s.organization_id JOIN subscription_plans p ON p.id=s.plan_id WHERE f.id=NEW.farm_id)
    THEN RAISE(ABORT,'limite_usuarios') END;
END;
-- Recibo permanente de cada comando. A fila ainda não enviada fica no IndexedDB.
CREATE TABLE sync_queue (
  farm_id TEXT NOT NULL REFERENCES farms(id),
  id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  role TEXT NOT NULL,
  kind TEXT NOT NULL,
  digest TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision>0),
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY (farm_id,id),
  UNIQUE(farm_id,revision)
) STRICT;
CREATE TRIGGER version_guard BEFORE INSERT ON sync_queue BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM farm_access WHERE id=NEW.farm_id AND user_id=NEW.actor_id AND role=NEW.role AND readonly=0 AND role<>'consultant')
    THEN RAISE(ABORT,'sem_permissao') END;
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM farms WHERE id=NEW.farm_id AND version=NEW.revision-1)
    THEN RAISE(ABORT,'versao_obsoleta') END;
END;
CREATE TRIGGER advance_version AFTER INSERT ON sync_queue BEGIN
  UPDATE farms SET version=NEW.revision, updated_at=unixepoch() WHERE id=NEW.farm_id;
END;
CREATE TABLE notification_preferences(
  farm_id TEXT NOT NULL, user_id TEXT NOT NULL,
  enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
  created_at INTEGER NOT NULL DEFAULT(unixepoch()), updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY(farm_id,user_id),
  FOREIGN KEY(farm_id,user_id) REFERENCES memberships(farm_id,user_id) ON DELETE CASCADE
) STRICT;
