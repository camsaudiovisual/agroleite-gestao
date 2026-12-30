-- A autorização é reavaliada na mesma transação que registra o convite ou a mudança.
CREATE TRIGGER access_guard BEFORE INSERT ON access_logs BEGIN
  SELECT CASE WHEN NEW.operation IN ('convidar','cancelar','remover','perfil') AND NOT EXISTS (
    SELECT 1 FROM farm_access a WHERE a.id=NEW.farm_id AND a.user_id=NEW.actor_id AND
      (a.readonly=0 OR NEW.operation IN ('cancelar','remover')) AND
      (a.role='owner' OR (a.role='admin' AND coalesce(NEW.next_role,'')<>'admin' AND coalesce(NEW.previous_role,'')<>'admin'))
    ) THEN RAISE(ABORT,'sem_permissao') END;
  SELECT CASE WHEN NEW.operation IN ('remover','perfil') AND NOT EXISTS (
    SELECT 1 FROM memberships WHERE farm_id=NEW.farm_id AND user_id=NEW.target AND role=NEW.previous_role AND role<>'owner' AND user_id<>NEW.actor_id
    ) THEN RAISE(ABORT,'sem_permissao') END;
  SELECT CASE WHEN NEW.operation IN ('aceitar','recusar') AND NOT EXISTS (
    SELECT 1 FROM invitations i JOIN usuarios u ON u.email=i.email
      JOIN farm_access a ON a.id=i.farm_id AND a.user_id=i.actor_id
    WHERE i.id=NEW.target AND i.farm_id=NEW.farm_id AND u.id=NEW.actor_id AND i.status='pendente' AND i.expires>unixepoch()
      AND i.role=NEW.next_role AND (NEW.operation='recusar' OR (a.readonly=0 AND (a.role='owner' OR (a.role='admin' AND i.role<>'admin'))))
    ) THEN RAISE(ABORT,'sem_permissao') END;
  SELECT CASE WHEN NEW.operation='cancelar' AND NOT EXISTS(
    SELECT 1 FROM invitations WHERE id=NEW.target AND farm_id=NEW.farm_id AND status='pendente' AND role=NEW.previous_role
    ) THEN RAISE(ABORT,'sem_permissao') END;
END;
CREATE TRIGGER protect_owner_update BEFORE UPDATE OF role ON memberships WHEN OLD.role='owner' OR NEW.role='owner'
BEGIN SELECT RAISE(ABORT,'titular_invalido'); END;
CREATE TRIGGER protect_owner_delete BEFORE DELETE ON memberships WHEN OLD.role='owner'
BEGIN SELECT RAISE(ABORT,'titular_invalido'); END;
