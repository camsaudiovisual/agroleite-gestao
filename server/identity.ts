import { createRemoteJWKSet, jwtVerify } from "jose";
import {
  now,
  baseUrl,
  HttpError,
  cookie,
  getCookie,
  random,
  digest,
  rate,
  redirect,
  json,
  type Env,
} from "./http.ts";

const loginCookie = "__Host-agroleite";
const googleCookie = "__Host-agroleite-google";
const clearGoogle = cookie(googleCookie, "", 0);
const callback = baseUrl + "/api/auth/google/callback";
const jwks = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
const signedOut = cookie(loginCookie, "", 0);
export const privacyVersion = "2026-12-30";
type Profile = {
  issuer: "google" | "firebase";
  subject: string;
  email: string;
  name: string;
};
export type Account = {
  id: string;
  nome: string;
  email: string;
  provedor: string;
  expira_em: number;
  comercial: number;
};
function emailOf(value: unknown) {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new HttpError(400, "Informe um e-mail válido.");
  return email;
}
export async function readAccount(env: Env, request: Request) {
  const token = getCookie(request, loginCookie);
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  return env.CONTAS.prepare(
    "SELECT u.id,u.nome,u.email,u.provedor,s.expira_em,EXISTS(SELECT 1 FROM equipe_comercial c WHERE c.usuario_id=u.id) comercial FROM sessoes s JOIN usuarios u ON u.id=s.usuario_id WHERE s.resumo=? AND s.expira_em>? AND u.suspenso_em IS NULL",
  )
    .bind(await digest(token), now())
    .first<Account>();
}
export async function requireAccount(env: Env, request: Request) {
  const u = await readAccount(env, request);
  if (!u) throw new HttpError(401, "Entre novamente para continuar.");
  if (request.headers.get("X-AgroLeite-Conta") !== u.id)
    throw new HttpError(409, "A conta mudou em outra aba. Reabra o painel.");
  return u;
}
export async function startSession(
  env: Env,
  profile: Profile,
  request: Request,
) {
  const db = env.CONTAS,
    at = now(),
    token = random(),
    duration = profile.issuer === "google" ? 604800 : 3600;
  const email = emailOf(profile.email);
  if (!profile.subject || profile.subject.length > 255)
    throw new HttpError(401, "Identidade não confirmada.");
  const row = await db
    .prepare(
      `INSERT INTO usuarios (id,provedor,sujeito,email,nome,criado_em,ultimo_acesso)
 VALUES(?,?,?,?,?,?,?) ON CONFLICT(provedor,sujeito) DO UPDATE SET ultimo_acesso=excluded.ultimo_acesso
 WHERE usuarios.suspenso_em IS NULL AND usuarios.email=excluded.email ON CONFLICT(email) DO NOTHING RETURNING id`,
    )
    .bind(
      crypto.randomUUID(),
      profile.issuer,
      profile.subject,
      email,
      (profile.name || "").trim().slice(0, 160),
      at,
      at,
    )
    .first<{ id: string }>();
  if (!row)
    throw new HttpError(
      409,
      "Acesso indisponível. Use o mesmo método de entrada do primeiro cadastro.",
    );
  const previous = await digest(getCookie(request, loginCookie));
  await db.batch([
    db.prepare("DELETE FROM sessoes WHERE resumo=?").bind(previous),
    db
      .prepare(
        "INSERT INTO sessoes(resumo,usuario_id,criada_em,expira_em) VALUES(?,?,?,?)",
      )
      .bind(await digest(token), row.id, at, at + duration),
    db
      .prepare(
        "INSERT INTO eventos_conta(id,usuario_id,criado_em,tipo,versao) VALUES(?,?,?,?,?)",
      )
      .bind(crypto.randomUUID(), row.id, at, "entrada", privacyVersion),
  ]);
  return cookie(loginCookie, token, duration);
}
export async function logout(env: Env, request: Request, all: boolean) {
  const user = await requireAccount(env, request);
  if (user) {
    const db = env.CONTAS;
    await db.batch([
      all
        ? db.prepare("DELETE FROM sessoes WHERE usuario_id=?").bind(user.id)
        : db
            .prepare("DELETE FROM sessoes WHERE resumo=?")
            .bind(await digest(getCookie(request, loginCookie))),
      db
        .prepare(
          "INSERT INTO eventos_conta(id,usuario_id,criado_em,tipo) VALUES(?,?,?,?)",
        )
        .bind(
          crypto.randomUUID(),
          user.id,
          now(),
          all ? "sair_todos" : "saida",
        ),
    ]);
  }
  return json({ ok: true }, 200, { "Set-Cookie": signedOut });
}
export async function googleStart(env: Env) {
  const clientId = env.GOOGLE_CLIENT_ID?.trim(),
    clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret)
    throw new HttpError(503, "Login com Google indisponível.");
  const state = random(),
    verifier = random(),
    nonce = random();
  const query = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callback,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: await digest(verifier),
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  await env.CONTAS.prepare(
    "INSERT INTO desafios_google(resumo,navegador,expira_em) VALUES(?,?,?)",
  )
    .bind(
      await digest(state),
      await digest(verifier + "." + nonce),
      now() + 600,
    )
    .run();
  return json(
    { url: "https://accounts.google.com/o/oauth2/v2/auth?" + query.toString() },
    200,
    { "Set-Cookie": cookie(googleCookie, verifier + "." + nonce, 600) },
  );
}
export async function googleCallback(env: Env, request: Request) {
  const clientId = env.GOOGLE_CLIENT_ID?.trim(),
    clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  const query = new URL(request.url).searchParams;
  const state = query.get("state") || "",
    browser = getCookie(request, googleCookie),
    code = query.get("code");
  const fail = (key: string) => redirect("/entrar?falha=" + key, [clearGoogle]);
  if (
    !clientId ||
    !clientSecret ||
    !/^[a-f0-9]{64}$/.test(state) ||
    !/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(browser)
  )
    return fail("sessao");
  const used = await env.CONTAS.prepare(
    "DELETE FROM desafios_google WHERE resumo=? AND navegador=? AND expira_em>? RETURNING resumo",
  )
    .bind(await digest(state), await digest(browser), now())
    .first();
  if (!used) return fail("sessao");
  if (!code || query.has("error")) return fail("cancelado");
  const [verifier, nonce] = browser.split(".");
  try {
    const resp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      redirect: "manual",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: callback,
        code_verifier: verifier,
      }).toString(),
    });
    if (!resp.ok) {
      const detail = (await resp.json().catch(() => null)) as {
        error?: string;
      } | null;
      console.error("google_token_error", resp.status, detail?.error || "");
      return fail("google");
    }
    const data = (await resp.json()) as { id_token?: string };
    if (!data.id_token) {
      console.error("google_missing_id_token");
      return fail("google");
    }
    const { payload } = await jwtVerify(data.id_token, jwks, {
      algorithms: ["RS256"],
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: clientId,
      requiredClaims: ["exp", "iat", "sub", "nonce", "email", "email_verified"],
      maxTokenAge: "10 min",
      clockTolerance: 60,
    });
    if (
      payload.nonce !== nonce ||
      payload.email_verified !== true ||
      typeof payload.email !== "string" ||
      !payload.sub ||
      (payload.azp && payload.azp !== clientId)
    ) {
      console.error("google_claims_mismatch", {
        nonce: payload.nonce === nonce,
        verified: payload.email_verified === true,
        azp: !payload.azp || payload.azp === clientId,
      });
      return fail("google");
    }
    const session = await startSession(
      env,
      {
        issuer: "google",
        subject: payload.sub,
        email: payload.email,
        name: typeof payload.name === "string" ? payload.name : "",
      },
      request,
    );
    return redirect("/painel", [clearGoogle, session]);
  } catch (error) {
    console.error(
      "google_callback_error",
      error instanceof Error ? error.name : "unknown",
      (error as { code?: string }).code || "",
      (error as { claim?: string }).claim || "",
      error instanceof HttpError ? error.status : "",
    );
    return fail(
      error instanceof HttpError && error.status === 409 ? "metodo" : "google",
    );
  }
}
interface FirebaseResult {
  localId?: string;
  idToken?: string;
  error?: { message: string };
  users?: {
    localId: string;
    email: string;
    emailVerified: boolean;
    disabled?: boolean;
  }[];
}
const serviceError = () =>
  new HttpError(
    503,
    "Serviço de e-mail indisponível. Tente novamente mais tarde.",
  );
