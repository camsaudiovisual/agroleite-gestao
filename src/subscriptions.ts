import { day, offsetDay } from "./domain.ts";
export const subscriptionStatuses = {
  piloto: "Piloto",
  teste: "Em teste",
  ativa: "Ativa",
  vencida: "Vencida",
  cancelada: "Cancelada",
};
export type Status = keyof typeof subscriptionStatuses;
export type Cycle = "mensal" | "anual";
export type Plan = {
  id: string;
  name: string;
  revision: number;
  animals: number;
  farms: number;
  users: number;
  trial_days: number;
  monthly_cents: number | null;
  yearly_cents: number | null;
};
export type Subscription = {
  organization_id: string;
  revision: number;
  status: Status;
  cycle: Cycle;
  due_at: number | null;
  plan_id: string;
  animals: number;
  farms: number;
  users: number;
  updated_at: number;
};
export type Client = Subscription & { name: string; email: string };
export type Payment = { reference: string; cents: number; paid_at: number };
export type SupportRequest = {
  id: string;
  nome: string;
  email: string;
  assunto: string;
  descricao: string;
  criado_em: number;
  atualizado_em: number;
  situacao: "aberto" | "respondido" | "concluido";
  resposta: string | null;
  revision: number;
};
export type MembershipPlan = {
  subscription: Subscription | null;
  plan: Plan | null;
  payments: Payment[];
  hasMore: boolean;
};
export type Overview = {
  plans: Plan[];
  totals: {
    organizations: number;
    active: number;
    trial: number;
    late: number;
    open: number;
    farms: number;
    accounts: number;
  };
};
export type Results<T> = { items: T[]; hasMore: boolean };
export const pageSize = 20;
export const statusReadOnly = (s: Status) =>
  s === "vencida" || s === "cancelada";
// Vencimento inclusivo no dia informado. O D1 restringe gravações no início do dia seguinte.
export const dateStart = (date: string) =>
  Date.parse(date + "T00:00:00-03:00") / 1000;
export const dueAt = (date: string) => dateStart(offsetDay(date, 1));
const dateFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export const calendar = (timestamp: number) =>
  dateFormat.format(new Date(timestamp * 1000));
export const dueDay = (timestamp: number | null) =>
  timestamp ? calendar(timestamp - 1) : "";
export function nextDue(cycle: Cycle, from = day()) {
  const [year, month, date] = from.split("-").map(Number);
  const next = month - 1 + (cycle === "anual" ? 12 : 1);
  const last = new Date(Date.UTC(year, next + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, next, Math.min(date, last)))
    .toISOString()
    .slice(0, 10);
}
export function parseCents(raw: string) {
  const text = raw.trim();
  if (!text) return null;
  if (!/^\d{1,8}([.,]\d{1,2})?$/.test(text))
    throw Error(
      "Use reais com até duas casas decimais, sem separador de milhar.",
    );
  const [reais, cents = ""] = text.split(/[.,]/);
  return Number(reais) * 100 + Number(cents.padEnd(2, "0"));
}
