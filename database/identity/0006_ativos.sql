-- Parâmetros históricos. A depreciação é apurada no intervalo solicitado.
CREATE TABLE assets (
 farm_id TEXT NOT NULL REFERENCES farms(id),
 id TEXT NOT NULL,
 actor_id TEXT NOT NULL REFERENCES usuarios(id),
 revision INTEGER NOT NULL,
 created_at INTEGER NOT NULL DEFAULT(unixepoch()),
 updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
 "at" TEXT NOT NULL, "by" TEXT NOT NULL, "date" TEXT NOT NULL,
 name TEXT NOT NULL CHECK(length(trim(name))>0),
 kind TEXT NOT NULL CHECK(kind IN ('Máquina','Instalação','Animal produtivo','Equipamento','Outro')),
 acquisition REAL NOT NULL CHECK(acquisition>0),
 residual REAL NOT NULL CHECK(residual>=0 AND residual<=acquisition),
 months INTEGER NOT NULL CHECK(months BETWEEN 1 AND 1200),
 rate REAL NOT NULL CHECK(rate BETWEEN 0 AND 100),
 animal TEXT, investment TEXT,
 retired TEXT NOT NULL DEFAULT '' CHECK(retired='' OR (retired>="date" AND length(trim(reason))>0)),
 reason TEXT NOT NULL DEFAULT '',
 PRIMARY KEY(farm_id,id),
 CHECK((kind='Animal produtivo')=(animal IS NOT NULL)),
 UNIQUE(farm_id,investment),
 UNIQUE(farm_id,animal),
 FOREIGN KEY(farm_id,animal) REFERENCES animals(farm_id,id),
 FOREIGN KEY(farm_id,investment) REFERENCES financial_entries(farm_id,id),
 FOREIGN KEY(farm_id,revision) REFERENCES sync_queue(farm_id,revision)
) STRICT;
CREATE INDEX assets_delta ON assets(farm_id,revision);
CREATE TRIGGER assets_insert_guard BEFORE INSERT ON assets BEGIN
 SELECT CASE WHEN NEW.investment IS NOT NULL AND NOT EXISTS (
   SELECT 1 FROM financial_entries e
   WHERE e.farm_id=NEW.farm_id AND e.id=NEW.investment
     AND e.type='Investimento' AND e."date"<=NEW."date"
     AND e.amount=NEW.acquisition
     AND (e.animal IS NULL OR e.animal=NEW.animal)
 ) THEN RAISE(ABORT,'investimento_invalido') END;
 SELECT CASE WHEN NEW.animal IS NOT NULL AND NOT EXISTS (
   SELECT 1 FROM animals a
   WHERE a.farm_id=NEW.farm_id AND a.id=NEW.animal
     AND (a.birth='' OR a.birth<=NEW."date")
     AND (a.acquired='' OR a.acquired<=NEW."date")
 ) THEN RAISE(ABORT,'animal_invalido') END;
END;
CREATE TRIGGER assets_update_guard BEFORE UPDATE ON assets BEGIN
 SELECT CASE WHEN NEW."date" IS NOT OLD."date"
   OR NEW.name IS NOT OLD.name
   OR NEW.kind IS NOT OLD.kind
   OR NEW.acquisition IS NOT OLD.acquisition
   OR NEW.residual IS NOT OLD.residual
   OR NEW.months IS NOT OLD.months
   OR NEW.rate IS NOT OLD.rate
   OR NEW.animal IS NOT OLD.animal
   OR NEW.investment IS NOT OLD.investment
   THEN RAISE(ABORT,'ativo_base_imutavel') END;
 SELECT CASE WHEN OLD.retired<>'' AND (NEW.retired='' OR NEW.retired>OLD.retired)
   THEN RAISE(ABORT,'ativo_encerramento_imutavel') END;
END;
CREATE TRIGGER assets_no_delete BEFORE DELETE ON assets BEGIN
 SELECT RAISE(ABORT,'ativo_imutavel');
END;
CREATE TRIGGER finance_linked_asset_guard BEFORE UPDATE ON financial_entries
WHEN (NEW.amount IS NOT OLD.amount OR NEW.type IS NOT OLD.type OR NEW."date" IS NOT OLD."date" OR NEW.animal IS NOT OLD.animal)
  AND EXISTS (SELECT 1 FROM assets a WHERE a.farm_id=OLD.farm_id AND a.investment=OLD.id)
BEGIN
 SELECT RAISE(ABORT,'investimento_vinculado');
END;
