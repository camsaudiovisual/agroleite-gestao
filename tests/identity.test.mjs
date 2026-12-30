import test from "node:test";
import assert from "node:assert/strict";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { setup } from "./helpers.mjs";
import { startSession } from "../server/identity.ts";
import { baseUrl, digest } from "../server/http.ts";

test("Sessão é vinculada ao provedor e revogável. A senha e o token não constam do banco", async (t) => {
  const { db, env, call, req } = setup(t);
  const identity = {
    issuer: "google",
    subject: "id-externo-teste",
    email: "ana@example.org",
    name: "Ana",
  };
  const raw = await startSession(env, identity, req());
  assert.match(raw, /Secure; Path=\/; HttpOnly; SameSite=Lax/);
  const token = raw.split(";")[0];
  const row = db.prepare("select * from sessoes").get();
  assert.equal(row.resumo, await digest(token.split("=")[1]));
  const session = await (await call("auth/session", null, token)).json();
  assert.equal(session.user.nome, "Ana");
  await assert.rejects(
    startSession(env, { ...identity, issuer: "firebase" }, req()),
    (err) => err.status === 409,
  );
  assert.equal(db.prepare("select count(*) n from usuarios").get().n, 1);
  assert.equal(
    (await call("auth/logout", {}, token, "https://example.org")).status,
    403,
  );
  assert.equal((await call("auth/logout", {}, token)).status, 200);
  assert.equal(
    (await (await call("auth/session", null, token)).json()).user,
    null,
  );
  assert.equal((await call("conta", null, token)).status, 401);
});
test("Desafio Google inclui PKCE, expira e não pode ser reutilizado por outro navegador", async (t) => {
  const { call, db } = setup(t);
  const res = await call("auth/google", {});
  const url = new URL((await res.json()).url);
  assert.equal(url.origin, "https://accounts.google.com");
  const p = url.searchParams;
  assert.equal(p.get("scope"), "openid email profile");
  assert.equal(p.get("redirect_uri"), baseUrl + "/api/auth/google/callback");
  assert.equal(p.get("code_challenge_method"), "S256");
  const cookie = res.headers.get("set-cookie").split(";")[0];
  assert.equal(
    await digest(cookie.split("=")[1].split(".")[0]),
    p.get("code_challenge"),
  );
  const callback =
    "auth/google/callback?error=access_denied&state=" + p.get("state");
  assert.match((await call(callback)).headers.get("location"), /falha=sessao/);
  assert.match(
    (await call(callback, null, cookie)).headers.get("location"),
    /falha=cancelado/,
  );
  assert.match(
    (await call(callback, null, cookie)).headers.get("location"),
    /falha=sessao/,
  );
  assert.equal(db.prepare("select count(*) n from usuarios").get().n, 0);
});
test("Firebase em teste isolado exige confirmação. Cadastro e recuperação não revelam se o e-mail existe", async (t) => {
  const { call, db } = setup(t);
  let verified = false,
    exists = false;
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  globalThis.fetch = async (url, options) => {
    assert.equal(new URL(url).origin, "https://identitytoolkit.googleapis.com");
    assert.equal(options?.redirect, "manual");
    const op = new URL(url).pathname.split(":")[1];
    if (op === "signUp" && exists)
      return Response.json(
        { error: { message: "EMAIL_EXISTS" } },
        { status: 400 },
      );
    if (op === "lookup")
      return Response.json({
        users: [
          {
            localId: "usuario-teste",
            email: "ana@example.org",
            emailVerified: verified,
          },
        ],
      });
    if (op === "sendOobCode") {
      assert.equal(options.headers["X-Firebase-Locale"], "pt-BR");
      assert.equal(JSON.parse(options.body).continueUrl, baseUrl + "/entrar");
      return Response.json({});
    }
    return Response.json({
      idToken: "identidade-de-teste",
      localId: "usuario-teste",
    });
  };
  const form = {
    email: "ana@example.org",
    password: "frase exclusiva do teste",
  };
  assert.equal(
    (await call("auth/email/criar", { ...form, termosVersao: "2026-12-30", password: "curta" })).status,
    400,
  );
  for (const termosVersao of [undefined, true, "2020-01-01"]) {
    assert.equal((await call("auth/email/criar", { ...form, termosVersao })).status, 400);
  }
  const signup = { ...form, termosVersao: "2026-12-30" };
  const result = await (await call("auth/email/criar", signup)).json();
  assert.equal(result.action, "confirmar");
  exists = true;
  assert.deepEqual(await (await call("auth/email/criar", signup)).json(), result);
  assert.equal((await call("auth/email/entrar", form)).status, 403);
  assert.equal(db.prepare("select count(*) n from usuarios").get().n, 0);
  verified = true;
  const [ok, concurrent] = await Promise.all([
    call("auth/email/entrar", form),
    call("auth/email/entrar", form),
  ]);
  assert.equal(concurrent.status, 200);
  assert.ok(concurrent.headers.has("set-cookie"));
  assert.equal(ok.status, 200);
  assert.ok(ok.headers.has("set-cookie"));
  const user = db.prepare("select * from usuarios").get();
  assert.equal(user.provedor, "firebase");
  assert.equal(db.prepare("SELECT count(*) n FROM aceites_pendentes").get().n, 0);
  assert.equal((await call("auth/email/entrar", form)).status, 200);
  const events = db.prepare("SELECT versao FROM eventos_conta WHERE usuario_id=? AND tipo='consentimento'").all(user.id);
  assert.deepEqual(events.map(e => e.versao), ["2026-12-30"]);
  assert.ok(!JSON.stringify(user).includes(form.password));
  assert.equal(
    (await call("auth/email/recuperar", { email: form.email })).status,
    200,
  );
});
test("Cadastro sem recibo pede o aceite só depois de verificar a identidade e o provedor", async (t) => {
  const { call, db, login } = setup(t);
  const email = "ana@example.org";
  const form = { email, password: "senha apenas para teste" };
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async (url) =>
    String(url).includes("accounts:lookup")
      ? Response.json({ users: [{ email, localId: "ana", emailVerified: true }] })
      : Response.json({ idToken: "teste", localId: "ana" });
  const result = await call("auth/email/entrar", form);
  assert.equal((await result.json()).action, "aceite");
  assert.equal(db.prepare("SELECT count(*) n FROM usuarios").get().n, 0);
  await login("ana");
  assert.equal((await call("auth/email/entrar", form)).status, 409);
  assert.equal(db.prepare("SELECT count(*) n FROM eventos_conta WHERE tipo='consentimento'").get().n, 0);
});

