import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
test("Apenas o pacote final segue para o Pages do AgroLeite", () => {
  const config = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
  assert.equal(config.name, "agroleite-gestao");
  assert.equal(config.pages_build_output_dir, "dist");
  const flow = readFileSync(".github/workflows/deploy-cloudflare.yml", "utf8");
  assert.match(
    flow,
    /pages deploy dist --project-name agroleite-gestao --branch master/,
  );
  assert.ok(
    flow.indexOf("npm test") > 0 &&
      flow.indexOf("npm test") < flow.indexOf("pages deploy"),
  );
});

test("API limitada ao Pages, sem dados de conta no cache do app", () => {
  const config = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
  assert.deepEqual(
    config.d1_databases.map((x) => [x.binding, x.database_name]),
    [["CONTAS", "agroleite-gestao-contas"]],
  );
  const sw = readFileSync("src/sw.js", "utf8");
  assert.ok(!sw.includes('"/api/'));
  const src = readFileSync("server/http.ts", "utf8");
  assert.ok(src.includes("https://agroleite-gestao.pages.dev"));
});
test("Ícone comum, recorte adaptativo, Apple e favicons usam PNG opaco no tamanho declarado", () => {
  const manifest = JSON.parse(
    readFileSync("public/manifest.webmanifest", "utf8"),
  );
  const icons = manifest.icons;
  const mask = icons.find((i) => i.purpose === "maskable");
  assert.equal(mask.sizes, "512x512");
  const regular = icons.find(
    (i) => i.sizes === "512x512" && i.purpose !== "maskable",
  );
  assert.notEqual(regular.src, mask.src);
  assert.ok(icons.some((i) => i.sizes === "192x192"));
  const html = readFileSync("index.html", "utf8"),
    build = readFileSync("vite.config.ts", "utf8");
  for (const [src, size] of [
    ...icons.map((i) => [i.src, parseInt(i.sizes)]),
    ["/apple-touch-icon.png", 180],
    ["/favicon-32.png", 32],
    ["/favicon-48.png", 48],
  ]) {
    const png = readFileSync("public" + src);
    assert.equal(png.toString("hex", 0, 8), "89504e470d0a1a0a");
    assert.deepEqual(
      [png.readUInt32BE(16), png.readUInt32BE(20)],
      [size, size],
      src,
    );
    assert.equal(png[25], 2, "RGB opaco " + src);
    assert.ok(build.includes(src), src);
    if (size < 192) assert.ok(html.includes(src), src);
  }
});