async function firebase(
  env: Env,
  method: string,
  fields: Record<string, unknown>,
) {
  const apiKey = env.FIREBASE_API_KEY?.trim();
  if (!apiKey) throw serviceError();
  let response: Response;
  try {
    response = await fetch(
      "https://identitytoolkit.googleapis.com/v1/accounts:" +
        method +
        "?key=" +
        encodeURIComponent(apiKey),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Firebase-Locale": "pt-BR",
        },
        redirect: "manual",
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify(fields),
      },
    );
  } catch {
    throw serviceError();
  }
  const data = (await response
    .json()
    .catch(() => null)) as FirebaseResult | null;
  if (!data || response.status >= 500) throw serviceError();
  const error = data.error?.message?.split(" ")[0] || "";
  if (error === "TOO_MANY_ATTEMPTS_TRY_LATER" || response.status === 429)
    throw new HttpError(
      429,
      "Aguarde alguns minutos antes de tentar novamente.",
    );
  if (
    [
      "EMAIL_EXISTS",
      "EMAIL_NOT_FOUND",
      "INVALID_LOGIN_CREDENTIALS",
      "INVALID_PASSWORD",
      "USER_DISABLED",
    ].includes(error)
  )
    return { error };
  if (!response.ok || data.error) throw serviceError();
  return { data };
}
export async function emailAction(
  env: Env,
  request: Request,
  kind: string,
  fields: Record<string, unknown>,
) {
  const email = emailOf(fields.email);
  const password = typeof fields.password === "string" ? fields.password : "";
  const confirmation = { ok: true, action: "confirmar" };
  await rate(env, "email", email, 12, 900);
  if (
    kind !== "entrar" &&
    ["criar", "reenviar", "recuperar"].includes(kind) &&
    (await env.CONTAS.prepare(
      "SELECT 1 FROM usuarios WHERE email=? AND provedor='google'",
    )
      .bind(email)
      .first())
  ) {
    if (kind === "recuperar") return json({ ok: true, action: "recuperar" });
    if (
      password &&
      [...password].length <= 128 &&
      (kind !== "criar" || [...password].length >= 12)
    )
      return json(confirmation);
  }
  if (kind === "recuperar") {
    await rate(env, "recuperar", email, 3, 3600);
    await firebase(env, "sendOobCode", {
      email,
      requestType: "PASSWORD_RESET",
      continueUrl: baseUrl + "/entrar",
    });
    return json({ ok: true, action: "recuperar" });
  }
  if (!["criar", "entrar", "reenviar"].includes(kind))
    throw new HttpError(404, "Operação indisponível.");
  if (
    !password ||
    [...password].length > 128 ||
    (kind === "criar" && [...password].length < 12)
  )
    throw new HttpError(400, "Use uma senha de 12 a 128 caracteres.");
  const create = kind === "criar";
  if (kind !== "entrar") await rate(env, "confirmar", email, 4, 3600);
  const result = await firebase(env, create ? "signUp" : "signInWithPassword", {
    email,
    password,
    returnSecureToken: true,
  });
  if (result.error) {
    if (create || kind === "reenviar") return json(confirmation);
    throw new HttpError(
      401,
      "Não foi possível entrar. Confira o e-mail e a senha.",
    );
  }
  const token = result.data?.idToken,
    subject = result.data?.localId;
  if (!token || !subject) throw serviceError();
  if (create || kind === "reenviar") {
    const sent = await firebase(env, "sendOobCode", {
      requestType: "VERIFY_EMAIL",
      idToken: token,
      continueUrl: baseUrl + "/entrar",
    });
    if (sent.error) throw serviceError();
    return json(confirmation);
  }
  const current = (await firebase(env, "lookup", { idToken: token })).data
    ?.users?.[0];
  if (
    !current ||
    current.disabled ||
    current.localId !== subject ||
    emailOf(current.email) !== email
  )
    throw new HttpError(401, "Acesso não confirmado.");
  if (!current.emailVerified)
    throw new HttpError(
      403,
      "Confirme o link enviado para seu e-mail antes de entrar.",
    );
  const session = await startSession(
    env,
    { issuer: "firebase", email, subject, name: "" },
    request,
  );
  return json({ ok: true }, 200, { "Set-Cookie": session });
}
