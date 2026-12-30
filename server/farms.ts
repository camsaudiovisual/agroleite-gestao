import type {
  D1Database,
  D1PreparedStatement,
} from "@cloudflare/workers-types";
import type { Account } from "./identity.ts";
import { HttpError, digest, json, now, type Env } from "./http.ts";
import { tables, tableKeys, type TableKey } from "./tables.ts";
import { emptyFarm, type Data, type Farm } from "../src/domain.ts";
import {
  applyCommand,
  commandForm,
  parseCommand,
  mayWrite,
  financialAccess,
  uuid,
  type Access,
  type Command,
} from "../src/commands.ts";

type Row = Record<string, unknown>;
type AccessRow = Omit<Access, "readonly"> & {
  readonly: number;
  city: string;
  state: string;
  area: number;
};
const denied = () =>
  new HttpError(403, "Seu acesso a esta fazenda não permite a operação.");
const conflict = () =>
  new HttpError(
    409,
    "A fazenda foi alterada em outro aparelho. Confira as mudanças antes de reenviar.",
  );
export function dbFailure(err: unknown): never {
  const message = String(err);
  if (message.includes("versao_obsoleta")) throw conflict();
  if (message.includes("sem_permissao")) throw denied();
  for (const [code, label] of [
    ["limite_fazendas", "fazendas"],
    ["limite_usuarios", "usuários"],
    ["limite_animais", "animais ativos"],
  ]) {
    if (message.includes(code))
      throw new HttpError(
        422,
        "O plano atingiu o limite de " +
          label +
          ". Consulte o titular da conta.",
      );
  }
  if (
    message.includes("UNIQUE constraint") ||
    message.includes("constraint failed")
  )
    throw new HttpError(
      409,
      "O registro já existe ou tem um vínculo inválido. Confira a fazenda.",
    );
  throw err;
}
const accessQuery = (db: D1Database, user: Account, id: string) =>
  db
    .prepare(
      "SELECT id, name, state, city, area, version, role, readonly, plan FROM farm_access WHERE user_id=? AND id=?",
    )
    .bind(user.id, id);
