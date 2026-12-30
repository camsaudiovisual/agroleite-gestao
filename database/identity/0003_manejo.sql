-- Todas as referências de domínio incluem a fazenda, inclusive genealogia, lote e dietas.
CREATE TABLE animals (
  farm_id TEXT NOT NULL REFERENCES farms(id),
  id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  revision INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  "at" TEXT NOT NULL,
  "by" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "tag" TEXT NOT NULL COLLATE NOCASE,
  "name" TEXT NOT NULL,
  "sex" TEXT NOT NULL CHECK(sex IN ('Macho','Fêmea')),
  "category" TEXT NOT NULL,
  "breed" TEXT NOT NULL,
  "status" TEXT NOT NULL CHECK(status IN ('Ativo','Morto','Vendido','Descartado','Transferido')),
  "birth" TEXT NOT NULL,
  "origin" TEXT NOT NULL,
  "lot" TEXT NOT NULL,
  "blood" TEXT NOT NULL,
  "mother" TEXT,
  "father" TEXT,
  "price" REAL NOT NULL CHECK("price">=0),
  "acquired" TEXT NOT NULL,
  PRIMARY KEY(farm_id,id),
  FOREIGN KEY(farm_id,revision) REFERENCES sync_queue(farm_id,revision),
  UNIQUE(farm_id,tag),
  CHECK(id<>mother AND id<>father),
  FOREIGN KEY(farm_id,"mother") REFERENCES animals(farm_id,id),
  FOREIGN KEY(farm_id,"father") REFERENCES animals(farm_id,id)
) STRICT;
CREATE INDEX animals_delta ON animals(farm_id,revision);
CREATE TABLE inventory_items (
  farm_id TEXT NOT NULL REFERENCES farms(id),
  id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  revision INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  "at" TEXT NOT NULL,
  "by" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "name" TEXT NOT NULL COLLATE NOCASE,
  "unit" TEXT NOT NULL CHECK(unit IN ('kg','t','mL','L','un')),
  "minimum" REAL NOT NULL CHECK("minimum">=0),
  "kind" TEXT NOT NULL,
  "lot" TEXT NOT NULL,
  "expires" TEXT NOT NULL,
  PRIMARY KEY(farm_id,id),
  FOREIGN KEY(farm_id,revision) REFERENCES sync_queue(farm_id,revision),
  UNIQUE(farm_id,name,lot)
) STRICT;
CREATE INDEX inventory_items_delta ON inventory_items(farm_id,revision);
CREATE TABLE paddocks (
  farm_id TEXT NOT NULL REFERENCES farms(id),
  id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  revision INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  "at" TEXT NOT NULL,
  "by" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "area" REAL NOT NULL CHECK("area">0),
  "grass" TEXT NOT NULL,
  "limit" REAL NOT NULL CHECK("limit">=0),
  PRIMARY KEY(farm_id,id),
  FOREIGN KEY(farm_id,revision) REFERENCES sync_queue(farm_id,revision)
) STRICT;
CREATE INDEX paddocks_delta ON paddocks(farm_id,revision);
CREATE TABLE animal_events (
  farm_id TEXT NOT NULL REFERENCES farms(id),
  id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  revision INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  "at" TEXT NOT NULL,
  "by" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "animal" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "notes" TEXT NOT NULL,
  "weight" REAL CHECK(weight>0),
  "due" TEXT NOT NULL,
  PRIMARY KEY(farm_id,id),
  FOREIGN KEY(farm_id,revision) REFERENCES sync_queue(farm_id,revision),
  FOREIGN KEY(farm_id,"animal") REFERENCES animals(farm_id,id)
) STRICT;
CREATE INDEX animal_events_delta ON animal_events(farm_id,revision);
CREATE INDEX animal_events_animal ON animal_events(farm_id,animal,date);
CREATE TABLE health_events (
  farm_id TEXT NOT NULL REFERENCES farms(id),
  id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  revision INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  "at" TEXT NOT NULL,
  "by" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "animal" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "drug" TEXT NOT NULL,
  "ingredient" TEXT NOT NULL,
  "dose" TEXT NOT NULL,
  "route" TEXT NOT NULL,
  "first" TEXT NOT NULL,
  "last" TEXT NOT NULL,
  "until" TEXT NOT NULL,
  "meatUntil" TEXT NOT NULL,
  "notes" TEXT NOT NULL,
  PRIMARY KEY(farm_id,id),
  FOREIGN KEY(farm_id,revision) REFERENCES sync_queue(farm_id,revision),
  CHECK(first<=last AND last<=until AND last<=meatUntil),
  FOREIGN KEY(farm_id,"animal") REFERENCES animals(farm_id,id)
) STRICT;
CREATE INDEX health_events_delta ON health_events(farm_id,revision);
CREATE INDEX health_events_animal ON health_events(farm_id,animal,date);
CREATE TABLE milk_records (
  farm_id TEXT NOT NULL REFERENCES farms(id),
  id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  revision INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  "at" TEXT NOT NULL,
  "by" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "animal" TEXT NOT NULL,
  "shift" TEXT NOT NULL CHECK(shift IN ('Manhã','Tarde','Noite')),
  "liters" REAL NOT NULL CHECK("liters">0),
  "discard" REAL NOT NULL CHECK("discard">=0),
  "internal" REAL NOT NULL CHECK("internal">=0),
  "reason" TEXT NOT NULL,
  "batch" TEXT NOT NULL,
  PRIMARY KEY(farm_id,id),
  FOREIGN KEY(farm_id,revision) REFERENCES sync_queue(farm_id,revision),
  CHECK(round(discard+internal,3)<=liters),
  CHECK(discard=0 OR length(trim(reason))>0),
  FOREIGN KEY(farm_id,"animal") REFERENCES animals(farm_id,id)
) STRICT;
CREATE INDEX milk_records_delta ON milk_records(farm_id,revision);
CREATE INDEX milk_records_animal ON milk_records(farm_id,animal,date);
CREATE TABLE inventory_movements (
  farm_id TEXT NOT NULL REFERENCES farms(id),
  id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  revision INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  "at" TEXT NOT NULL,
  "by" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "item" TEXT NOT NULL,
  "qty" REAL NOT NULL CHECK(qty<>0),
  "price" REAL NOT NULL CHECK("price">=0),
  "kind" TEXT NOT NULL,
  "animal" TEXT,
  "lot" TEXT NOT NULL,
  "notes" TEXT NOT NULL,
  PRIMARY KEY(farm_id,id),
  FOREIGN KEY(farm_id,revision) REFERENCES sync_queue(farm_id,revision),
  FOREIGN KEY(farm_id,"item") REFERENCES inventory_items(farm_id,id),
  FOREIGN KEY(farm_id,"animal") REFERENCES animals(farm_id,id)
) STRICT;
CREATE INDEX inventory_movements_delta ON inventory_movements(farm_id,revision);
CREATE INDEX inventory_movements_animal ON inventory_movements(farm_id,animal,date);
CREATE TABLE diets (
  farm_id TEXT NOT NULL REFERENCES farms(id),
  id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  revision INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  "at" TEXT NOT NULL,
  "by" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "group" TEXT NOT NULL,
  PRIMARY KEY(farm_id,id),
  FOREIGN KEY(farm_id,revision) REFERENCES sync_queue(farm_id,revision)
) STRICT;
CREATE INDEX diets_delta ON diets(farm_id,revision);
CREATE TABLE milk_deliveries (
  farm_id TEXT NOT NULL REFERENCES farms(id),
  id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  revision INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  "at" TEXT NOT NULL,
  "by" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "customer" TEXT NOT NULL,
  "liters" REAL NOT NULL CHECK("liters">0),
  "price" REAL NOT NULL CHECK("price">0),
  PRIMARY KEY(farm_id,id),
  FOREIGN KEY(farm_id,revision) REFERENCES sync_queue(farm_id,revision)
) STRICT;
CREATE INDEX milk_deliveries_delta ON milk_deliveries(farm_id,revision);
CREATE TABLE financial_entries (
  farm_id TEXT NOT NULL REFERENCES farms(id),
  id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  revision INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  "at" TEXT NOT NULL,
  "by" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "type" TEXT NOT NULL CHECK(type IN ('Receita','Despesa','Investimento','Custo econômico')),
  "category" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "amount" REAL NOT NULL CHECK("amount">0),
  "ref" TEXT NOT NULL,
  "party" TEXT NOT NULL,
  "center" TEXT NOT NULL,
  "method" TEXT NOT NULL,
  "due" TEXT NOT NULL,
  "paid" TEXT NOT NULL,
  "animal" TEXT,
  PRIMARY KEY(farm_id,id),
  FOREIGN KEY(farm_id,revision) REFERENCES sync_queue(farm_id,revision),
  FOREIGN KEY(farm_id,"animal") REFERENCES animals(farm_id,id)
) STRICT;
CREATE INDEX financial_entries_delta ON financial_entries(farm_id,revision);
CREATE INDEX financial_entries_animal ON financial_entries(farm_id,animal,date);
CREATE TABLE reminders (
  farm_id TEXT NOT NULL REFERENCES farms(id),
  id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  revision INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  "at" TEXT NOT NULL,
  "by" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "animal" TEXT,
  "title" TEXT NOT NULL,
  "done" INTEGER NOT NULL CHECK(done IN (0,1)),
  PRIMARY KEY(farm_id,id),
  FOREIGN KEY(farm_id,revision) REFERENCES sync_queue(farm_id,revision),
  FOREIGN KEY(farm_id,"animal") REFERENCES animals(farm_id,id)
) STRICT;
CREATE INDEX reminders_delta ON reminders(farm_id,revision);
CREATE INDEX reminders_animal ON reminders(farm_id,animal,date);
CREATE TABLE audit_logs (
  farm_id TEXT NOT NULL REFERENCES farms(id),
  id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  revision INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  "at" TEXT NOT NULL,
  "by" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  PRIMARY KEY(farm_id,id),
  FOREIGN KEY(farm_id,revision) REFERENCES sync_queue(farm_id,revision)
) STRICT;
CREATE INDEX audit_logs_delta ON audit_logs(farm_id,revision);
CREATE UNIQUE INDEX milk_shift ON milk_records(farm_id,animal,substr(date,1,10),shift);
CREATE UNIQUE INDEX source_once ON financial_entries(farm_id,ref) WHERE ref<>'';
CREATE INDEX inventory_by_item ON inventory_movements(farm_id,item,date);
CREATE INDEX health_by_window ON health_events(farm_id,animal,first,until);
CREATE INDEX finance_by_due ON financial_entries(farm_id,due,paid);
CREATE INDEX reminder_by_due ON reminders(farm_id,done,date);
CREATE TRIGGER animal_limit BEFORE INSERT ON animals
WHEN NEW.status='Ativo' AND NOT EXISTS (SELECT 1 FROM animals WHERE farm_id=NEW.farm_id AND id=NEW.id)
BEGIN
  SELECT CASE WHEN (SELECT COUNT(*) FROM animals a JOIN farms f ON a.farm_id=f.id JOIN farms dest ON dest.organization_id=f.organization_id WHERE dest.id=NEW.farm_id AND a.status='Ativo') >=
    (SELECT p.animals FROM farms f JOIN subscriptions s ON s.organization_id=f.organization_id JOIN subscription_plans p ON p.id=s.plan_id WHERE f.id=NEW.farm_id)
    THEN RAISE(ABORT,'limite_animais') END;
