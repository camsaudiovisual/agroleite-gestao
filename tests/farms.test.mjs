import test from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers.mjs";
import { initialize, saveEntry } from "../src/commands.ts";
import { newData, day, offsetDay, available, totals } from "../src/domain.ts";
const date = offsetDay(day(), -4);
const farmFields = {
  "farm-name": "Estância do Leite",
  city: "Lavras",
  state: "MG",
  area: 4,
};
const cowFields = {
  tag: "11",
  name: "Lua",
  sex: "Fêmea",
  category: "Vaca em lactação",
  weight: "440",
  price: "3200",
};
function form(fields) {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields))
    for (const v of Array.isArray(value) ? value : [value]) fd.append(key, v);
  return fd;
}
async function start(t) {
  const { login, db, call } = setup(t);
  const a = await login("ana"),
    b = await login("bia");
  const data = newData();
  initialize(data);
  data.owner = a.user.nome;
  const farm = () => data.farms.find((x) => x.id === data.active);
  function create(kind, fields = {}, opts = {}) {
    return saveEntry(farm(), data, { kind, ...opts }, form(fields));
  }
  const push = async (kind, fields, opts) => {
    const c = create(kind, fields, opts);
    const response = await a.request("sincronizar", c);
    assert.equal(response.status, 201, kind + " " + (await response.text()));
    return c;
  };
  const first = await push("fazenda", farmFields);
  const get = async (user = a, since = 0) => {
    const response = await user.request(
      "fazendas/" + data.active + "?desde=" + since,
    );
    const result = await response.json();
    assert.equal(response.status, 200, JSON.stringify(result).slice(0, 220));
    return result.farm;
  };
  return { login, db, a, b, call, data, create, push, get, first, farm };
}
test("D1 preserva identificadores, rejeita outra conta, repetições e troca de conteúdo", async (t) => {
  const { a, b, push, get, data, first, db } = await start(t);
  const command = await push("animal", cowFields);
  for (const c of [first, command]) {
    const retry = await a.request("sincronizar", c);
    assert.equal(retry.status, 200);
    assert.ok((await retry.json()).repeated);
  }
  assert.equal(
    (
      await a.request("sincronizar", {
        ...command,
        fields: [...command.fields, ["breed", "Holandesa"]],
      })
    ).status,
    409,
  );
  assert.equal((await b.request("fazendas/" + data.active)).status, 403);
  assert.equal((await b.request("sincronizar", command)).status, 403);
  assert.deepEqual((await (await b.request("fazendas")).json()).farms, []);
  const farm = await get();
  assert.equal(farm.animals.length, 1);
  assert.equal(farm.animals[0].id, data.farms[0].animals[0].id);
  assert.equal(farm.events[0].animal, farm.animals[0].id);
  assert.equal(farm.events[0].weight, 440);
  assert.equal(farm.audit.length, 2);
  assert.equal(db.prepare("SELECT count(*) n FROM sync_queue").get().n, 2);
  assert.equal((await get(a, 2)).animals.length, 0);
  assert.throws(() => db.exec("DELETE FROM audit_logs"), /imutavel/);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});
