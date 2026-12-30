import type { PagesFunction } from "@cloudflare/workers-types";
import { api } from "../../server/api.ts";
import type { Env } from "../../server/http.ts";
export const onRequest: PagesFunction<Env> = (ctx) =>
  api(ctx.request as unknown as Request, ctx.env, (p) =>
    ctx.waitUntil(p),
  ) as unknown as ReturnType<PagesFunction<Env>>;