export async function requireFarm(db: D1Database, user: Account, id: string) {
  if (typeof id !== "string" || !uuid.test(id)) throw denied();
  const access = await accessQuery(db, user, id).first<AccessRow>();
  if (!access) throw denied();
  return access;
}
function summary(a: AccessRow): Access {
  const { id, name, version, role, plan } = a;
  return { id, name, version, role, plan, readonly: !!a.readonly };
}
export async function listFarms(env: Env, user: Account) {
  const db = env.CONTAS;
  const [farms, invitations] = await db.batch([
    db
      .prepare(
        "SELECT id, name, version, role, readonly, plan FROM farm_access WHERE user_id=? ORDER BY name,id",
      )
      .bind(user.id),
    db
      .prepare(
        "SELECT i.id, f.name, i.role, i.expires FROM invitations i JOIN farms f ON f.id=i.farm_id WHERE i.email=? AND i.status='pendente' AND i.expires>?",
      )
      .bind(user.email, now()),
  ]);
  return json({
    farms: (farms.results as AccessRow[]).map(summary),
    invitations: invitations.results,
  });
}
const quoted = (column: string) => '"' + column + '"';
function decoded(key: TableKey, row: Row) {
  const record = { ...row };
  for (const k of tables[key].nullable) record[k] ??= "";
  if (key === "tasks") record.done = !!row.done;
  if (key === "events" && row.weight === null) delete record.weight;
  return record;
}
// Cada operação lê apenas os conjuntos necessários para sua validação.
const needs: Record<string, TableKey[]> = {
  fazenda: [],
  editar: [],
  piquete: [],
  piqueteManejo: ["paddocks", "paddockEvents"],
  silo: ["stock"],
  anexo: ["finance", "sales"],
  animal: ["animals"],
  cadastro: ["animals", "milk"],
  baixa: ["animals", "assets"],
  ativo: ["assets", "animals", "finance"],
  encerrarAtivo: ["assets"],
  evento: ["animals", "events"],
  pesagem: ["animals"],
  tratamento: ["animals"],
  leite: ["animals", "health", "milk"],
  tarefa: ["animals"],
  concluir: ["tasks"],
  insumo: ["stock"],
  movimento: ["stock", "moves", "animals"],
  dieta: ["stock", "moves"],
  venda: ["milk", "sales", "health", "animals"],
  dinheiro: ["animals"],
  quitar: ["finance"],
  correcao: ["finance", "assets"],
};
async function readRows(
  db: D1Database,
  user: Account,
  a: AccessRow,
  since: number,
  kind?: string,
) {
  const full = !kind;
  const money = !!kind || financialAccess(a.role);
  const keys = kind
    ? needs[kind]
    : tableKeys.filter(
        (k) => money || !["sales", "finance", "audit", "assets"].includes(k),
      );
  if (!keys) throw new HttpError(422, "Ação desconhecida.");
  const sql = [accessQuery(db, user, a.id)];
  for (const key of keys) {
    const { fields, name } = tables[key];
    const columns = fields
      .map((column) =>
        !money && column === "price"
          ? "0 AS price"
          : !money && key === "moves" && column === "notes"
            ? "CASE WHEN kind IN ('Compra','Entrada','Saldo inicial') THEN '' ELSE notes END AS notes"
            : quoted(column),
      )
      .join(",");
    sql.push(
      db
        .prepare(
          "SELECT " +
            columns +
            " FROM " +
            name +
            " WHERE farm_id=? AND revision>? ORDER BY rowid",
        )
        .bind(a.id, since),
    );
  }
  if (full) {
    sql.push(
      db
        .prepare(
          "SELECT i.diet_id,i.item,i.quantity," +
            (money ? "i.unitCost" : "0 AS unitCost") +
            " FROM diet_items i JOIN diets d ON d.farm_id=i.farm_id AND d.id=i.diet_id WHERE d.farm_id=? AND d.revision>? ORDER BY i.rowid",
        )
        .bind(a.id, since),
    );
    sql.push(
      db
        .prepare(
          money
            ? "SELECT animal,entry,delivery,name,content FROM attachments WHERE farm_id=? AND revision>?"
            : "SELECT animal,NULL AS entry,NULL AS delivery,name,content FROM attachments WHERE farm_id=? AND animal IS NOT NULL AND revision>?",
        )
        .bind(a.id, since),
    );
  }
  const [auth, ...result] = await db.batch<Row>(sql);
  const access = auth.results[0] as AccessRow | undefined;
  if (!access || a.role !== access.role) throw denied();
  if (access.version !== a.version) throw conflict();
  const { id, name, city, state, area } = access;
  const farm: Farm = { ...emptyFarm(), id, name, city, state, area };
  keys.forEach((key, i) => {
    (farm[key] as unknown[]) = result[i].results.map((row) =>
      decoded(key, row),
    );
  });
  if (full) {
    const diets = new Map(
      farm.diets.map((d) => {
        d.items = [];
        return [d.id, d];
      }),
    );
    for (const row of result[keys.length].results) {
      const { diet_id, ...item } = row;
      diets
        .get(diet_id as string)
        ?.items.push(item as Farm["diets"][number]["items"][number]);
    }
    const photos = new Map<string, string>();
    const entryReceipts = new Map<string, { name: string; content: string }>();
    const deliveryReceipts = new Map<
      string,
      { name: string; content: string }
    >();
    for (const row of result[keys.length + 1].results) {
      if (row.animal) photos.set(row.animal as string, row.content as string);
      else if (row.entry)
        entryReceipts.set(row.entry as string, {
          name: (row.name as string) || "Comprovante",
          content: row.content as string,
        });
      else if (row.delivery)
        deliveryReceipts.set(row.delivery as string, {
          name: (row.name as string) || "Comprovante",
          content: row.content as string,
        });
    }
    for (const record of farm.animals)
      if (photos.has(record.id)) record.photo = photos.get(record.id);
    for (const record of farm.finance) {
      const rec = entryReceipts.get(record.id);
      if (rec) {
        record.receipt = rec.content;
        record.receiptName = rec.name;
      }
    }
    for (const record of farm.sales) {
      const rec = deliveryReceipts.get(record.id);
      if (rec) {
        record.receipt = rec.content;
        record.receiptName = rec.name;
      }
    }
  }
  return farm;
}
export async function readFarm(
  env: Env,
  user: Account,
  id: string,
  query: URLSearchParams,
) {
  const a = await requireFarm(env.CONTAS, user, id);
  const since = Number(query.get("desde") || 0);
  if (!Number.isSafeInteger(since) || since < 0 || since > a.version)
    throw conflict();
  const farm = await readRows(env.CONTAS, user, a, since);
  return json({ farm, access: summary(a), since });
}
function tableChange(
  db: D1Database,
  key: TableKey,
  values: Row[],
  c: Command,
  user: Account,
  update: boolean,
) {
  const { fields, name, nullable } = tables[key];
  const entries = values.map((row) =>
    fields.map((k) => {
      if (!row[k] && (nullable as readonly string[]).includes(k)) return null;
      if (k === "done") return Number(!!row[k]);
      if (k === "weight") return row[k] ?? null;
      if (k === "restDays") return row[k] ?? 28;
      if (k === "headCount") return row[k] ?? 0;
      return row[k] ?? "";
    }),
  );
  const columns = fields.map(quoted).join(",");
  const extract = fields
    .map((_, i) => "json_extract(value,'$[" + i + "]')")
    .join(",");
  const assignment = fields
    .slice(1)
    .map((k) => quoted(k) + "=excluded." + quoted(k))
    .join(",");
  const suffix = update
    ? " ON CONFLICT(farm_id,id) DO UPDATE SET revision=excluded.revision,actor_id=excluded.actor_id,updated_at=unixepoch()," +
      assignment
    : "";
  return db
    .prepare(
      "INSERT INTO " +
        name +
        "(farm_id,actor_id,revision," +
        columns +
        ") SELECT ?,?,?," +
        extract +
        " FROM json_each(?) WHERE 1" +
        suffix,
    )
    .bind(c.farmId, user.id, c.base + 1, JSON.stringify(entries));
}
function persistRows(
  db: D1Database,
  user: Account,
  c: Command,
  old: Farm,
  farm: Farm,
) {
  const sql: D1PreparedStatement[] = [];
  for (const key of tableKeys) {
    const previous = new Map<string, unknown>(old[key].map((v) => [v.id, v]));
    const additions: Row[] = [],
      updates: Row[] = [];
    for (const row of farm[key]) {
      const before = previous.get(row.id);
      if (!before) additions.push(row);
      else if (JSON.stringify(row) !== JSON.stringify(before))
        updates.push(row);
    }
    if (additions.length)
      sql.push(tableChange(db, key, additions, c, user, false));
    if (updates.length) sql.push(tableChange(db, key, updates, c, user, true));
    if (key === "diets")
      for (const d of additions) {
        sql.push(
          db
            .prepare(
              "INSERT INTO diet_items(farm_id,diet_id,item,quantity,unitCost) SELECT ?,?,json_extract(value,'$.item'),json_extract(value,'$.quantity'),json_extract(value,'$.unitCost') FROM json_each(?)",
            )
            .bind(c.farmId, d.id, JSON.stringify(d.items)),
        );
      }
    if (key === "animals")
      for (const animal of [...additions, ...updates]) {
        if (animal.photo)
          sql.push(
            db
              .prepare(
                "INSERT INTO attachments(farm_id,id,actor_id,revision,animal,name,content) VALUES(?,?,?,?,?,'Foto',?) ON CONFLICT(farm_id,id) DO UPDATE SET content=excluded.content,actor_id=excluded.actor_id,revision=excluded.revision,updated_at=unixepoch()",
              )
              .bind(
                c.farmId,
                "animal:" + animal.id,
                user.id,
                c.base + 1,
                animal.id,
                animal.photo,
              ),
          );
      }
    if (key === "finance")
      for (const entry of [...additions, ...updates]) {
        if (entry.receipt)
          sql.push(
            db
              .prepare(
                "INSERT INTO attachments(farm_id,id,actor_id,revision,entry,name,content) VALUES(?,?,?,?,?,?,?) ON CONFLICT(farm_id,id) DO UPDATE SET name=excluded.name,content=excluded.content,actor_id=excluded.actor_id,revision=excluded.revision,updated_at=unixepoch()",
              )
              .bind(
                c.farmId,
                "entry:" + entry.id,
                user.id,
                c.base + 1,
                entry.id,
                (entry.receiptName as string) || "Comprovante",
                entry.receipt,
              ),
          );
      }
    if (key === "sales")
      for (const sale of [...additions, ...updates]) {
        if (sale.receipt)
          sql.push(
            db
              .prepare(
                "INSERT INTO attachments(farm_id,id,actor_id,revision,delivery,name,content) VALUES(?,?,?,?,?,?,?) ON CONFLICT(farm_id,id) DO UPDATE SET name=excluded.name,content=excluded.content,actor_id=excluded.actor_id,revision=excluded.revision,updated_at=unixepoch()",
              )
              .bind(
                c.farmId,
                "delivery:" + sale.id,
                user.id,
                c.base + 1,
                sale.id,
                (sale.receiptName as string) || "Comprovante",
                sale.receipt,
              ),
          );
      }
  }
  return sql;
}
export async function syncEntry(env: Env, user: Account, values: Row) {
  let c: Command;
  try {
    c = parseCommand(values);
  } catch (err) {
    throw new HttpError(422, (err as Error).message);
  }
  const db = env.CONTAS;
  const hash = await digest(JSON.stringify(c));
  const receipt = async () => {
    const row = await db
      .prepare(
        "SELECT q.digest,q.revision FROM sync_queue q INNER JOIN memberships m ON m.farm_id=q.farm_id AND m.user_id=q.actor_id WHERE q.farm_id=? AND q.id=? AND q.actor_id=?",
      )
      .bind(c.farmId, c.key, user.id)
      .first<{ digest: string; revision: number }>();
    if (row && row.digest !== hash)
      throw new HttpError(
        409,
        "Este identificador já foi usado em outro lançamento.",
      );
    return row
      ? json({ key: c.key, version: row.revision, repeated: true })
      : null;
  };
  const previous = await receipt();
  if (previous) return previous;
  const create = c.kind === "fazenda";
  let initial: Farm,
    role = "owner";
  const sql: D1PreparedStatement[] = [];
  if (create) {
    initial = { ...emptyFarm(), id: c.farmId };
  } else {
    const a = await requireFarm(db, user, c.farmId);
    if (!mayWrite(summary(a), c.kind, commandForm(c))) throw denied();
    if (a.version !== c.base) throw conflict();
    role = a.role;
    initial = await readRows(db, user, a, 0, c.kind);
  }
  const farm = structuredClone(initial);
  const actor = user.nome || user.email.split("@")[0];
  const data: Data = {
    version: 3,
    revision: 0,
    owner: actor,
    farms: [farm],
    active: farm.id,
  };
  try {
    applyCommand(farm, data, c, actor);
  } catch (err) {
    if (err instanceof TypeError || err instanceof RangeError)
      throw new HttpError(422, "Confira os dados do lançamento.");
    throw new HttpError(422, (err as Error).message);
  }
  if (create) {
    sql.push(
      db
        .prepare(
          "INSERT INTO organizations(id,owner_id,name) VALUES(?,?,?) ON CONFLICT(owner_id) DO NOTHING",
        )
        .bind(crypto.randomUUID(), user.id, actor),
      db
        .prepare(
          "INSERT INTO subscriptions(organization_id,plan_id,status) SELECT id,'inicial','piloto' FROM organizations WHERE owner_id=? ON CONFLICT(organization_id) DO NOTHING",
        )
        .bind(user.id),
      db
        .prepare(
          "INSERT INTO farms(id,organization_id,name,city,state,area) SELECT ?,id,?,?,?,? FROM organizations WHERE owner_id=?",
        )
        .bind(farm.id, farm.name, farm.city, farm.state, farm.area, user.id),
      db
        .prepare(
          "INSERT INTO memberships(farm_id,user_id,role) VALUES(?,?,'owner')",
        )
        .bind(farm.id, user.id),
    );
  }
  sql.push(
    db
      .prepare(
        "INSERT INTO sync_queue(farm_id,id,actor_id,role,kind,digest,revision) VALUES(?,?,?,?,?,?,?)",
      )
      .bind(farm.id, c.key, user.id, role, c.kind, hash, c.base + 1),
  );
  if (c.kind === "editar")
    sql.push(
      db
        .prepare("UPDATE farms SET name=?,city=?,state=?,area=? WHERE id=?")
        .bind(farm.name, farm.city, farm.state, farm.area, farm.id),
    );
  sql.push(...persistRows(db, user, c, initial, farm));
  try {
    await db.batch(sql);
  } catch (err) {
    const accepted = await receipt();
    if (accepted) return accepted;
    dbFailure(err);
  }
  return json({ key: c.key, version: c.base + 1, repeated: false }, 201);
}