test("D1 exige vaca ativa e reclassifica carência retroativa, inclusive na entrega", async (t) => {
  const { a, db, push, get, create } = await start(t);
  await push("animal", cowFields);
  const animal = (await get()).animals[0].id;
  const c = await push("leite", {
    animal,
    time: date + "T08:00",
    shift: "Manhã",
    liters: 18,
    internal: 1,
    discard: 2,
    reason: "Amostra",
  });
  assert.equal(available(await get(), (await get()).milk[0]), 15);
  await push("tratamento", {
    animal,
    kind: "Tratamento",
    medicine: "Produto teste",
    start: date + "T07:00",
    last: date + "T19:00",
    days: 24,
    meat: 48,
  });
  const updated = await get();
  assert.equal(available(updated, updated.milk[0]), 0);
  assert.equal(
    db.prepare("SELECT available FROM milk_available").get().available,
    0,
  );
  const fields = [
    ["party", "Cliente"],
    ["date", date],
    ["liters", "5"],
    ["price", "2"],
  ];
  const result = await a.request("sincronizar", {
    ...c,
    key: crypto.randomUUID(),
    kind: "venda",
    base: 4,
    fields,
  });
  assert.equal(result.status, 422);
  assert.match((await result.json()).error, /saldo/);
  const next = create("leite", {
    animal,
    time: date + "T16:00",
    shift: "Tarde",
    liters: 5,
  });
  next.fields.push(["by", "outra pessoa"]);
  assert.equal((await a.request("sincronizar", next)).status, 201);
  const second = (await get()).milk[1];
  assert.equal(second.by, a.user.nome);
  assert.equal(second.discard, 5);
  assert.equal(
    (
      await a.request("sincronizar", {
        ...next,
        key: crypto.randomUUID(),
        base: 5,
      })
    ).status,
    422,
  );
});
test("Transação D1 reverte o estoque e o recibo se o financeiro falhar. Nova tentativa contabiliza uma vez", async (t) => {
  const { a, db, push, get, create } = await start(t);
  await push("insumo", {
    name: "Milho",
    kind: "Ingrediente",
    unit: "kg",
    date,
  });
  const feed = (await get()).stock[0].id;
  const buy = create("movimento", {
    feed,
    kind: "Compra",
    qty: 60,
    price: 2,
    date,
    party: "Cooperativa",
  });
  db.exec(
    "CREATE TRIGGER falha_teste BEFORE INSERT ON financial_entries BEGIN SELECT RAISE(ABORT,'falha_injetada'); END;",
  );
  assert.equal((await a.request("sincronizar", buy)).status, 503);
  assert.equal((await get()).moves.length, 0);
  assert.equal(db.prepare("SELECT version FROM farms").get().version, 2);
  db.exec("DROP TRIGGER falha_teste");
  assert.equal((await a.request("sincronizar", buy)).status, 201);
  assert.equal((await a.request("sincronizar", buy)).status, 200);
  await push("dieta", {
    name: "Mistura",
    group: "Lactação",
    ["item-" + feed]: 5,
    date,
  });
  await push("movimento", { feed, kind: "Consumo", qty: 4, date });
  const farm = await get();
  assert.equal(farm.finance.length, 1);
  assert.equal(farm.diets[0].items[0].unitCost, 2);
  assert.equal(totals(farm, date, date).expense, 8);
  assert.equal(totals(farm, date, date).cash, -120);
  assert.equal(db.prepare("SELECT count(*) n FROM purchases").get().n, 1);
  const over = {
    ...buy,
    key: crypto.randomUUID(),
    base: 5,
    fields: [
      ["date", date],
      ["feed", feed],
      ["kind", "Consumo"],
      ["qty", "57"],
    ],
  };
  assert.equal((await a.request("sincronizar", over)).status, 422);
  assert.equal((await get()).moves.length, 2);
});
test("Duas escritas na mesma versão não se sobrepõem. Permissões e limites valem no servidor", async (t) => {
  const { a, b, db, data, get, create } = await start(t);
  db.prepare(
    "INSERT INTO memberships(farm_id,user_id,role) VALUES(?,?,'employee')",
  ).run(data.active, b.user.id);
  const c = create("animal", cowFields);
  assert.equal((await b.request("sincronizar", c)).status, 403);
  const both = await Promise.all([
    a.request("sincronizar", c),
    a.request("sincronizar", { ...c, key: crypto.randomUUID() }),
  ]);
  assert.deepEqual(both.map((res) => res.status).sort(), [201, 409]);
  assert.equal((await get(b)).animals[0].price, 0);
  assert.deepEqual((await get(b)).audit, []);
  db.exec("UPDATE subscription_plans SET animals=1");
  const extra = create("animal", { ...cowFields, tag: "22" });
  assert.equal((await a.request("sincronizar", extra)).status, 422);
  db.exec("UPDATE subscriptions SET status='vencida'");
  assert.equal((await a.request("sincronizar", extra)).status, 403);
  assert.equal((await get()).animals.length, 1);
  assert.equal(db.prepare("SELECT version FROM farms").get().version, 2);
});
test("API rejeita acesso sem sessão, envio sem origem, datas falsas e IDs fora da propriedade", async (t) => {
  const { a, call, data, create, get } = await start(t);
  const c = create("animal", cowFields);
  assert.equal((await call("fazendas")).status, 401);
  assert.equal(
    (await call("sincronizar", c, a.token, "https://example.org")).status,
    403,
  );
  assert.equal(
    (await a.request("sincronizar", { ...c, key: "__proto__" })).status,
    422,
  );
  for (const entry of [
    ["birth", "2026-02-30"],
    ["mother", crypto.randomUUID()],
    ["photo", "data:text/html,test"],
    ["animal", "outro"],
  ]) {
    assert.equal(
      (await a.request("sincronizar", { ...c, fields: [...c.fields, entry] }))
        .status,
      422,
    );
  }
  assert.equal((await get()).animals.length, 0);
});
test("Convite fica vinculado ao e-mail, só o titular promove administrador, e revogação retira a fazenda", async (t) => {
  const { login, a, b, db, data, get } = await start(t);
  const c = await login("carla");
  const farmId = data.active;
  const invitation = { farmId, email: b.user.email, role: "employee" };
  assert.equal((await a.request("equipe/convidar", invitation)).status, 201);
  const list = async (user) =>
    (await (await user.request("fazendas")).json()).invitations;
  const [{ id }] = await list(b);
  assert.deepEqual(await list(c), []);
  assert.equal((await c.request("equipe/aceitar", { id })).status, 403);
  assert.equal((await b.request("equipe/aceitar", { id })).status, 200);
  assert.equal((await b.request("equipe/aceitar", { id })).status, 403);
  assert.equal((await get(b)).id, farmId);
  assert.equal((await b.request("equipe/" + farmId)).status, 403);
  const promote = { farmId, id: b.user.id, role: "admin" };
  assert.equal((await b.request("equipe/perfil", promote)).status, 403);
  assert.equal((await a.request("equipe/perfil", promote)).status, 200);
  assert.equal(
    (
      await b.request("equipe/convidar", {
        ...invitation,
        email: c.user.email,
        role: "admin",
      })
    ).status,
    403,
  );
  assert.equal(
    (await b.request("equipe/remover", { farmId, id: a.user.id })).status,
    403,
  );
  assert.equal(
    (await b.request("equipe/convidar", { ...invitation, email: c.user.email }))
      .status,
    201,
  );
  assert.equal((await list(c)).length, 1);
  assert.equal(
    (await a.request("equipe/remover", { farmId, id: b.user.id })).status,
    200,
  );
  assert.deepEqual(await list(c), []);
  assert.equal((await b.request("fazendas/" + farmId)).status, 403);
  assert.equal(db.prepare("SELECT count(*) n FROM access_logs").get().n, 5);
});
test("D1 protege o histórico de produção, oculta notas de compras e respeita a organização real", async (t) => {
  const { a, b, db, get, push, data } = await start(t);
  await push("animal", cowFields);
  const animal = (await get()).animals[0].id;
  await push("leite", {
    animal,
    shift: "Manhã",
    time: date + "T06:00",
    liters: 20,
  });
  const fields = [
    ["date", date],
    ["tag", "11"],
    ["sex", "Macho"],
    ["category", "Reprodutor"],
    ["notes", "correção"],
  ];
  const result = await a.request("sincronizar", {
    farmId: data.active,
    key: crypto.randomUUID(),
    kind: "cadastro",
    base: 3,
    animal,
    fields,
  });
  assert.equal(result.status, 422);
  await push("insumo", { name: "Ração", kind: "Ração", unit: "kg", date });
  await push("movimento", {
    feed: (await get()).stock[0].id,
    kind: "Compra",
    price: 2,
    notes: "valor reservado",
    qty: 20,
    date,
  });
  db.prepare(
    "INSERT INTO memberships(farm_id,user_id,role) VALUES(?,?,'employee')",
  ).run(data.active, b.user.id);
  assert.ok(!JSON.stringify(await get(b)).includes("valor reservado"));
  assert.equal((await get()).moves[0].notes, "valor reservado");
});
test("Uma organização previamente provisionada não precisa ter o id do seu dono", async (t) => {
  const { login, db } = setup(t);
  const account = await login("davi"),
    org = crypto.randomUUID();
  db.prepare("INSERT INTO organizations(id,owner_id,name) VALUES(?,?,?)").run(
    org,
    account.user.id,
    "Empresa",
  );
  const fields = [...form({ ...farmFields, date }).entries()];
  const result = await account.request("sincronizar", {
    key: crypto.randomUUID(),
    farmId: crypto.randomUUID(),
    kind: "fazenda",
    fields,
    base: 0,
  });
  assert.equal(result.status, 201);
  assert.equal(
    db.prepare("SELECT organization_id FROM farms").get().organization_id,
    org,
  );
});
test("Ativos restritos por fazenda e perfil. A baixa do animal encerra a apropriação", async (t) => {
  const { db, data, b, push, get, create } = await start(t);
  await push("animal", cowFields);
  const f = await get(),
    animal = f.animals[0].id;
  db.prepare(
    "INSERT INTO memberships(farm_id,user_id,role) VALUES(?,?,'employee')",
  ).run(data.active, b.user.id);
  const fields = {
    date,
    kind: "Animal produtivo",
    name: "Matriz de teste",
    value: "3399",
    months: "60",
    residual: "900",
    rate: "8",
    animal,
  };
  await push("ativo", fields);
  assert.equal((await get()).assets[0].acquisition, 3399);
  assert.deepEqual((await get(b)).assets, []);
  assert.doesNotMatch(JSON.stringify(await get(b)), /Matriz de teste/);
  await push(
    "baixa",
    { status: "Vendido", date: day(), notes: "Venda da matriz" },
    { animal },
  );
  const current = await get();
  assert.equal(current.assets[0].retired, day());
  assert.equal(current.assets[0].reason, "Venda da matriz");
  const c = create("ativo", { ...fields, animal: "", kind: "Máquina" });
  assert.equal((await b.request("sincronizar", c)).status, 403);
  assert.equal((await get()).assets.length, 1);
  assert.throws(() => db.exec("DELETE FROM assets"), /ativo_imutavel/);
  assert.throws(
    () => db.exec("UPDATE assets SET acquisition=9999"),
    /ativo_base_imutavel/,
  );
  assert.throws(
    () => db.exec("UPDATE assets SET retired='',reason=''"),
    /ativo_encerramento_imutavel/,
  );
  assert.throws(
    () =>
      db
        .prepare("UPDATE assets SET retired=?,reason='Adiamento'")
        .run(offsetDay(day(), 1)),
    /ativo_encerramento_imutavel/,
  );
});
test("SQLite protege investimento vinculado e permite quitação posterior", async (t) => {
  const { db, push, get } = await start(t);
  await push("dinheiro", {
    date,
    ftype: "Investimento",
    category: "Equipamento",
    description: "Resfriador",
    value: "4500",
    pending: "on",
    due: day(),
  });
  const investment = (await get()).finance[0].id;
  await push("ativo", {
    date,
    kind: "Equipamento",
    name: "Resfriador",
    investment,
    months: "24",
    residual: "500",
    rate: "6",
  });
  assert.throws(
    () =>
      db
        .prepare("UPDATE financial_entries SET amount=5000 WHERE id=?")
        .run(investment),
    /investimento_vinculado/,
  );
  assert.throws(
    () =>
      db
        .prepare("UPDATE financial_entries SET type='Despesa' WHERE id=?")
        .run(investment),
    /investimento_vinculado/,
  );
  await push("quitar", { date: day(), method: "Pix" }, { item: investment });
  assert.equal((await get()).finance[0].paid, day());
});
