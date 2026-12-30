import test from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers.mjs";
import { newData, day, offsetDay } from "../src/domain.ts";
import { initialize, saveEntry } from "../src/commands.ts";
import { synchronize, resolveConflict } from "../src/sync.ts";
import { ApiError } from "../src/api.ts";

function add(data, kind, fields, opts = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return saveEntry(
    data.farms.find((f) => f.id === data.active),
    data,
    { kind, ...opts },
    form,
  );
}
function client(account) {
  return async (path, body) => {
    const response = await account.request(path, body);
    const data = await response.json();
    if (!response.ok) throw new ApiError(data.error, response.status);
    return data;
  };
}
const seed = () => {
  const data = newData();
  initialize(data);
  data.owner = "ana";
  add(data, "fazenda", {
    "farm-name": "Barra Nova",
    city: "Passos",
    state: "MG",
  });
  add(data, "animal", {
    tag: "99",
    name: "Flor",
    category: "Vaca em lactação",
    sex: "Fêmea",
    price: 3500,
  });
  return data;
};
test("Queda depois de confirmar no servidor mantém fila local e evita duplicação em nova tentativa", async (t) => {
  const { db, login } = setup(t),
    send = client(await login("ana"));
  const data = seed();
  add(data, "leite", {
    time: offsetDay(day(), -1) + "T10:00",
    animal: data.farms[0].animals[0].id,
    liters: 12,
    shift: "Manhã",
  });
  await assert.rejects(
    () =>
      synchronize(data, async (path, payload) => {
        const response = await send(path, payload);
        if (payload?.kind === "leite") throw Error("queda da conexão");
        return response;
      }),
    /queda/,
  );
  assert.equal(data.cloud.pending.length, 3);
  const recovered = await synchronize(data, send);
  assert.equal(recovered.cloud.pending.length, 0);
  assert.equal(recovered.farms[0].milk.length, 1);
  assert.equal(db.prepare("SELECT count(*) n FROM milk_records").get().n, 1);
  assert.equal(
    (await synchronize(newData(), send)).farms[0].milk[0].liters,
    12,
  );
});
test("Duas sessões sem rede exigem revisão, reaplicam os dois lançamentos e conservam IDs", async (t) => {
  const { login } = setup(t),
    send = client(await login("ana"));
  const local = await synchronize(seed(), send);
  const other = structuredClone(local);
  add(other, "tarefa", { title: "Pesar vacas" });
  await synchronize(other, send);
  const c = add(local, "tarefa", { title: "Conferir ração" });
  const conflict = await synchronize(local, send);
  assert.match(conflict.cloud.conflicts[local.active], /outro aparelho/);
  const remote = await send("fazendas/" + local.active);
  const reviewed = resolveConflict(
    conflict,
    local.active,
    remote,
    true,
    local.owner,
  );
  const saved = await synchronize(reviewed, send);
  assert.equal(saved.cloud.pending.length, 0);
  assert.deepEqual(
    saved.farms[0].tasks.map((t) => t.title),
    ["Pesar vacas", "Conferir ração"],
  );
  assert.equal(saved.farms[0].tasks[1].id, c.key + ".1");
  const updated = await synchronize(other, send);
  assert.equal(updated.farms[0].tasks.length, 2);
  add(saved, "concluir", { done: "1" }, { item: saved.farms[0].tasks[1].id });
  await synchronize(saved, send);
  const delta = await synchronize(updated, send);
  assert.equal(delta.farms[0].tasks.length, 2);
  assert.equal(delta.farms[0].tasks[1].done, true);
});
test("Choque de brinco bloqueia reaplicação, permite arquivar e não substitui o cadastro em nuvem", async (t) => {
  const { login } = setup(t),
    send = client(await login("ana"));
  const phone = await synchronize(seed(), send);
  const remote = structuredClone(phone),
    cow = { tag: "10", sex: "Fêmea", category: "Novilha" };
  add(remote, "animal", { ...cow, name: "Rosa" });
  add(phone, "animal", { ...cow, name: "Violeta" });
  await synchronize(remote, send);
  const conflict = await synchronize(phone, send);
  const snapshot = await send("fazendas/" + phone.active);
  assert.throws(
    () => resolveConflict(conflict, phone.active, snapshot, true, phone.owner),
    /Brinco/,
  );
  const restored = resolveConflict(
    conflict,
    phone.active,
    snapshot,
    false,
    phone.owner,
  );
  assert.equal(restored.cloud.detached.length, 1);
  assert.equal(restored.cloud.pending.length, 0);
  assert.equal(restored.farms[0].animals[1].name, "Rosa");
});
test("Revogação e redução do perfil removem valores e a cópia anterior na próxima conexão", async (t) => {
  const { db, login } = setup(t);
  const a = await login("ana"),
    b = await login("bia");
  const data = seed();
  add(data, "dinheiro", {
    ftype: "Despesa",
    value: 57,
    category: "Energia",
    description: "dado privado",
  });
  const farm = await synchronize(data, client(a));
  db.prepare(
    "INSERT INTO memberships(farm_id,user_id,role) VALUES(?,?,'manager')",
  ).run(farm.active, b.user.id);
  const manager = await synchronize(newData(), client(b));
  assert.equal(manager.farms[0].finance[0].amount, 57);
  await a.request("equipe/perfil", {
    id: b.user.id,
    farmId: farm.active,
    role: "employee",
  });
  const limited = await synchronize(manager, client(b));
  assert.equal(limited.farms[0].animals[0].price, 0);
  assert.equal(limited.farms[0].finance.length, 0);
  assert.ok(!JSON.stringify(limited).includes("dado privado"));
  await a.request("equipe/remover", { id: b.user.id, farmId: farm.active });
  const revoked = await synchronize(limited, client(b));
  assert.equal(revoked.farms[0].name, "");
  assert.ok(!JSON.stringify(revoked).includes("Barra Nova"));
});
test("O vencimento pausa a fila offline e a reativação retoma sem nova digitação", async (t) => {
  const { db, login } = setup(t),
    send = client(await login("ana"));
  const data = await synchronize(seed(), send);
  add(data, "tarefa", { title: "Conferir resfriador" });
  db.exec("UPDATE subscriptions SET status='vencida'");
  const paused = await synchronize(data, send);
  assert.equal(paused.cloud.pending.length, 1);
  assert.equal(paused.cloud.access[data.active].readonly, true);
  assert.deepEqual(paused.cloud.conflicts, {});
  db.exec("UPDATE subscriptions SET status='piloto'");
  const next = await synchronize(paused, send);
  assert.equal(next.cloud.pending.length, 0);
  assert.equal(next.farms[0].tasks.length, 1);
  assert.equal(next.cloud.access[data.active].readonly, false);
});
test("Um vencimento entre leitura e envio não bloqueia a fila após renovar", async (t) => {
  const { db, login } = setup(t),
    send = client(await login("ana"));
  const data = await synchronize(seed(), send);
  add(data, "tarefa", { title: "Abrir piquete" });
  const paused = await synchronize(data, (path, payload) => {
    if (path === "sincronizar")
      db.exec("UPDATE subscriptions SET status='vencida'");
    return send(path, payload);
  });
  assert.deepEqual(paused.cloud.conflicts, {});
  assert.equal(paused.cloud.access[paused.active].readonly, true);
  db.exec("UPDATE subscriptions SET status='piloto'");
  const next = await synchronize(paused, send);
  assert.equal(next.cloud.pending.length, 0);
  assert.equal(next.farms[0].tasks.length, 1);
});
test("Uma nova fazenda offline aguarda a reativação do titular sem misturar organizações", async (t) => {
  const { db, login } = setup(t),
    send = client(await login("ana"));
  const data = await synchronize(seed(), send);
  add(data, "fazenda", { "farm-name": "Recanto", city: "Passos", state: "MG" });
  add(data, "tarefa", { title: "Revisar equipamentos" });
  db.exec("UPDATE subscriptions SET status='vencida'");
  const paused = await synchronize(data, send);
  assert.equal(paused.cloud.pending.length, 2);
  assert.equal(paused.cloud.access[paused.active].readonly, true);
  assert.deepEqual(paused.cloud.conflicts, {});
  db.exec("UPDATE subscriptions SET status='piloto'");
  const next = await synchronize(paused, send);
  assert.equal(next.cloud.pending.length, 0);
  assert.equal(next.farms.length, 2);
  assert.equal(next.farms.find((f) => f.id === data.active).tasks.length, 1);
});
