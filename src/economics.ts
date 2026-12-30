import {
  type Farm,
  type Asset,
  type Money,
  round,
  sum,
  totals,
  inPeriod,
  normalized,
} from "./domain.ts";

export const economicCategories = [
  "Mão de obra familiar",
  "Remuneração da terra",
  "Remuneração do capital",
  "Outros custos econômicos",
];
export const assetKinds = [
  "Máquina",
  "Instalação",
  "Animal produtivo",
  "Equipamento",
  "Outro",
];
const serial = (date: string) => Date.parse(date + "T00:00:00Z") / 86400000;
export function maturity(start: string, months: number) {
  const [y, m, d] = start.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last)))
    .toISOString()
    .slice(0, 10);
}
export function assetExpense(a: Asset, start: string, end: string) {
  const stop = maturity(a.date, a.months);
  if (start > end)
    return { asset: a, days: 0, depreciation: 0, factor: 0, stop };
  const from = serial(a.date);
  const life = serial(stop) - from;
  const days = (until: number) =>
    Math.max(
      0,
      Math.min(until, serial(stop), a.retired ? serial(a.retired) : Infinity) -
        from,
    );
  const before = days(serial(start)),
    after = days(serial(end) + 1);
  const accrued = (elapsed: number) =>
    round(((a.acquisition - a.residual) * elapsed) / life);
  const capital = (elapsed: number) =>
    round(
      (((((a.acquisition + a.residual) / 2) * a.rate) / 100) * elapsed) / 365,
    );
  return {
    asset: a,
    days: after - before,
    depreciation: round(accrued(after) - accrued(before)),
    factor: round(capital(after) - capital(before)),
    stop,
  };
}
export function cashEntries(entries: Money[], start: string, end: string) {
  return entries
    .filter(
      (e) =>
        e.type !== "Custo econômico" && e.paid && inPeriod(e.paid, start, end),
    )
    .sort((a, b) => b.paid.localeCompare(a.paid));
}
export function economics(f: Farm, start: string, end: string) {
  const base = totals(f, start, end);
  const assets = f.assets
    .map((a) => assetExpense(a, start, end))
    .filter((a) => a.days > 0);
  const booked = f.finance.filter((e) => inPeriod(e.date, start, end));
  const family = sum(
    booked.filter(
      (e) =>
        e.type === "Custo econômico" &&
        normalized(e.category) === "mao de obra familiar",
    ),
    (e) => e.amount,
  );
  const depreciation = round(sum(assets, (a) => a.depreciation)),
    factor = round(sum(assets, (a) => a.factor));
  const coe = base.expense,
    cot = round(coe + depreciation + family);
  const other = round(base.economic - family);
  const total = round(cot + other + factor);
  const perLiter = (amount: number) =>
    amount > 0 && base.liters > 0 ? amount / base.liters : null;
  const delivered = f.sales.filter((s) => inPeriod(s.date, start, end));
  const sold = sum(delivered, (s) => s.liters);
  const price = sold
    ? sum(delivered, (s) => round(s.liters * s.price)) / sold
    : null;
  const groups = new Map<string, { name: string; cost: number }>();
  const add = (name: string, cost: number) => {
    if (!(cost > 0)) return;
    const clean = name.trim() || "Outros";
    const key = normalized(clean) || "outros";
    const current = groups.get(key);
    if (current) current.cost += cost;
    else groups.set(key, { name: clean, cost });
  };
  for (const e of booked)
    if (e.type === "Despesa" && !e.ref.startsWith("estoque:"))
      add(e.category, e.amount);
  const stock = new Map(f.stock.map((s) => [s.id, s]));
  for (const m of f.moves)
    if (m.qty < 0 && inPeriod(m.date, start, end))
      add(stock.get(m.item)?.kind || "Estoque", -m.qty * m.price);
  const breakdown = [...groups.values()]
    .map(({ name, cost }) => ({
      name,
      cost: round(cost),
      share: coe ? (cost * 100) / coe : null,
    }))
    .filter((g) => g.cost > 0)
    .sort((a, b) => b.cost - a.cost);
  const hasEconomicData = !!(
    booked.length ||
    base.liters ||
    assets.length ||
    breakdown.length
  );
  return {
    ...base,
    assets,
    coe,
    cot,
    total,
    other,
    family,
    depreciation,
    factor,
    price,
    sold,
    breakdown,
    gross: round(base.revenue - coe),
    net: round(base.revenue - cot),
    profit: round(base.revenue - total),
    totalPerLiter: perLiter(total),
    feedingPerLiter: perLiter(base.feedCost),
    minimum: total > 0 && base.saleable > 0 ? total / base.saleable : null,
    breakEven: price && total > 0 ? total / price : null,
    hasEconomicData,
    hasData: hasEconomicData || cashEntries(f.finance, start, end).length > 0,
  };
}
export type Simulation = {
  price: number;
  quantity: number;
  feedPercent: number;
  item?: string;
};
export function scenario(
  f: Farm,
  start: string,
  end: string,
  values: Simulation,
) {
  const { price, quantity, feedPercent, item } = values;
  if (
    ![price, quantity, feedPercent].every(Number.isFinite) ||
    price < 0 ||
    quantity < 0 ||
    feedPercent < -100 ||
    feedPercent > 10000 ||
    quantity > 1e9 ||
    price > 1e6
  )
    throw Error("Confira preço, volume e variação do custo alimentar.");
  const current = economics(f, start, end);
  if (!current.total) throw Error("Informe custos para simular o resultado.");
  const stock = f.stock.filter(
    (s) =>
      ["Ingrediente", "Volumoso", "Ração"].includes(s.kind) &&
      (!item || s.id === item),
  );
  const ids = new Set(stock.map((s) => s.id));
  const feed = sum(
    f.moves.filter(
      (m) => inPeriod(m.date, start, end) && m.qty < 0 && ids.has(m.item),
    ),
    (m) => -m.qty * m.price,
  );
  if ((item || feedPercent !== 0) && !feed)
    throw Error(
      "Sem saídas alimentares com custo neste período para a seleção.",
    );
  const total = round(current.total + (feed * feedPercent) / 100);
  return {
    revenue: round(price * quantity),
    total,
    profit: round(round(price * quantity) - total),
    minimum: quantity ? total / quantity : null,
  };
}