test("Chamados e exportação de conta isolados entre usuários. Exclusão exige confirmação", async (t) => {
  const { env, call, req } = setup(t);
  const login = async (name) =>
    (
      await startSession(
        env,
        { issuer: "google", name, email: name + "@example.org", subject: name },
        req(),
      )
    ).split(";")[0];
  const a = await login("ana"),
    b = await login("bia");
  assert.equal(
    (await call("chamados", { category: "exclusao", message: "Teste" }, a))
      .status,
    400,
  );
  assert.equal(
    (
      await call(
        "chamados",
        { category: "suporte", message: "Conta de teste" },
        a,
      )
    ).status,
    201,
  );
  assert.equal((await (await call("conta", null, b)).json()).tickets.length, 0);
  const dump = await (await call("conta", null, a)).json();
  assert.equal(dump.tickets[0].descricao, "Conta de teste");
  assert.ok(!JSON.stringify(dump).includes(a.split("=")[1]));
  const request = {
    category: "exclusao",
    message: "Teste",
    confirm: "EXCLUIR",
  };
  assert.equal((await call("chamados", request, a)).status, 201);
  assert.equal((await call("chamados", request, a)).status, 409);
});
test("Sem credenciais o serviço não aceita entrada e não divulga segredos", async (t) => {
  const { env, call } = setup(t);
  delete env.GOOGLE_CLIENT_SECRET;
  delete env.FIREBASE_API_KEY;
  const status = await call("auth/session");
  assert.match(status.headers.get("Cache-Control"), /no-store/);
  const config = await status.json();
  assert.equal(config.google, false);
  assert.equal(config.email, false);
  assert.equal((await call("auth/google", {})).status, 503);
  assert.equal(
    (
      await call("auth/email/entrar", {
        email: "ana@example.org",
        password: "valor para teste",
      })
    ).status,
    503,
  );
});

