import type { D1PreparedStatement } from "@cloudflare/workers-types";
import { body, HttpError, json, now, rate, type Env } from "./http.ts";
import { requireAccount } from "./identity.ts";
import { day, offsetDay, validDate } from "../src/domain.ts";
import {
  dateStart,
  dueAt,
  pageSize,
  subscriptionStatuses,
  type Plan,
} from "../src/subscriptions.ts";

const planFields =
  "id,name,animals,farms,users,trial_days,monthly_cents,yearly_cents,revision";
const paymentFields = "reference,cents,paid_at";
const missing = () => new HttpError(404, "Registro não encontrado.");
const denied = () =>
  new HttpError(403, "Acesso exclusivo da equipe comercial.");
const conflict = () =>
  new HttpError(
    409,
    "Este registro já mudou. Recarregue os dados e confira antes de salvar.",
  );
const label = (value: unknown, caption: string, max: number, min = 1) => {
  if (
    typeof value !== "string" ||
    Array.from(value.trim()).length < min ||
    Array.from(value.trim()).length > max ||
    value.includes("\0")
  )
    throw new HttpError(
      400,
      caption + " deve ter de " + min + " a " + max + " caracteres.",
    );
  return value.trim();
};
const integer = (value: unknown, min: number, max: number) => {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  )
    throw new HttpError(
      400,
      "Informe um número inteiro entre " + min + " e " + max + ".",
    );
  return value;
};
const cents = (value: unknown) =>
  value === null ? null : integer(value, 0, 9999999999);
const requireDay = (v: unknown) => {
  if (typeof v !== "string" || !validDate(v))
    throw new HttpError(400, "Informe uma data válida.");
  return v;
};
const offset = (params: URLSearchParams) =>
  integer(Number(params.get("pagina") || 1), 1, 1000000) * pageSize - pageSize;
