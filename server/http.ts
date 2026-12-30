import type { D1Database } from "@cloudflare/workers-types";
export interface Env {
  CONTAS: D1Database;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  FIREBASE_API_KEY?: string;
}
export const baseUrl = "https://agroleite-gestao.pages.dev";
export const now = () => Math.floor(Date.now() / 1000);
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
const securityHeaders = {
  "Cache-Control": "no-store, private",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
};
export function json(
  body: unknown,
  status = 200,
  headers?: Record<string, string>,
) {
  return Response.json(body, {
    status,
    headers: { ...securityHeaders, ...headers },
  });
}
export function redirect(path: string, cookies: string[] = []) {
  const headers = new Headers({
    ...securityHeaders,
    Location: new URL(path, baseUrl).href,
  });
  cookies.forEach((v) => headers.append("Set-Cookie", v));
  return new Response(null, { status: 303, headers });
}
export const random = () =>
  crypto.randomUUID().replaceAll("-", "") +
  crypto.randomUUID().replaceAll("-", "");
export async function digest(value: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
export const cookie = (key: string, value: string, seconds: number) =>
  key +
  "=" +
  value +
  "; Secure; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
  seconds;
export const getCookie = (request: Request, key: string) =>
  request.headers
    .get("Cookie")
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(key + "="))
    ?.slice(key.length + 1) ?? "";
export async function body(request: Request, maxSize = 8192) {
  const origin = new URL(request.url).origin;
  if (
    request.method !== "POST" ||
    request.headers.get("Origin") !== origin ||
    !request.headers
      .get("Content-Type")
      ?.toLowerCase()
      .startsWith("application/json")
  )
    throw new HttpError(403, "Origem ou método inválido.");
  if (Number(request.headers.get("Content-Length")) > maxSize)
    throw new HttpError(413, "Envio muito grande.");
  const stream = request.body?.getReader();
  if (!stream) throw new HttpError(400, "Dados ausentes.");
  let bytes = 0,
    raw = "";
  const decoder = new TextDecoder();
  while (true) {
    const { done, value } = await stream.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxSize) {
      await stream.cancel();
      throw new HttpError(413, "Envio muito grande.");
    }
    raw += decoder.decode(value, { stream: true });
  }
  try {
    const data = JSON.parse(raw + decoder.decode());
    if (!data || typeof data !== "object" || Array.isArray(data)) throw Error();
    return data as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "Dados inválidos.");
  }
}
export async function rate(
  env: Env,
  kind: string,
  key: string,
  cap: number,
  seconds: number,
) {
  const at = now(),
    window = Math.floor(at / seconds),
    hash = await digest([kind, key, window].join(":"));
  const result = await env.CONTAS.prepare(
    "INSERT INTO limites(chave,reinicio) VALUES (?,?) ON CONFLICT(chave) DO UPDATE SET usos=usos+1 WHERE usos<? RETURNING usos",
  )
    .bind(hash, (window + 1) * seconds, cap)
    .first();
  if (!result)
    throw new HttpError(
      429,
      "Muitas tentativas. Aguarde alguns minutos e tente de novo.",
    );
}
export function cleanup(env: Env) {
  const db = env.CONTAS,
    at = now();
  return db.batch([
    db.prepare("DELETE FROM limites WHERE reinicio<=?").bind(at),
    db.prepare("DELETE FROM sessoes WHERE expira_em<=?").bind(at),
    db.prepare("DELETE FROM aceites_pendentes WHERE expira_em<=?").bind(at),
    db.prepare("DELETE FROM desafios_google WHERE expira_em<=?").bind(at),
  ]);
}