END;
CREATE TRIGGER milk_guard BEFORE INSERT ON milk_records BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM animals a WHERE a.farm_id=NEW.farm_id AND a.id=NEW.animal AND a.status='Ativo' AND a.category='Vaca em lactação' AND a.sex='Fêmea')
    THEN RAISE(ABORT,'vaca_invalida') END;
  SELECT CASE WHEN NEW.discard<NEW.liters AND EXISTS(SELECT 1 FROM health_events h WHERE h.farm_id=NEW.farm_id AND h.animal=NEW.animal AND h.first<=NEW.date AND NEW.date<h.until)
    THEN RAISE(ABORT,'carencia_ativa') END;
END;
CREATE VIEW milk_available AS
 SELECT m.*, CASE WHEN EXISTS(SELECT 1 FROM health_events h WHERE h.farm_id=m.farm_id AND h.animal=m.animal AND h.first<=m.date AND m.date<h.until)
 THEN 0 ELSE round(m.liters-m.discard-m.internal,3) END AS available FROM milk_records m;
CREATE TRIGGER stock_guard BEFORE INSERT ON inventory_movements BEGIN
  SELECT CASE WHEN EXISTS (SELECT 1 FROM inventory_movements m WHERE m.farm_id=NEW.farm_id AND m.item=NEW.item AND m.date>NEW.date)
    THEN RAISE(ABORT,'estoque_retroativo') END;
  SELECT CASE WHEN round(coalesce((SELECT sum(qty) FROM inventory_movements m WHERE m.farm_id=NEW.farm_id AND m.item=NEW.item),0)+NEW.qty,3)<0
    THEN RAISE(ABORT,'saldo_insuficiente') END;
