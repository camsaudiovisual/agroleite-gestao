-- Evolução aditiva. Organizações no piloto continuam no piloto até decisão explícita.
ALTER TABLE subscription_plans ADD COLUMN revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0);
ALTER TABLE subscriptions ADD COLUMN revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0);
ALTER TABLE chamados ADD COLUMN revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0);
CREATE INDEX subscriptions_status_due ON subscriptions(status,due_at);
CREATE INDEX animals_usage ON animals(farm_id,status);
CREATE INDEX ticket_queue ON chamados(atualizado_em,id);
CREATE VIEW subscription_summary AS
 SELECT s.organization_id, s.plan_id, s.cycle, s.due_at, s.revision, s.updated_at,
   CASE WHEN s.status IN ('ativa','teste') AND s.due_at<=unixepoch() THEN 'vencida' ELSE s.status END AS status,
   (SELECT COUNT(*) FROM farms f WHERE f.organization_id=s.organization_id) AS farms,
   (SELECT COUNT(DISTINCT m.user_id) FROM memberships m JOIN farms f ON m.farm_id=f.id WHERE f.organization_id=s.organization_id) AS users,
   (SELECT COUNT(*) FROM animals a JOIN farms f ON a.farm_id=f.id WHERE f.organization_id=s.organization_id AND a.status='Ativo') AS animals
 FROM subscriptions s;

CREATE TABLE commercial_audit_logs (
 id TEXT PRIMARY KEY,
 actor_id TEXT NOT NULL REFERENCES usuarios(id),
 operation TEXT NOT NULL CHECK(operation IN ('plano','assinatura','pagamento','chamado')),
 target_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=0),
 before_json TEXT NOT NULL CHECK(json_valid(before_json)),
 after_json TEXT NOT NULL CHECK(json_valid(after_json)),
 reason TEXT NOT NULL CHECK(length(reason) BETWEEN 3 AND 300),
 created_at INTEGER NOT NULL DEFAULT(unixepoch())
) STRICT;
CREATE INDEX commercial_history ON commercial_audit_logs(target_id,created_at);
-- A primeira escrita de cada lote valida perfil e versão na mesma transação das alterações.
CREATE TRIGGER commercial_guard BEFORE INSERT ON commercial_audit_logs BEGIN
 SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM equipe_comercial c JOIN usuarios u ON u.id=c.usuario_id
  WHERE c.usuario_id=NEW.actor_id AND u.suspenso_em IS NULL) THEN RAISE(ABORT,'comercial_revogado') END;
 SELECT CASE WHEN NEW.operation='plano' AND NOT EXISTS
  (SELECT 1 FROM subscription_plans WHERE id=NEW.target_id AND revision=NEW.revision)
  THEN RAISE(ABORT,'comercial_conflito') END;
 SELECT CASE WHEN NEW.operation IN ('assinatura','pagamento') AND NOT EXISTS
  (SELECT 1 FROM subscriptions WHERE organization_id=NEW.target_id AND revision=NEW.revision)
  THEN RAISE(ABORT,'comercial_conflito') END;
 SELECT CASE WHEN NEW.operation IN ('assinatura','pagamento') AND NOT EXISTS
  (SELECT 1 FROM subscription_plans WHERE id=json_extract(NEW.after_json,'$.plan_id') AND revision=json_extract(NEW.after_json,'$.planRevision'))
  THEN RAISE(ABORT,'comercial_conflito') END;
 SELECT CASE WHEN NEW.operation='chamado' AND NOT EXISTS
  (SELECT 1 FROM chamados WHERE id=NEW.target_id AND revision=NEW.revision AND situacao<>'concluido')
  THEN RAISE(ABORT,'comercial_conflito') END;
END;
CREATE TRIGGER commercial_no_delete BEFORE DELETE ON commercial_audit_logs BEGIN SELECT RAISE(ABORT,'auditoria_comercial_imutavel'); END;
CREATE TRIGGER commercial_no_update BEFORE UPDATE ON commercial_audit_logs BEGIN SELECT RAISE(ABORT,'auditoria_comercial_imutavel'); END;
CREATE TRIGGER payment_no_delete BEFORE DELETE ON subscription_payments BEGIN SELECT RAISE(ABORT,'pagamento_imutavel'); END;
CREATE TRIGGER payment_no_update BEFORE UPDATE ON subscription_payments BEGIN SELECT RAISE(ABORT,'pagamento_imutavel'); END;
