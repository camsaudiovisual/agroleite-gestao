-- Controle de silos/volumosos e rotação de pastagens com integridade referencial.
ALTER TABLE inventory_items ADD COLUMN location TEXT NOT NULL DEFAULT '';
ALTER TABLE inventory_items ADD COLUMN quality TEXT NOT NULL DEFAULT '';
ALTER TABLE paddocks ADD COLUMN restDays INTEGER NOT NULL DEFAULT 28 CHECK(restDays >= 0);

CREATE TABLE paddock_events (
  farm_id TEXT NOT NULL REFERENCES farms(id),
  id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  revision INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  "at" TEXT NOT NULL,
  "by" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "paddock" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK(kind IN ('Entrada','Saída','Adubação','Roçada','Calagem')),
  "lot" TEXT NOT NULL,
  "headCount" INTEGER NOT NULL DEFAULT 0 CHECK(headCount >= 0),
  "product" TEXT NOT NULL,
  "dose" TEXT NOT NULL,
  "notes" TEXT NOT NULL,
  PRIMARY KEY(farm_id, id),
  FOREIGN KEY(farm_id, revision) REFERENCES sync_queue(farm_id, revision),
  FOREIGN KEY(farm_id, "paddock") REFERENCES paddocks(farm_id, id)
) STRICT;
CREATE INDEX paddock_events_delta ON paddock_events(farm_id, revision);
CREATE INDEX paddock_events_paddock ON paddock_events(farm_id, paddock, date);