END;
CREATE TABLE diet_items (
  farm_id TEXT NOT NULL, diet_id TEXT NOT NULL, item TEXT NOT NULL,
  quantity REAL NOT NULL CHECK(quantity>0), unitCost REAL NOT NULL CHECK(unitCost>=0),
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY(farm_id,diet_id,item),
  FOREIGN KEY(farm_id,diet_id) REFERENCES diets(farm_id,id),
  FOREIGN KEY(farm_id,item) REFERENCES inventory_items(farm_id,id)
) STRICT;
CREATE TABLE attachments (
  farm_id TEXT NOT NULL, id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  revision INTEGER NOT NULL,
  animal TEXT, entry TEXT, delivery TEXT,
  name TEXT NOT NULL, content TEXT NOT NULL CHECK(length(content) BETWEEN 10 AND 500000),
  created_at INTEGER NOT NULL DEFAULT(unixepoch()), updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY(farm_id,id),
  CHECK((animal IS NOT NULL)+(entry IS NOT NULL)+(delivery IS NOT NULL)=1),
  FOREIGN KEY(farm_id,revision) REFERENCES sync_queue(farm_id,revision),
  FOREIGN KEY(farm_id,animal) REFERENCES animals(farm_id,id),
  FOREIGN KEY(farm_id,entry) REFERENCES financial_entries(farm_id,id),
  FOREIGN KEY(farm_id,delivery) REFERENCES milk_deliveries(farm_id,id)
) STRICT;
CREATE INDEX attachment_delta ON attachments(farm_id,revision);
CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_logs BEGIN SELECT RAISE(ABORT,'historico_imutavel'); END;
CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_logs BEGIN SELECT RAISE(ABORT,'historico_imutavel'); END;
-- Estas projeções evitam duplicar lançamentos e custos nas diferentes fichas.
CREATE VIEW users AS SELECT id,nome AS name, email, criado_em AS created_at FROM usuarios;
CREATE VIEW animal_relations AS SELECT farm_id,id AS animal,mother,father FROM animals WHERE mother IS NOT NULL OR father IS NOT NULL;
CREATE VIEW animal_weights AS SELECT * FROM animal_events WHERE kind='Pesagem';
CREATE VIEW animal_movements AS SELECT * FROM animal_events WHERE kind IN ('Vendido','Morto','Descartado','Transferido','Alteração cadastral');
CREATE VIEW reproductive_events AS SELECT * FROM animal_events WHERE kind NOT IN ('Pesagem','Vendido','Morto','Descartado','Transferido','Alteração cadastral');
CREATE VIEW vaccinations AS SELECT * FROM health_events WHERE kind='Vacina';
CREATE VIEW medicines AS SELECT * FROM inventory_items WHERE kind IN ('Medicamento','Vacina');
CREATE VIEW feed_ingredients AS SELECT * FROM inventory_items WHERE kind IN ('Ingrediente','Volumoso','Ração');
CREATE VIEW feed_consumption AS SELECT m.* FROM inventory_movements m JOIN feed_ingredients i ON m.farm_id=i.farm_id AND m.item=i.id WHERE m.kind='Consumo';
CREATE VIEW purchases AS SELECT m.*, f.id AS entry_id, f.party AS supplier FROM inventory_movements m JOIN financial_entries f ON m.farm_id=f.farm_id AND f.ref='estoque:'||m.id WHERE m.kind='Compra';
CREATE VIEW sales AS SELECT * FROM financial_entries WHERE type='Receita';
CREATE VIEW payment_records AS SELECT * FROM financial_entries WHERE paid<>'';
CREATE VIEW suppliers AS SELECT DISTINCT farm_id,party AS name FROM financial_entries WHERE type='Despesa' AND party<>'';
CREATE VIEW customers AS SELECT DISTINCT farm_id,party AS name FROM financial_entries WHERE type='Receita' AND party<>'';
CREATE VIEW financial_categories AS SELECT DISTINCT farm_id,category,type FROM financial_entries;
CREATE VIEW breeds AS SELECT DISTINCT farm_id,breed FROM animals WHERE breed<>'';
CREATE VIEW animal_categories AS SELECT DISTINCT farm_id,category FROM animals;
