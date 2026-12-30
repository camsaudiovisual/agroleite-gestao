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
