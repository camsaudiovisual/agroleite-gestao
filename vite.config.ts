import { defineConfig } from "vite";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const commit =
  process.env.GITHUB_SHA ||
  execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
export default defineConfig({
  define: { "import.meta.env.VITE_AGROLEITE_VERSION": JSON.stringify(commit) },
  worker: { format: "es" },
  build: { target: "es2022" },
  plugins: [
    {
      name: "agroleite-versao",
      enforce: "post",
      generateBundle(_, bundle) {
        this.emitFile({
          type: "asset",
          fileName: "versao.json",
          source: JSON.stringify({ commit }),
        });
        const files = [
          "/painel",
          "/marca.svg",
          "/icone-192.png",
          "/icone-512.png",
          "/icone-mascara-512.png",
          "/apple-touch-icon.png",
          "/favicon-32.png",
          "/favicon-48.png",
          "/manifest.webmanifest",
          ...Object.keys(bundle)
            .filter((f) => f.startsWith("assets/"))
            .map((f) => "/" + f),
        ];
        const template = readFileSync("src/sw.js", "utf8");
        const hash = createHash("sha256")
          .update(commit + JSON.stringify(files) + template)
          .digest("hex")
          .slice(0, 16);
        this.emitFile({
          type: "asset",
          fileName: "sw.js",
          source: template
            .replace("self.__AGROLEITE_COMMIT__", JSON.stringify(commit))
            .replace("self.__AGROLEITE_FILES__", JSON.stringify(files))
            .replace("self.__AGROLEITE_VERSION__", JSON.stringify(hash)),
        });
      },
    },
  ],
});
