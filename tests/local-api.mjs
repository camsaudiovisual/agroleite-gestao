// Servidor exclusivo para os testes de navegador. As contas e o SQLite existem só na memória do processo.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { api } from "../server/api.ts";
import { baseUrl } from "../server/http.ts";
import { setup } from "./helpers.mjs";

const cleanup = [];
const { env, login, db } = setup({ after: (fn) => cleanup.push(fn) });
const { token } = await login("produtora");
const commercialTest = process.argv.includes("--comercial");
const operator = commercialTest ? await login("atendimento") : null;
if (operator)
  db.prepare("INSERT INTO equipe_comercial VALUES(?,unixepoch())").run(
    operator.user.id,
  );
const root = resolve("dist");
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, baseUrl);
    if (url.pathname.startsWith("/api/")) {
      const raw = [];
      for await (const chunk of req) raw.push(chunk);
      const headers = new Headers(req.headers);
      headers.set(
        "cookie",
        operator && headers.get("X-Teste-Local") === "operador"
          ? operator.token
          : token,
      );
      if (headers.get("origin") === "http://127.0.0.1:" + server.address().port)
        headers.set("origin", baseUrl);
      const result = await api(
        new Request(url, {
          method: req.method,
          headers,
          body: raw.length ? Buffer.concat(raw) : undefined,
        }),
        env,
        () => {},
      );
      res.writeHead(
        result.status,
        Object.fromEntries(result.headers.entries()),
      );
      res.end(Buffer.from(await result.arrayBuffer()));
      return;
    }
    const relative = extname(url.pathname) ? url.pathname : "/index.html";
    const file = resolve(root, "." + relative);
    if (!file.startsWith(root + sep)) throw Error();
    const bytes = await readFile(file);
    res.writeHead(200, {
      "content-type": types[extname(file)] || "application/octet-stream",
    });
    res.end(bytes);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
server.listen(0, "127.0.0.1", () =>
  console.log("http://127.0.0.1:" + server.address().port),
);
process.stdin.resume();
process.stdin.on("end", () => {
  server.closeAllConnections();
  server.close(() => cleanup.forEach((f) => f()));
});
