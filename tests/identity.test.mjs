import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { api } from "../server/api.ts";
import { startSession } from "../server/identity.ts";
import { baseUrl, digest } from "../server/http.ts";

// Os mesmos comandos SQL de produção rodam em SQLite temporário sem acessar usuários reais.
function setup(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const file of readdirSync("database/identity")
    .filter((s) => s.endsWith(".sql"))
    .sort())
    db.exec(readFileSync("database/identity/" + file, "utf8"));
  const CONTAS = {
    prepare(sql) {
      const st = db.prepare(sql);
      let args = [];
      return {
        bind(...values) {
          args = values;
          return this;
        },
        first() {
          return st.get(...args) || null;
        },
        run() {
          return st.run(...args);
        },
        all() {
          return { results: st.all(...args) };
        },
      };
    },
    batch(list) {
      db.exec("begin");
      try {
        const r = list.map((x) => x.all());
        db.exec("commit");
        return Promise.resolve(r);
      } catch (err) {
        db.exec("rollback");
        throw err;
      }
    },
  };
  const env = {
    CONTAS,
    GOOGLE_CLIENT_ID: "cliente-de-teste",
    GOOGLE_CLIENT_SECRET: "segredo-somente-do-teste",
    FIREBASE_API_KEY: "simulacao-de-teste",
  };
  const req = (path = "auth/session", body, token = "", origin = baseUrl) =>
    new Request(baseUrl + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: { origin, "content-type": "application/json", cookie: token },
      body: body ? JSON.stringify(body) : undefined,
    });
  const call = (...args) => api(req(...args), env, () => {});
  return { env, db, call, req };
}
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
    (await call("auth/email/criar", { ...form, password: "curta" })).status,
    400,
  );
  const result = await (await call("auth/email/criar", form)).json();
  assert.equal(result.action, "confirmar");
  exists = true;
  assert.deepEqual(await (await call("auth/email/criar", form)).json(), result);
  assert.equal((await call("auth/email/entrar", form)).status, 403);
  assert.equal(db.prepare("select count(*) n from usuarios").get().n, 0);
  verified = true;
  const ok = await call("auth/email/entrar", form);
  assert.equal(ok.status, 200);
  assert.ok(ok.headers.has("set-cookie"));
  const user = db.prepare("select * from usuarios").get();
  assert.equal(user.provedor, "firebase");
  assert.ok(!JSON.stringify(user).includes(form.password));
  assert.equal(
    (await call("auth/email/recuperar", { email: form.email })).status,
    200,
  );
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