export function costHistory(
  f: Farm,
  start: string,
  end: string,
  annual = false,
) {
  const buckets = new Map<string, Farm>();
  const length = annual ? 4 : 7;
  function bucket(date: string) {
    const key = date.slice(0, length);
    let slice = buckets.get(key);
    if (!slice) {
      slice = { ...f, milk: [], finance: [], sales: [], moves: [], assets: [] };
      buckets.set(key, slice);
    }
    return slice;
  }
  for (const m of f.milk)
    if (inPeriod(m.date, start, end)) bucket(m.date).milk.push(m);
  for (const m of f.moves)
    if (m.qty < 0 && inPeriod(m.date, start, end)) bucket(m.date).moves.push(m);
  for (const s of f.sales)
    if (inPeriod(s.date, start, end)) bucket(s.date).sales.push(s);
  for (const entry of f.finance) {
    const booked = inPeriod(entry.date, start, end)
      ? bucket(entry.date)
      : undefined;
    booked?.finance.push(entry);
    if (entry.paid && inPeriod(entry.paid, start, end)) {
      const paid = bucket(entry.paid);
      if (paid !== booked) paid.finance.push(entry);
    }
  }
  for (const asset of f.assets) {
    const stop = maturity(asset.date, asset.months);
    let cursor =
      (asset.date > start ? asset.date : start).slice(0, length) +
      (annual ? "-01-01" : "-01");
    while (
      cursor <= end &&
      cursor < stop &&
      (!asset.retired || cursor < asset.retired)
    ) {
      bucket(cursor).assets.push(asset);
      cursor = maturity(cursor, annual ? 12 : 1);
    }
  }
  return [...buckets]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, slice]) => {
      const first = key + (annual ? "-01-01" : "-01");
      const last = new Date(
        Date.parse(maturity(first, annual ? 12 : 1) + "T00:00:00Z") - 86400000,
      )
        .toISOString()
        .slice(0, 10);
      const from = first < start ? start : first,
        until = last > end ? end : last;
      const t = economics(slice, from, until);
      return {
        from,
        until,
        hasData: t.hasData,
        liters: t.liters,
        coe: t.coe,
        cot: t.cot,
        total: t.total,
        revenue: t.revenue,
        profit: t.profit,
        cash: t.cash,
        unit: t.totalPerLiter,
      };
    })
    .filter((t) => t.hasData);
}
