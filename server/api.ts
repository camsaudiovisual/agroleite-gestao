import {
  baseUrl,
  HttpError,
  json,
  body,
  cleanup,
  rate,
  now,
  type Env,
} from "./http.ts";
import {
  googleCallback,
  googleStart,
  readAccount,
  logout,
  emailAction,
  requireAccount,
  privacyVersion,
} from "./identity.ts";
export async function api(
  request: Request,
  env: Env,
  wait: (work: Promise<unknown>) => void,
) {
  try {
    const url = new URL(request.url);
    if (url.origin !== baseUrl)
      throw new HttpError(
        403,
        "Acesso reservado ao endereço oficial do AgroLeite.",
      );
    if (!env.CONTAS)
      throw new HttpError(503, "Serviço de contas indisponível.");
    const action = url.pathname.slice("/api/".length);
    if (request.method === "GET" && action === "auth/session") {
      const user = await readAccount(env, request);
      return json({
        user,
        google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
        email: !!env.FIREBASE_API_KEY,
        privacyVersion,
      });
    }
    if (request.method === "GET" && action === "auth/google/callback")
      return await googleCallback(env, request);
    if (request.method === "GET" && action === "conta") {
      const account = await requireAccount(env, request);
      const db = env.CONTAS;
      const [events, tickets] = await db.batch([
        db
          .prepare(
            "SELECT criado_em,tipo,versao FROM eventos_conta WHERE usuario_id=? ORDER BY criado_em DESC",
          )
          .bind(account.id),
        db
          .prepare(
            "SELECT id,assunto,descricao,situacao,resposta,criado_em,atualizado_em FROM chamados WHERE usuario_id=? ORDER BY criado_em DESC",
          )
          .bind(account.id),
      ]);
      return json({
        account,
        events: events.results,
        tickets: tickets.results,
      });
    }
    const values = await body(request);
    const ip = request.headers.get("cf-connecting-ip") || "local";
    if (action === "auth/logout")
      return await logout(env, request, values.all === true);
    if (action === "auth/google" || action.startsWith("auth/email/")) {
      await rate(env, "entrada", ip, 40, 600);
      wait(cleanup(env));
      if (action === "auth/google") return await googleStart(env);
      return await emailAction(env, request, action.slice(11), values);
    }
    if (action === "chamados") {
      const user = await requireAccount(env, request),
        at = now();
      await rate(env, "suporte", user.id, 12, 3600);
      const category = String(values.category),
        id = crypto.randomUUID();
      const message =
        typeof values.message === "string" ? values.message.trim() : "";
      if (
        ![
          "cadastro",
          "privacidade",
          "exclusao",
          "assinatura",
          "suporte",
        ].includes(category) ||
        !message ||
        message.length > 1400
      )
        throw new HttpError(
          400,
          "Informe o assunto e descreva o pedido em até 1.400 caracteres.",
        );
      if (category === "exclusao" && values.confirm !== "EXCLUIR")
        throw new HttpError(400, "Confirme o pedido digitando EXCLUIR.");
      const db = env.CONTAS;
      if (
        category === "exclusao" &&
        (await db
          .prepare(
            "SELECT id FROM chamados WHERE usuario_id=? AND assunto='exclusao' AND situacao<>'concluido'",
          )
          .bind(user.id)
          .first())
      )
        throw new HttpError(409, "Já existe um pedido de exclusão aberto.");
      await db.batch([
        db
          .prepare(
            "INSERT INTO chamados(id,usuario_id,assunto,descricao,criado_em,atualizado_em) VALUES(?,?,?,?,?,?)",
          )
          .bind(id, user.id, category, message, at, at),
        db
          .prepare(
            "INSERT INTO eventos_conta(id,usuario_id,criado_em,tipo) VALUES(?,?,?,?)",
          )
          .bind(
            crypto.randomUUID(),
            user.id,
            at,
            category === "exclusao" ? "pedido_exclusao" : "pedido_suporte",
          ),
      ]);
      return json({ id }, 201);
    }
    throw new HttpError(404, "Recurso não encontrado.");
  } catch (err) {
    if (err instanceof HttpError)
      return json({ error: err.message }, err.status);
    return json(
      {
        error: "O serviço está temporariamente indisponível. Tente novamente.",
      },
      503,
    );
  }
}