function page<T>(rows: T[]) {
  return { items: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}

export async function ownerSubscription(
  env: Env,
  request: Request,
  params: URLSearchParams,
) {
  const user = await requireAccount(env, request);
  if (request.method !== "GET") throw missing();
  const db = env.CONTAS;
  const owner = "SELECT id FROM organizations WHERE owner_id=?";
  const [subscriptions, plans, payments] = await db.batch([
    db
      .prepare(
        "SELECT * FROM subscription_summary WHERE organization_id=(" +
          owner +
          ")",
      )
      .bind(user.id),
    db
      .prepare(
        "SELECT " +
          planFields +
          " FROM subscription_plans WHERE id=(SELECT plan_id FROM subscriptions WHERE organization_id=(" +
          owner +
          "))",
      )
      .bind(user.id),
    db
      .prepare(
        "SELECT " +
          paymentFields +
          " FROM subscription_payments WHERE organization_id=(" +
          owner +
          ") ORDER BY paid_at DESC, created_at DESC,id DESC LIMIT ? OFFSET ?",
      )
      .bind(user.id, pageSize + 1, offset(params)),
  ]);
  const history = page(payments.results);
  return json({
    subscription: subscriptions.results[0] ?? null,
    plan: plans.results[0] ?? null,
    payments: history.items,
    hasMore: history.hasMore,
  });
}

async function commercialRead(
  env: Env,
  userId: string,
  action: string,
  params: URLSearchParams,
) {
  const db = env.CONTAS;
  async function read(...queries: D1PreparedStatement[]) {
    const [check, ...data] = await db.batch([
      db
        .prepare(
          "SELECT 1 FROM equipe_comercial c JOIN usuarios u ON u.id=c.usuario_id WHERE c.usuario_id=? AND u.suspenso_em IS NULL",
        )
        .bind(userId),
      ...queries,
    ]);
    if (!check.results.length) throw denied();
    return data.map((d) => d.results);
  }
  if (action === "comercial") {
    const [plans, totals] = await read(
      db.prepare(
        "SELECT " +
          planFields +
          " FROM subscription_plans ORDER BY created_at,rowid",
      ),
      db.prepare(`SELECT COUNT(*) AS organizations,COUNT(*) FILTER(WHERE status='ativa') AS active,
       COUNT(*) FILTER(WHERE status='teste') AS trial,COUNT(*) FILTER(WHERE status='vencida') AS late,
       (SELECT COUNT(*) FROM chamados WHERE situacao='aberto') AS open,
       (SELECT COUNT(*) FROM farms) AS farms,(SELECT COUNT(*) FROM usuarios WHERE suspenso_em IS NULL) AS accounts
       FROM subscription_summary`),
    );
    return json({ plans, totals: totals[0] });
  }
  const start = offset(params);
  if (action === "comercial/clientes") {
    const q = (params.get("busca") || "").trim(),
      status = params.get("situacao") || "";
    if (
      q.length > 120 ||
      (status && !Object.hasOwn(subscriptionStatuses, status))
    )
      throw new HttpError(400, "Filtro inválido.");
    const [items] = await read(
      db
        .prepare(
          `SELECT s.*, u.nome AS name,u.email FROM subscription_summary s
       JOIN organizations o ON o.id=s.organization_id JOIN usuarios u ON u.id=o.owner_id
       WHERE (?='' OR instr(lower(u.email),lower(?))>0 OR instr(lower(u.nome),lower(?))>0)
        AND (?='' OR s.status=?) ORDER BY s.updated_at DESC,s.organization_id LIMIT ? OFFSET ?`,
        )
        .bind(q, q, q, status, status, pageSize + 1, start),
    );
    return json(page(items));
  }
  if (action === "comercial/pagamentos") {
    const org = label(params.get("cliente"), "Cliente", 64);
    const [items] = await read(
      db
        .prepare(
          "SELECT " +
            paymentFields +
            " FROM subscription_payments WHERE organization_id=? ORDER BY paid_at DESC,created_at DESC,id DESC LIMIT ? OFFSET ?",
        )
        .bind(org, pageSize + 1, start),
    );
    return json(page(items));
  }
  if (action === "comercial/chamados") {
    const status = params.get("situacao") || "";
    if (status && !["aberto", "respondido", "concluido"].includes(status))
      throw new HttpError(400, "Filtro inválido.");
    const [items] = await read(
      db
        .prepare(
          `SELECT c.id,c.assunto,c.descricao,c.resposta,c.situacao,c.revision,c.criado_em,c.atualizado_em,u.nome,u.email
     FROM chamados c JOIN usuarios u ON u.id=c.usuario_id WHERE (?='' OR c.situacao=?)
     ORDER BY c.atualizado_em DESC,c.id LIMIT ? OFFSET ?`,
        )
        .bind(status, status, pageSize + 1, start),
    );
    return json(page(items));
  }
  throw missing();
}

async function commercialWrite(
  env: Env,
  userId: string,
  action: string,
  values: Record<string, unknown>,
) {
  const db = env.CONTAS;
  const id = label(values.id, "Identificador", 64),
    revision = integer(values.revision, 0, Number.MAX_SAFE_INTEGER);
  const operation = action.slice("comercial/".length);
  const reason =
    operation === "chamado"
      ? "Atendimento ao titular"
      : label(values.reason, "Justificativa", 300, 3);
  const rows: D1PreparedStatement[] = [];
  const log = (before: object, after: object) =>
    rows.push(
      db
        .prepare(
          "INSERT INTO commercial_audit_logs(id,actor_id,operation,target_id,revision,before_json,after_json,reason) VALUES(?,?,?,?,?,?,?,?)",
        )
        .bind(
          crypto.randomUUID(),
          userId,
          operation,
          id,
          revision,
          JSON.stringify(before),
          JSON.stringify(after),
          reason,
        ),
    );
  if (operation === "plano") {
    const before = await db
      .prepare("SELECT " + planFields + " FROM subscription_plans WHERE id=?")
      .bind(id)
      .first<Plan>();
    if (!before) throw missing();
    if (before.revision !== revision) throw conflict();
    const next = {
      animals: integer(values.animals, 1, 100000),
      farms: integer(values.farms, 1, 1000),
      users: integer(values.users, 1, 10000),
      trial_days: integer(values.trial_days, 0, 365),
      monthly_cents: cents(values.monthly_cents),
      yearly_cents: cents(values.yearly_cents),
    };
    log(before, next);
    rows.push(
      db
        .prepare(
          "UPDATE subscription_plans SET animals=?,farms=?,users=?,trial_days=?,monthly_cents=?,yearly_cents=?,revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=?",
        )
        .bind(
          next.animals,
          next.farms,
          next.users,
          next.trial_days,
          next.monthly_cents,
          next.yearly_cents,
          id,
          revision,
        ),
    );
  } else if (operation === "chamado") {
    const ticket = await db
      .prepare("SELECT assunto,situacao FROM chamados WHERE id=?")
      .bind(id)
      .first<{ assunto: string; situacao: string }>();
    if (!ticket) throw missing();
    const answer = label(values.answer, "Resposta", 2000);
    const state = values.status;
    if (state !== "respondido" && state !== "concluido")
      throw new HttpError(400, "Confira a situação do chamado.");
    if (ticket.assunto === "exclusao" && state === "concluido")
      throw new HttpError(
        409,
        "Pedidos de exclusão exigem tratamento de privacidade separado. Envie uma resposta ao titular.",
      );
    log({ status: ticket.situacao }, { status: state });
    rows.push(
      db
        .prepare(
          "UPDATE chamados SET resposta=?, situacao=?, atualizado_em=unixepoch(),revision=revision+1 WHERE id=? AND revision=?",
        )
        .bind(answer, state, id, revision),
    );
  } else if (operation === "assinatura" || operation === "pagamento") {
    const before = await db
      .prepare(
        "SELECT plan_id,status,cycle,due_at,revision FROM subscriptions WHERE organization_id=?",
      )
      .bind(id)
      .first<{
        plan_id: string;
        status: string;
        cycle: string;
        due_at: number | null;
        revision: number;
      }>();
    if (!before) throw missing();
    if (before.revision !== revision) throw conflict();
    const payment = operation === "pagamento";
    if (payment && before.status === "cancelada")
      throw new HttpError(
        409,
        "Revise o plano e a situação da assinatura cancelada antes de registrar um pagamento.",
      );
    const planId = payment
      ? before.plan_id
      : label(values.plan_id, "Plano", 32);
    const plan = await db
      .prepare("SELECT trial_days,revision FROM subscription_plans WHERE id=?")
      .bind(planId)
      .first<{ trial_days: number; revision: number }>();
    if (!plan) throw new HttpError(400, "Selecione um plano válido.");
    const status = payment ? "ativa" : values.status,
      cycle = payment ? before.cycle : values.cycle;
    if (
      typeof status !== "string" ||
      !Object.hasOwn(subscriptionStatuses, status) ||
      !["mensal", "anual"].includes(String(cycle)) ||
      typeof cycle !== "string"
    )
      throw new HttpError(400, "Confira a situação e o ciclo da assinatura.");
    let due: number | null = null;
    if (status === "teste") {
      if (plan.trial_days === 0)
        throw new HttpError(400, "Este plano não permite período de teste.");
      due =
        before.status === "teste" && before.plan_id === planId
          ? before.due_at
          : dueAt(offsetDay(day(), plan.trial_days - 1));
      if (!due || due <= now())
        throw new HttpError(
          400,
          "O teste já terminou. Selecione outra situação.",
        );
    } else if (status === "ativa") {
      due = dueAt(requireDay(values.due));
      if (due <= now())
        throw new HttpError(400, "Informe vencimento a partir de hoje.");
      if (payment && before.due_at && due <= before.due_at)
        throw new HttpError(400, "O pagamento deve estender a vigência atual.");
    } else if (status === "vencida" || status === "cancelada") {
      due = before.due_at;
    }
    const next = {
      plan_id: planId,
      status,
      cycle,
      due_at: due,
      planRevision: plan.revision,
    };
    if (payment) {
      const reference = label(
        values.reference,
        "Referência do pagamento",
        80,
        3,
      )
        .normalize("NFC")
        .toUpperCase();
      if (!/^[A-Z0-9._:/-]{3,80}$/.test(reference))
        throw new HttpError(
          400,
          "Use letras sem acento, números, ponto, dois-pontos, barra, hífen ou sublinhado na referência.",
        );
      const amount = integer(values.cents, 1, 9999999999),
        paidAt = dateStart(requireDay(values.paid));
      if (paidAt > now())
        throw new HttpError(400, "A data do pagamento não pode ser futura.");
      const paymentId = crypto.randomUUID();
      log(before, { ...next, paymentId, cents: amount, paidAt });
      rows.push(
        db
          .prepare(
            "INSERT INTO subscription_payments(id,organization_id,cents,reference,paid_at,actor_id) VALUES(?,?,?,?,?,?)",
          )
          .bind(paymentId, id, amount, reference, paidAt, userId),
      );
    } else log(before, next);
    rows.push(
      db
        .prepare(
          "UPDATE subscriptions SET plan_id=?,status=?,cycle=?,due_at=?,updated_at=unixepoch(),revision=revision+1 WHERE organization_id=? AND revision=?",
        )
        .bind(planId, status, cycle, due, id, revision),
    );
  } else throw missing();
  try {
    await db.batch(rows);
  } catch (e) {
    const message = String(e);
    if (message.includes("comercial_revogado")) throw denied();
    if (message.includes("comercial_conflito")) throw conflict();
    if (message.includes("subscription_payments.reference"))
      throw new HttpError(
        409,
        "Pagamento já registrado. Confira a referência.",
      );
    throw e;
  }
  return json({ ok: true, revision: revision + 1 });
}
export async function commercial(
  request: Request,
  env: Env,
  action: string,
  params: URLSearchParams,
) {
  const account = await requireAccount(env, request);
  if (account.comercial !== 1) throw denied();
  if (request.method === "GET") {
    await rate(env, "comercial_leitura", account.id, 240, 60);
    return commercialRead(env, account.id, action, params);
  }
  const data = await body(request, 12288);
  await rate(env, "comercial_gravacao", account.id, 60, 60);
  return commercialWrite(env, account.id, action, data);
}
