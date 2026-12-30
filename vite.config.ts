import {defineConfig} from "vite";
import {execFileSync} from "node:child_process";
const commit = process.env.GITHUB_SHA || execFileSync("git",["rev-parse","HEAD"], {encoding:"utf8"}).trim();
export default defineConfig({
  build: { target: "es2022" },
  plugins: [{
    name: "agroleite-versao",
    generateBundle() {
      this.emitFile({type:"asset", fileName:"versao.json", source:JSON.stringify({commit})})
    }
  }]
})