test("Uma aba antiga não pode exportar, criar chamados nem encerrar a nova sessão", async (t) => {
  const { call, login } = setup(t);
  const a = await login("ana"),
    b = await login("bia");
  for (const [path, body] of [
    ["conta", null],
    ["conta/exportar", {}],
    ["chamados", { category: "suporte", message: "ajuda" }],
    ["auth/logout", { all: true }],
  ]) {
    const result = await call(path, body, b.token, baseUrl, a.user.id);
    assert.equal(result.status, 409, path);
  }
  assert.equal((await call("conta", null, b.token, baseUrl, "")).status, 409);
  assert.equal((await b.request("conta")).status, 200);
  const dump = await (await b.request("conta/exportar", {})).json();
  assert.equal(
    dump.events.filter((x) => x.tipo === "dados_exportados").length,
    1,
  );
});
test("Cadastro com um e-mail já usado pelo Google evita conta duplicada sem revelar o provedor", async (t) => {
  const { login, call } = setup(t);
  const { user } = await login("ana");
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  let count = 0;
  globalThis.fetch = async () => {
    count++;
    throw Error("Não deve criar conta");
  };
  for (const kind of ["criar", "reenviar"]) {
    const resp = await call("auth/email/" + kind, {
      email: user.email,
      termosVersao: "2026-12-30",
      password: "frase de teste segura",
    });
    assert.deepEqual(await resp.json(), { ok: true, action: "confirmar" });
  }
  assert.deepEqual(
    await (await call("auth/email/recuperar", { email: user.email })).json(),
    { ok: true, action: "recuperar" },
  );
  assert.equal(count, 0);
});
test("Callback Google tolera pequena diferença de relógio e espaços nos segredos", async (t) => {
  const { call, db, env } = setup(t);
  env.GOOGLE_CLIENT_ID = " " + env.GOOGLE_CLIENT_ID + "\r\n";
  env.GOOGLE_CLIENT_SECRET = " " + env.GOOGLE_CLIENT_SECRET + "\r\n";
  const clientId = env.GOOGLE_CLIENT_ID.trim(),
    clientSecret = env.GOOGLE_CLIENT_SECRET.trim();
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "chave-teste", alg: "RS256", use: "sig" };
  assert.equal((await call("auth/google", { termosVersao: "antiga" })).status, 400);
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  async function callback(fields) {
    const start = await call("auth/google", fields);
    const url = new URL((await start.json()).url);
    assert.equal(url.searchParams.get("client_id"), clientId);
    const cookie = start.headers.get("set-cookie").split(";")[0];
    const [verifier, nonce] = cookie.split("=")[1].split(".");
    const nowSec = Math.floor(Date.now() / 1000);
    const idToken = await new SignJWT({
      sub: "google-sub-1",
      email: "produtor@example.org",
      email_verified: true,
      name: "Produtor",
      nonce,
      azp: clientId,
    })
      .setProtectedHeader({ alg: "RS256", kid: "chave-teste" })
      .setIssuer("https://accounts.google.com")
      .setAudience(clientId)
      .setIssuedAt(nowSec + 5)
      .setExpirationTime(nowSec + 3600)
      .sign(privateKey);
    globalThis.fetch = async (target, init) => {
      const href = String(target);
      if (href === "https://oauth2.googleapis.com/token") {
        assert.equal(init?.redirect, "manual");
        const form = new URLSearchParams(String(init?.body || ""));
        assert.equal(form.get("client_id"), clientId);
        assert.equal(form.get("client_secret"), clientSecret);
        assert.equal(form.get("code_verifier"), verifier);
        return Response.json({ id_token: idToken });
      }
      if (href === "https://www.googleapis.com/oauth2/v3/certs")
        return Response.json({ keys: [jwk] });
      throw Error("Destino inesperado: " + href);
    };
    const cb = await call(
      "auth/google/callback?code=codigo-teste&state=" +
        url.searchParams.get("state"),
      null,
      cookie,
    );
    assert.equal(cb.status, 303);
    return cb.headers.get("location");
  }
  db.prepare("INSERT INTO usuarios(id,provedor,sujeito,email,nome,criado_em,ultimo_acesso) VALUES('outro','firebase','teste','produtor@example.org','Teste',1,1)").run();
  assert.equal(await callback({}), baseUrl + "/entrar?falha=metodo");
  assert.equal(db.prepare("SELECT COUNT(*) n FROM sessoes").get().n, 0);
  db.prepare("DELETE FROM usuarios WHERE id='outro'").run();
  assert.equal(await callback({}), baseUrl + "/criar-conta?falha=aceite");
  assert.equal(db.prepare("SELECT COUNT(*) n FROM usuarios").get().n, 0);
  assert.equal(await callback({ termosVersao: "2026-12-30" }), baseUrl + "/painel");
  assert.equal(await callback({}), baseUrl + "/painel");
  assert.equal(db.prepare("SELECT COUNT(*) n FROM eventos_conta WHERE tipo='consentimento'").get().n, 1);
  assert.equal(db.prepare("select email from usuarios").get().email, "produtor@example.org");
  assert.equal(db.prepare("SELECT versao FROM eventos_conta WHERE tipo='consentimento'").get().versao, "2026-12-30");
});
