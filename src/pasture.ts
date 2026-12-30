import {
  active,
  balance,
  dairy,
  day,
  inPeriod,
  normalized,
  offsetDay,
  round,
  sum,
  type Farm,
  type Paddock,
  type PaddockEvent,
  type Stock,
} from "./domain.ts";

export const siloQualities = ["Ótima", "Boa", "Regular", "Atenção"] as const;
export const paddockEventKinds = [
  "Entrada",
  "Saída",
  "Adubação",
  "Roçada",
  "Calagem",
] as const;
export const DEFAULT_REST_DAYS = 28;
export const LOW_FORAGE_DAYS = 15;
export const WARN_FORAGE_DAYS = 30;

const daysBetween = (from: string, to: string) =>
  Math.round(
    (Date.parse(to.slice(0, 10) + "T00:00:00Z") -
      Date.parse(from.slice(0, 10) + "T00:00:00Z")) /
      86400000,
  );

export type ForageReport = {
  item: Stock;
  quantity: number;
  unitCost: number;
  losses: number;
  lossPercent: number;
  dailyRate: number | null;
  basis: string;
  autonomyDays: number | null;
  status: "critico" | "atencao" | "confortavel" | "sem_base";
};

function dietDailyEstimate(f: Farm, item: Stock): number {
  const activeAnimals = active(f);
  if (!activeAnimals.length) return 0;
  // Usa a dieta mais recente de cada lote/grupo que inclua o volumoso
  const latestByGroup = new Map<string, Farm["diets"][number]>();
  for (const d of f.diets
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at))) {
    latestByGroup.set(normalized(d.group), d);
  }
  let totalKg = 0;
  for (const diet of latestByGroup.values()) {
    const line = diet.items.find((i) => i.item === item.id);
    if (!line || line.quantity <= 0) continue;
    const g = normalized(diet.group);
    const matched = activeAnimals.filter(
      (a) =>
        normalized(a.lot) === g ||
        normalized(a.category) === g ||
        (g.includes("lact") && a.category === "Vaca em lactação"),
    );
    const count = matched.length || dairy(f).length || activeAnimals.length;
    totalKg += line.quantity * count;
  }
  if (!totalKg) return 0;
  return item.unit === "t" ? totalKg / 1000 : totalKg;
}

export function forageSummary(f: Farm, today = day()): ForageReport[] {
  return f.stock
    .filter((s) => s.kind === "Volumoso")
    .map((item) => {
      const b = balance(f, item.id);
      const itemMoves = f.moves.filter((m) => m.item === item.id);
      const consumed7d = sum(
        itemMoves.filter(
          (m) =>
            m.kind === "Consumo" &&
            inPeriod(m.date, offsetDay(today, -6), today),
        ),
        (m) => -m.qty,
      );
      const consumed30d = sum(
        itemMoves.filter(
          (m) =>
            m.kind === "Consumo" &&
            inPeriod(m.date, offsetDay(today, -29), today),
        ),
        (m) => -m.qty,
      );
      const losses = sum(
        itemMoves.filter((m) => m.kind === "Perda"),
        (m) => -m.qty,
      );
      const totalIn = sum(
        itemMoves.filter((m) => m.qty > 0),
        (m) => m.qty,
      );
      const lossPercent =
        totalIn > 0 ? round((losses / totalIn) * 100, 1) : 0;

      let dailyRate: number | null = null;
      let basis = "Sem consumo recente";
      if (consumed7d > 0) {
        dailyRate = round(consumed7d / 7, 3);
        basis = "Média de 7 dias";
      } else if (consumed30d > 0) {
        dailyRate = round(consumed30d / 30, 3);
        basis = "Média de 30 dias";
      } else {
        const est = dietDailyEstimate(f, item);
        if (est > 0) {
          dailyRate = round(est, 3);
          basis = "Estimativa pela dieta ativa";
        }
      }

      const autonomyDays =
        dailyRate && dailyRate > 0 ? round(b.quantity / dailyRate, 1) : null;
      const status: ForageReport["status"] =
        autonomyDays === null
          ? "sem_base"
          : autonomyDays < LOW_FORAGE_DAYS
            ? "critico"
            : autonomyDays < WARN_FORAGE_DAYS
              ? "atencao"
              : "confortavel";

      return {
        item,
        quantity: b.quantity,
        unitCost: b.price,
        losses,
        lossPercent,
        dailyRate,
        basis,
        autonomyDays,
        status,
      };
    })
    .sort((a, b) => (a.autonomyDays ?? 9999) - (b.autonomyDays ?? 9999));
}

export type PaddockReport = {
  paddock: Paddock;
  state: "ocupado" | "descanso" | "pronto";
  restTarget: number;
  occupiedDays: number;
  restDays: number;
  readyDate: string;
  lot: string;
  headCount: number;
  stockingRate: number | null;
  lastGrazing: PaddockEvent | null;
  lastFertilization: PaddockEvent | null;
  events: PaddockEvent[];
};

export function paddockStatus(
  f: Farm,
  paddock: Paddock,
  today = day(),
): PaddockReport {
  const events = (f.paddockEvents ?? [])
    .filter((e) => e.paddock === paddock.id)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));
  const restTarget =
    typeof paddock.restDays === "number" && paddock.restDays >= 0
      ? paddock.restDays
      : DEFAULT_REST_DAYS;

  const lastGrazing =
    events
      .slice()
      .reverse()
      .find((e) => e.kind === "Entrada" || e.kind === "Saída") ?? null;
  const lastFertilization =
    events
      .slice()
      .reverse()
      .find((e) => e.kind === "Adubação" || e.kind === "Calagem") ?? null;

  let state: PaddockReport["state"] = "pronto";
  let occupiedDays = 0;
  let restDays = restTarget;
  let readyDate = "";
  let lot = "";
  let headCount = 0;
  let stockingRate: number | null = null;

  if (lastGrazing?.kind === "Entrada") {
    state = "ocupado";
    occupiedDays = Math.max(0, daysBetween(lastGrazing.date, today));
    restDays = 0;
    lot = lastGrazing.lot;
    headCount = lastGrazing.headCount;
    stockingRate =
      paddock.area > 0 && headCount > 0
        ? round(headCount / paddock.area, 2)
        : null;
  } else if (lastGrazing?.kind === "Saída") {
    restDays = Math.max(0, daysBetween(lastGrazing.date, today));
    readyDate = offsetDay(lastGrazing.date, restTarget);
    state = restDays >= restTarget ? "pronto" : "descanso";
    lot = lastGrazing.lot;
  }

  return {
    paddock,
    state,
    restTarget,
    occupiedDays,
    restDays,
    readyDate,
    lot,
    headCount,
    stockingRate,
    lastGrazing,
    lastFertilization,
    events: events.slice().reverse(),
  };
}

export function pastureSummary(f: Farm, today = day()) {
  const items = f.paddocks.map((p) => paddockStatus(f, p, today));
  return {
    items,
    occupied: items.filter((i) => i.state === "ocupado").length,
    resting: items.filter((i) => i.state === "descanso").length,
    ready: items.filter((i) => i.state === "pronto").length,
  };
}
