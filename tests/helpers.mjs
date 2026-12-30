import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { api } from "../server/api.ts";
import { startSession } from "../server/identity.ts";
import { baseUrl, digest } from "../server/http.ts";

// Os mesmos comandos SQL de produção rodam em SQLite temporário sem acessar usuários reais.
export function setup(t) {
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
  const identities = new Map();
  const req = (
    path = "auth/session",
    body,
    token = "",
    origin = baseUrl,
    expected = identities.get(token),
  ) =>
    new Request(baseUrl + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        origin,
        "content-type": "application/json",
        cookie: token,
        ...(expected ? { "X-AgroLeite-Conta": expected } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  const call = async (...args) => {
    const token = args[2];
    if (token && !identities.has(token)) {
      const hash = await digest(token.split("=")[1] || "");
      const row = db
        .prepare("SELECT usuario_id FROM sessoes WHERE resumo=?")
        .get(hash);
      if (row) identities.set(token, row.usuario_id);
    }
    return api(req(...args), env, () => {});
  };
  async function login(name) {
    const token = (
      await startSession(
        env,
        { issuer: "google", name, email: name + "@example.org", subject: name },
        req(),
      )
    ).split(";")[0];
    const user = (await (await call("auth/session", null, token)).json()).user;
    return { token, user, request: (path, data) => call(path, data, token) };
  }
  return { env, db, call, req, login };
}
