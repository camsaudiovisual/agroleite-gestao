import { HttpError, json, now, rate, type Env } from "./http.ts";
import { dbFailure, requireFarm } from "./farms.ts";
import { canManage, roleNames, uuid, type Role } from "../src/commands.ts";
import type { Account } from "./identity.ts";
import type { D1PreparedStatement } from "@cloudflare/workers-types";

const forbidden = () =>
  new HttpError(403, "Convite indisponível ou acesso insuficiente.");
export async function teamInfo(env: Env, user: Account, id: string) {
  const db = env.CONTAS;
  const a = await requireFarm(db, user, id);
  if (!canManage(a.role)) throw forbidden();
  const [permission, members, pending] = await db.batch([
    db
      .prepare(
        "SELECT role FROM memberships WHERE user_id=? AND farm_id=? AND role IN ('owner','admin')",
      )
      .bind(user.id, id),
    db
      .prepare(
        "SELECT u.id,u.nome AS name,u.email,m.role FROM memberships m JOIN usuarios u ON u.id=m.user_id WHERE m.farm_id=? ORDER BY m.role='owner' DESC,u.nome",
      )
      .bind(id),
    db
      .prepare(
        "SELECT id,email,role,expires FROM invitations WHERE farm_id=? AND status='pendente' AND expires>? ORDER BY created_at DESC",
      )
      .bind(id, now()),
  ]);
  if (!permission.results.length) throw forbidden();
  return json({ members: members.results, pending: pending.results });
}
export async function manageTeam(
  env: Env,
  user: Account,
  op: string,
  values: Record<string, unknown>,
) {
  const db = env.CONTAS;
  const id = typeof values.farmId === "string" ? values.farmId : "";
  const target = typeof values.id === "string" ? values.id : "";
  const role = values.role as Role;
  const validRole =
    typeof role === "string" &&
    Object.hasOwn(roleNames, role) &&
    role !== "owner";
  if (
    ![
      "convidar",
      "aceitar",
      "recusar",
      "cancelar",
      "perfil",
      "remover",
    ].includes(op)
  )
    throw new HttpError(404, "Operação inexistente.");
  await rate(env, "equipe", user.id, 60, 600);
  const sql: D1PreparedStatement[] = [];
  const log = (
    farmId: string,
    object: string,
    before: string | null,
    after: string | null,
  ) =>
    db
      .prepare(
        "INSERT INTO access_logs(id,farm_id,actor_id,operation,target,previous_role,next_role) VALUES(?,?,?,?,?,?,?)",
      )
      .bind(crypto.randomUUID(), farmId, user.id, op, object, before, after);
  if (op === "aceitar" || op === "recusar") {
    if (!uuid.test(target)) throw forbidden();
    const invitation = await db
      .prepare(
        "SELECT farm_id,role FROM invitations WHERE id=? AND email=? AND status='pendente' AND expires>?",
      )
      .bind(target, user.email, now())
      .first<{ farm_id: string; role: Role }>();
    if (!invitation) throw forbidden();
    sql.push(log(invitation.farm_id, target, null, invitation.role));
    if (op === "aceitar")
      sql.push(
        db
          .prepare(
            "INSERT INTO memberships(farm_id,user_id,role) VALUES(?,?,?)",
          )
          .bind(invitation.farm_id, user.id, invitation.role),
      );
    sql.push(
      db
        .prepare(
          "UPDATE invitations SET status=?,updated_at=unixepoch() WHERE id=? AND email=? AND status='pendente'",
        )
        .bind(op === "aceitar" ? "aceito" : "recusado", target, user.email),
    );
  } else {
    const access = await requireFarm(db, user, id);
    if (!canManage(access.role)) throw forbidden();
    if (op === "convidar") {
      const email =
        typeof values.email === "string"
          ? values.email.trim().toLowerCase()
          : "";
      if (
        !validRole ||
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        email === user.email.toLowerCase()
      )
        throw new HttpError(400, "Confira o perfil e o e-mail do colaborador.");
      if (
        await db
          .prepare(
            "SELECT 1 FROM memberships m JOIN usuarios u ON u.id=m.user_id WHERE farm_id=? AND u.email=?",
          )
          .bind(id, email)
          .first()
      )
        throw new HttpError(409, "A pessoa já tem acesso à propriedade.");
      const inviteId = crypto.randomUUID();
      sql.push(
        log(id, inviteId, null, role),
        db
          .prepare(
            "UPDATE invitations SET status='cancelado', updated_at=unixepoch() WHERE farm_id=? AND status='pendente' AND email=? AND expires<=unixepoch()",
          )
          .bind(id, email),
        db
          .prepare(
            "INSERT INTO invitations(id,farm_id,actor_id,email,role,expires) VALUES(?,?,?,?,?,?)",
          )
          .bind(inviteId, id, user.id, email, role, now() + 604800),
      );
    } else if (op === "cancelar") {
      const pending = await db
        .prepare(
          "SELECT role FROM invitations WHERE id=? AND farm_id=? AND status='pendente'",
        )
        .bind(target, id)
        .first<{ role: string }>();
      if (!pending) throw forbidden();
      sql.push(
        log(id, target, pending.role, null),
        db
          .prepare(
            "UPDATE invitations SET status='cancelado',updated_at=unixepoch() WHERE farm_id=? AND id=?",
          )
          .bind(id, target),
      );
    } else {
      if (
        !uuid.test(target) ||
        user.id === target ||
        (op === "perfil" && !validRole)
      )
        throw forbidden();
      const member = await db
        .prepare("SELECT role FROM memberships WHERE user_id=? AND farm_id=?")
        .bind(target, id)
        .first<{ role: string }>();
      if (!member || member.role === "owner") throw forbidden();
      sql.push(
        log(id, target, member.role, op === "remover" ? null : role),
        db
          .prepare(
            "UPDATE invitations SET status='cancelado',updated_at=unixepoch() WHERE farm_id=? AND actor_id=? AND status='pendente'",
          )
          .bind(id, target),
        op === "remover"
          ? db
              .prepare("DELETE FROM memberships WHERE user_id=? AND farm_id=?")
              .bind(target, id)
          : db
              .prepare(
                "UPDATE memberships SET role=?,updated_at=unixepoch() WHERE user_id=? AND farm_id=?",
              )
              .bind(role, target, id),
      );
    }
  }
  try {
    await db.batch(sql);
  } catch (err) {
    dbFailure(err);
  }
  return json({ ok: true }, op === "convidar" ? 201 : 200);
}
