export type User = {
  id: string;
  nome: string;
  email: string;
  provedor: string;
  expira_em: number;
  comercial: number;
};
export type Session = {
  user: User | null;
  google: boolean;
  privacyVersion?: string;
  email: boolean;
  unavailable?: boolean;
};
let expectedAccount = "";
export function bindAccount(id: string) {
  expectedAccount = id;
  const key = "agroleite-sessao";
  if (localStorage.getItem(key) !== id) {
    localStorage.removeItem("agroleite-offline");
    sessionStorage.removeItem("agroleite-offline");
  }
  if (id) localStorage.setItem(key, id);
  else localStorage.removeItem(key);
}
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
export async function endpoint<T>(
  path: string,
  body?: unknown,
  account = expectedAccount,
): Promise<T> {
  const res = await fetch("/api/" + path, {
    method: body === undefined ? "GET" : "POST",
    cache: "no-store",
    credentials: "same-origin",
    headers: {
      ...(account ? { "X-AgroLeite-Conta": account } : {}),
      Accept: "application/json",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.headers.get("Content-Type")?.includes("application/json"))
    throw Error("Serviço de conta indisponível.");
  const data = await res.json();
  if (!res.ok)
    throw new ApiError(
      data.error || "Não foi possível realizar a operação.",
      res.status,
    );
  return data;
}
export async function session(): Promise<Session> {
  try {
    await flushSignOut();
    const value = await endpoint<Session>("auth/session");
    if (typeof value.email !== "boolean" || typeof value.google !== "boolean")
      throw Error();
    return value;
  } catch {
    return { user: null, email: false, google: false, unavailable: true };
  }
}
export function errorText(error: unknown) {
  if (error instanceof TypeError || error instanceof DOMException)
    return "Não foi possível conectar. Confira a internet e tente novamente.";
  return error instanceof Error ? error.message : "Não foi possível continuar.";
}
const logoutKey = "agroleite-encerrar";
export function matchesAccount(id: string) {
  return (
    id === localStorage.getItem("agroleite-sessao") &&
    !localStorage.getItem(logoutKey)
  );
}
export function signOutPending() {
  return !!localStorage.getItem(logoutKey);
}
async function flushSignOut() {
  const raw = localStorage.getItem(logoutKey);
  if (!raw) return;
  const pending = JSON.parse(raw);
  try {
    if (!navigator.onLine)
      throw Error("A saída será confirmada ao reconectar.");
    await endpoint("auth/logout", { all: pending.all === true }, pending.id);
  } catch (err) {
    if (!(err instanceof ApiError && [401, 409].includes(err.status)))
      throw err;
  }
  if (localStorage.getItem(logoutKey) === raw)
    localStorage.removeItem(logoutKey);
}
export async function signOut(all = false) {
  if (expectedAccount && matchesAccount(expectedAccount)) {
    localStorage.setItem(
      logoutKey,
      JSON.stringify({ id: expectedAccount, all }),
    );
    bindAccount("");
    localStorage.setItem("agroleite-saida", String(Date.now()));
  }
  sessionStorage.removeItem("agroleite-offline");
  location.replace("/entrar");
}
