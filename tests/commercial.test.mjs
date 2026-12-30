import test from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers.mjs";
import { newData, day, offsetDay } from "../src/domain.ts";
import { initialize, saveEntry } from "../src/commands.ts";
import {
  nextDue,
  dueAt,
  dueDay,
  calendar,
  dateStart,
  parseCents,
} from "../src/subscriptions.ts";

const change = {
  status: "ativa",
  plan_id: "produtor",
  cycle: "mensal",
  reason: "Alteração solicitada",
  due: nextDue("mensal"),
  revision: 0,
};
const pay = {
  reference: "Pix-019",
  paid: day(),
  due: nextDue("mensal"),
  cents: 12520,
  reason: "Conferência do pagamento",
  revision: 0,
};
async function send(user, path, body, expected = 200) {
  const response = await user.request(path, body),
    result = await response.json();
  assert.equal(
    response.status,
    expected,
    path + " " + JSON.stringify(result).slice(0, 190),
  );
  assert.match(response.headers.get("cache-control"), /no-store/);
  return result;
}
async function base(t) {
  const ctx = setup(t),
    { db, login } = ctx;
  const operator = await login("caixa"),
    owner = await login("dona"),
    other = await login("outra");
  db.prepare("INSERT INTO equipe_comercial VALUES(?,unixepoch())").run(
    operator.user.id,
  );
  const data = newData();
  initialize(data);
  data.owner = owner.user.nome;
  const make = (kind, fields) => {
    const form = new FormData();
    for (const [key, v] of Object.entries(fields)) form.set(key, v);
    return saveEntry(
      data.farms.find((f) => f.id === data.active),
      data,
      { kind },
      form,
    );
  };
  await send(
    owner,
    "sincronizar",
    make("fazenda", {
      "farm-name": "Fazenda privada",
      city: "Lavras",
      state: "MG",
    }),
    201,
  );
  await send(
    owner,
    "sincronizar",
    make("animal", {
      tag: "01",
      name: "Vaca privada",
      sex: "Fêmea",
      category: "Vaca em lactação",
      price: "21000",
    }),
    201,
  );
  const id = db.prepare("SELECT id FROM organizations").get().id;
  const manage = (action, values, status) =>
    send(operator, "comercial/" + action, { id, ...values }, status);
  return {
    ...ctx,
    operator,
    owner,
    other,
    make,
    manage,
    id,
    farmId: data.active,
  };
}
test("Comercial exige sessão, conta, perfil e origem. O assinante vê somente o próprio plano", async (t) => {
  const { operator, db, owner, other, call, id, farmId } = await base(t);
  assert.equal((await call("comercial")).status, 401);
  for (const path of [
    "comercial",
    "comercial/clientes",
    "comercial/pagamentos?cliente=" + id,
    "comercial/chamados",
  ])
    await send(owner, path, undefined, 403);
  await send(owner, "comercial/assinatura", { ...change, id }, 403);
  assert.equal(
    (
      await call(
        "comercial/assinatura",
        { ...change, id },
        operator.token,
        "https://outro.example",
      )
    ).status,
    403,
  );
  assert.equal(
    (await call("comercial", null, operator.token, undefined, other.user.id))
      .status,
    409,
  );
  const overview = await send(operator, "comercial");
  assert.equal(overview.plans.length, 4);
  assert.deepEqual(overview.totals, {
    organizations: 1,
    active: 0,
    trial: 0,
    late: 0,
    open: 0,
    farms: 1,
    accounts: 3,
  });
  const clients = await send(operator, "comercial/clientes?busca=DONA");
  assert.equal(clients.items[0].animals, 1);
  assert.equal(clients.items[0].users, 1);
  assert.doesNotMatch(
    JSON.stringify(clients),
    /Vaca privada|Fazenda privada|21000|finance|milk|price/,
  );
  assert.equal(
    (await send(operator, "comercial/clientes?busca=outra")).items.length,
    0,
  );
  await send(operator, "fazendas/" + farmId, undefined, 403);
  assert.equal(
    (await send(other, "assinatura?cliente=" + id)).subscription,
    null,
  );
  assert.equal((await send(owner, "assinatura")).subscription.status, "piloto");
  db.prepare("DELETE FROM equipe_comercial").run();
  await send(operator, "comercial", undefined, 403);
  await send(operator, "comercial/plano", {}, 403);
});
test("D1 valida revogação e revisão dentro do lote, sem escrita nem auditoria parcial", async (t) => {
  const { operator, db, env, manage } = await base(t);
  const batch = env.CONTAS.batch;
  env.CONTAS.batch = (list) => {
    if (list.length >= 2)
      db.prepare("DELETE FROM equipe_comercial WHERE usuario_id=?").run(
        operator.user.id,
      );
    return batch(list);
  };
  await manage("assinatura", change, 403);
  assert.equal(
    db.prepare("SELECT status FROM subscriptions").get().status,
    "piloto",
  );
  assert.equal(
    db.prepare("SELECT count(*) n FROM commercial_audit_logs").get().n,
    0,
  );
});
test("Planos validam limites, preços e dias. Redução não destrói cadastro e não renova teste em edição", async (t) => {
  const { operator, owner, db, make, manage } = await base(t);
  const plan = (await send(operator, "comercial")).plans[0];
  const fields = {
    ...plan,
    animals: 1,
    trial_days: 3,
    monthly_cents: 1990,
    yearly_cents: null,
    reason: "Ajuste para clientes do piloto",
  };
  for (const bad of [
    { animals: 0 },
    { monthly_cents: 12.5 },
    { users: 10001 },
    { farms: 0 },
    { trial_days: 366 },
    { reason: "" },
  ])
    await manage("plano", { ...fields, ...bad }, 400);
  await manage("plano", fields);
  await manage("plano", fields, 409);
  const attempt = make("animal", {
    tag: "02",
    sex: "Fêmea",
    category: "Vaca em lactação",
  });
  const error = await owner.request("sincronizar", attempt);
  assert.match((await error.json()).error, /limite/i);
  assert.equal(db.prepare("SELECT count(*) AS n FROM animals").get().n, 1);
  await manage("assinatura", {
    ...change,
    status: "teste",
    plan_id: "inicial",
  });
  const view = await send(owner, "assinatura");
  assert.equal(view.plan.monthly_cents, 1990);
  assert.equal(view.subscription.due_at, dueAt(offsetDay(day(), 2)));
  await manage("assinatura", {
    ...change,
    revision: 1,
    status: "teste",
    plan_id: "inicial",
    cycle: "anual",
  });
  assert.equal(
    (await send(owner, "assinatura")).subscription.due_at,
    view.subscription.due_at,
  );
  await manage(
    "assinatura",
    { ...change, revision: 2, due: "1999-01-01" },
    400,
  );
  await manage(
    "assinatura",
    { ...change, revision: 2, plan_id: "inexistente" },
    400,
  );
  assert.equal(
    db.prepare("SELECT COUNT(*) n FROM commercial_audit_logs").get().n,
    3,
  );
  assert.throws(() => db.exec("DELETE FROM commercial_audit_logs"), /imutavel/);
});
test("Vencimento protege os registros e mantém leitura, sem suspender login. Pagamento externo reativa uma vez", async (t) => {
  const { owner, operator, db, make, manage, farmId, id } = await base(t);
  await manage("assinatura", change);
  db.exec("UPDATE subscriptions SET due_at=unixepoch()-1");
  assert.equal(
    (await send(owner, "assinatura")).subscription.status,
    "vencida",
  );
  assert.equal((await send(operator, "comercial")).totals.late, 1);
  const old = await send(owner, "fazendas/" + farmId);
  assert.equal(old.farm.animals.length, 1);
  const pending = make("tarefa", { title: "Conferir cercas" });
  await send(owner, "sincronizar", pending, 403);
  for (const bad of [
    { paid: offsetDay(day(), 1) },
    { reference: " " },
    { cents: 0 },
    { cents: -2 },
    { cents: 2.71 },
    { due: "2026-02-30" },
  ])
    await manage("pagamento", { ...pay, ...bad, revision: 1 }, 400);
  await manage("pagamento", { ...pay, revision: 1 });
  await manage("pagamento", { ...pay, revision: 1 }, 409);
  await manage(
    "pagamento",
    { ...pay, reference: "  pix-019 ", revision: 2, due: nextDue("anual") },
    409,
  );
  const updated = await send(owner, "assinatura");
  assert.equal(updated.subscription.status, "ativa");
  assert.equal(updated.subscription.revision, 2);
  assert.equal(updated.payments.length, 1);
  assert.equal(updated.payments[0].cents, 12520);
  assert.equal(updated.payments[0].reference, "PIX-019");
  assert.deepEqual(
    updated.payments,
    (await send(operator, "comercial/pagamentos?cliente=" + id)).items,
  );
  assert.equal(
    db.prepare("SELECT COUNT(*) n FROM commercial_audit_logs").get().n,
    2,
  );
  assert.throws(
    () => db.exec("UPDATE subscription_payments SET cents=3"),
    /imutavel/,
  );
  await send(owner, "sincronizar", pending, 201);
  await manage("assinatura", { ...change, revision: 2, status: "cancelada" });
  assert.equal((await send(owner, "fazendas/" + farmId)).farm.tasks.length, 1);
  assert.equal((await send(owner, "assinatura")).payments.length, 1);
});
test("Suporte responde ao titular, com revisão e sem excluir conta por encerramento de chamado", async (t) => {
  const { owner, other, operator, db, manage } = await base(t);
  const response = await owner.request("chamados", {
    category: "suporte",
    message: "Conta de teste",
  });
  assert.ok(response.ok);
  const item = (await send(operator, "comercial/chamados?situacao=aberto"))
    .items[0];
  const reply = {
    id: item.id,
    revision: 0,
    status: "respondido",
    answer: "Conferimos sua solicitação.",
  };
  await manage("chamado", { ...reply, answer: "" }, 400);
  await manage("chamado", reply);
  await manage("chamado", reply, 409);
  assert.equal((await send(owner, "conta")).tickets[0].resposta, reply.answer);
  assert.equal((await send(other, "conta")).tickets.length, 0);
  await manage("chamado", { ...reply, revision: 1, status: "concluido" });
  await manage("chamado", { ...reply, revision: 2 }, 409);
  assert.ok(
    (
      await owner.request("chamados", {
        category: "exclusao",
        message: "Quero excluir",
        confirm: "EXCLUIR",
      })
    ).ok,
  );
  const ticket = (await send(operator, "comercial/chamados?situacao=aberto"))
    .items[0];
  await manage(
    "chamado",
    { ...reply, id: ticket.id, status: "concluido" },
    409,
  );
  await manage("chamado", { ...reply, id: ticket.id });
  assert.doesNotMatch(
    JSON.stringify(db.prepare("SELECT * FROM commercial_audit_logs").all()),
    /Quero excluir|Conferimos/,
  );
  assert.equal((await send(owner, "auth/session")).user.id, owner.user.id);
});
test("Centavos e datas brasileiras respeitam centavos, ano bissexto e virada de mês", () => {
  assert.equal(nextDue("mensal", "2024-01-31"), "2024-02-29");
  assert.equal(nextDue("anual", "2024-02-29"), "2025-02-28");
  assert.equal(dueDay(dueAt(day())), day());
  assert.equal(calendar(dateStart(day())), day());
  assert.equal(parseCents("10,05"), 1005);
  assert.equal(parseCents("2.3"), 230);
  assert.equal(parseCents(""), null);
  assert.throws(() => parseCents("10,051"));
});
test("Pagamento respeita vigência restante e cancelamento exige revisão da assinatura", async (t) => {
  const { manage, db } = await base(t);
  await manage("assinatura", { ...change, status: "teste" });
  await manage("pagamento", { ...pay, due: day(), revision: 1 }, 400);
  await manage("assinatura", { ...change, status: "vencida", revision: 1 });
  await manage("pagamento", { ...pay, due: day(), revision: 2 }, 400);
  await manage("assinatura", { ...change, status: "cancelada", revision: 2 });
  await manage(
    "pagamento",
    { ...pay, due: nextDue("anual"), revision: 3 },
    409,
  );
  assert.equal(
    db.prepare("SELECT count(*) n FROM subscription_payments").get().n,
    0,
  );
});
test("Justificativa curta com caracteres suplementares retorna erro de validação", async (t) => {
  const { manage } = await base(t);
  await manage("assinatura", { ...change, reason: "👍👍" }, 400);
});
test("Alteração simultânea de plano cancela o lote inteiro, inclusive o pagamento", async (t) => {
  const { env, db, manage } = await base(t);
  const batch = env.CONTAS.batch;
  env.CONTAS.batch = (list) => {
    if (list.length >= 2)
      db.exec("UPDATE subscription_plans SET revision=revision+1");
    return batch(list);
  };
  await manage("pagamento", pay, 409);
  assert.equal(
    db.prepare("SELECT count(*) n FROM commercial_audit_logs").get().n,
    0,
  );
  assert.equal(
    db.prepare("SELECT count(*) n FROM subscription_payments").get().n,
    0,
  );
});
