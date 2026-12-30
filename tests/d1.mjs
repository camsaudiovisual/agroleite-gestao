// npm exec --yes --package=wrangler@4.177.0 -- node tests/d1.mjs
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { delimiter, resolve } from "node:path";
import assert from "node:assert/strict";
import { startSession } from "../server/identity.ts";
import { api } from "../server/api.ts";
import { baseUrl } from "../server/http.ts";
import { initialize, saveEntry } from "../src/commands.ts";
import { synchronize } from "../src/sync.ts";
import { newData, day, offsetDay } from "../src/domain.ts";

const path = process.env.PATH.split(delimiter)
  .map((dir) => resolve(dir, "../wrangler/package.json"))
  .find(
    (f) =>
      existsSync(f) &&
      JSON.parse(readFileSync(f, "utf8")).version === "4.177.0",
  );
assert.ok(path, "Execute pelo npm com o pacote wrangler@4.177.0");
const fromWrangler = createRequire(path);
const { unstable_splitSqlQuery } = fromWrangler("wrangler");
const { Miniflare } = fromWrangler("miniflare");
const mf = new Miniflare({
  host: "127.0.0.1",
  port: 0,
  enableDevRegistry: false,
  telemetry: { enabled: false },
  workers: [
    {
      config: {
        name: "agroleite-local",
        compatibilityDate: "2026-12-17",
        manifest: {
          mainModule: "test.mjs",
          modulesRoot: process.cwd(),
          modules: {
            "test.mjs": {
              type: "esm",
              contents:
                "export default {fetch(){return new Response(null,{status:404})}}",
            },
          },
        },
        env: { CONTAS: { type: "d1", id: "CONTAS" } },
        exports: {},
      },
      dev: { rootPath: process.cwd() },
    },
  ],
});
try {
  const db = await mf.getD1Database("CONTAS");
  for (const file of readdirSync("database/identity")
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    const statements = unstable_splitSqlQuery(
      readFileSync("database/identity/" + file, "utf8"),
    );
    await db.batch(
      statements.filter((s) => s.trim()).map((s) => db.prepare(s)),
    );
  }
  const env = { CONTAS: db };
  const cookie = (
    await startSession(
      env,
      {
        issuer: "google",
        subject: "teste-d1",
        name: "Ana",
        email: "ana@example.org",
      },
      new Request(baseUrl),
    )
  ).split(";")[0];
  const { id } = await db.prepare("SELECT id FROM usuarios").first();
  const send = async (path, data) => {
    const request = new Request(baseUrl + "/api/" + path, {
      method: data ? "POST" : "GET",
      headers: {
        cookie,
        origin: baseUrl,
        "X-AgroLeite-Conta": id,
        "Content-Type": "application/json",
      },
      body: data ? JSON.stringify(data) : undefined,
    });
    const res = await api(request, env, () => {});
    const answer = await res.json();
    assert.ok(
      res.ok,
      path + " " + data?.kind + " " + res.status + " " + answer.error,
    );
    return answer;
  };
  const data = newData();
  initialize(data);
  data.owner = "Ana";
  const farm = data.farms[0];
  function record(kind, values, opts = {}) {
    const form = new FormData();
    for (const [k, v] of Object.entries(values)) form.append(k, v);
    return saveEntry(farm, data, { kind, ...opts }, form);
  }
  record("fazenda", { "farm-name": "D1 local", city: "Salinas", state: "MG" });
  record("animal", {
    tag: "A1",
    sex: "Fêmea",
    category: "Vaca em lactação",
    weight: 480,
  });
  const animal = farm.animals[0].id,
    date = offsetDay(day(), -1);
  record("leite", {
    animal,
    time: date + "T07:00",
    liters: 20,
    shift: "Manhã",
  });
  record("insumo", { name: "Silagem", kind: "Volumoso", unit: "kg", date });
  const feed = farm.stock[0].id;
  record("movimento", { kind: "Compra", feed, qty: 90, price: 2, date });
  record("movimento", { kind: "Consumo", feed, qty: 10, animal, date });
  record("dieta", {
    name: "Mistura",
    group: "Lactação",
    ["item-" + feed]: "10",
    date,
  });
  record("tarefa", { title: "Ordenhar", date });
  record("concluir", { done: 1 }, { item: farm.tasks[0].id });
  record("venda", { liters: 14, price: 2.5, party: "Cooperativa", date });
  record("ativo", {
    kind: "Máquina",
    name: "Trator",
    value: 6000,
    residual: 1500,
    months: 96,
    rate: 4,
    date,
  });
  const done = await synchronize(data, send);
  assert.equal(done.farms[0].assets[0].acquisition, 6000);
  assert.equal(done.cloud.pending.length, 0);
  assert.equal(done.farms[0].milk.length, 1);
  assert.equal(done.farms[0].tasks[0].done, true);
  assert.equal(done.farms[0].diets[0].items[0].unitCost, 2);
  const second = await synchronize(data, send);
  assert.equal(second.farms[0].finance.length, 2);
  assert.equal(
    (await db.prepare("SELECT count(*) AS n FROM audit_logs").first()).n,
    11,
  );
  const own = (await send("assinatura")).subscription;
  assert.equal(own.animals, 1);
  await db
    .prepare(
      "INSERT INTO equipe_comercial(usuario_id,criado_em) VALUES(?,unixepoch())",
    )
    .bind(id)
    .run();
  const dashboard = await send("comercial");
  assert.equal(dashboard.totals.organizations, 1);
  await send("comercial/pagamento", {
    id: own.organization_id,
    revision: 0,
    reference: "D1-001",
    paid: day(),
    due: offsetDay(day(), 30),
    cents: 2150,
    reason: "Conferência no D1 local",
  });
  const account = await send("assinatura");
  assert.equal(account.subscription.revision, 1);
  assert.equal(account.payments[0].cents, 2150);
  assert.equal(
    (await db.prepare("PRAGMA foreign_key_check").all()).results.length,
    0,
  );
  console.log(
    "OK D1 local no workerd, 11 operações repetidas, 11 recibos, 1 bem, 1 ordenha, 1 compra, 1 venda e 1 pagamento de assinatura",
  );
} finally {
  await mf.dispose();
}
