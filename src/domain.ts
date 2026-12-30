export type RecordMeta = { id: string; at: string; by: string; date: string };
export type Animal = RecordMeta & {
  tag: string;
  name: string;
  sex: string;
  category: string;
  breed: string;
  status: string;
  birth: string;
  origin: string;
  lot: string;
  blood?: string;
  mother?: string;
  father?: string;
  price?: number;
  acquired?: string;
  photo?: string;
};
export type Milk = RecordMeta & {
  animal: string;
  shift: string;
  liters: number;
  discard: number;
  internal: number;
  reason: string;
  batch: string;
  legacyAvailable?: number;
};
export type Health = RecordMeta & {
  animal: string;
  drug: string;
  ingredient: string;
  dose: string;
  route: string;
  kind: string;
  first: string;
  last: string;
  until: string;
  meatUntil: string;
  notes: string;
  legacyName?: string;
};
export type Money = RecordMeta & {
  type: string;
  description: string;
  category: string;
  amount: number;
  due: string;
  paid: string;
  party: string;
  method: string;
  ref: string;
  center: string;
  animal?: string;
  receipt?: string;
  receiptName?: string;
};
export type Stock = RecordMeta & {
  name: string;
  unit: string;
  minimum: number;
  kind: string;
  lot: string;
  expires: string;
  location?: string;
  quality?: string;
};
export type Movement = RecordMeta & {
  item: string;
  qty: number;
  price: number;
  kind: string;
  animal: string;
  lot: string;
  notes: string;
};
export type Event = RecordMeta & {
  animal: string;
  kind: string;
  notes: string;
  weight?: number;
  due?: string;
};
export type Task = RecordMeta & {
  title: string;
  done: boolean;
  animal: string;
};
export type Paddock = RecordMeta & {
  name: string;
  area: number;
  grass: string;
  limit: number;
  restDays?: number;
};
export type PaddockEvent = RecordMeta & {
  paddock: string;
  kind: string;
  lot: string;
  headCount: number;
  product: string;
  dose: string;
  notes: string;
};
export type Delivery = RecordMeta & {
  customer: string;
  liters: number;
  price: number;
  receipt?: string;
  receiptName?: string;
};
export type Diet = RecordMeta & {
  name: string;
  group: string;
  items: { item: string; quantity: number; unitCost: number }[];
};
export type Asset = RecordMeta & {
  name: string;
  kind: string;
  acquisition: number;
  residual: number;
  months: number;
  rate: number;
  investment: string;
  animal: string;
  retired: string;
  reason: string;
};
export type Farm = {
  assets: Asset[];
  id: string;
  name: string;
  city: string;
  state: string;
  area: number;
  animals: Animal[];
  milk: Milk[];
  health: Health[];
  finance: Money[];
  stock: Stock[];
  moves: Movement[];
  events: Event[];
  tasks: Task[];
  paddocks: Paddock[];
  paddockEvents: PaddockEvent[];
  sales: Delivery[];
  diets: Diet[];
  audit: { at: string; by: string; text: string; id: string }[];
  legacy?: boolean;
};
export type Data = {
  cloud?: import("./commands.ts").Cloud;
  version: 3;
  revision: number;
  owner: string;
  active: string;
  farms: Farm[];
};
export const categories = [
  "Vaca em lactação",
  "Vaca seca",
  "Vaca gestante",
  "Novilha",
  "Bezerra",
  "Bezerro",
  "Reprodutor",
];
export const statusList = [
  "Ativo",
  "Vendido",
  "Morto",
  "Descartado",
  "Transferido",
];
export const types = ["Despesa", "Receita", "Investimento", "Custo econômico"];
export const units = ["kg", "L", "un", "mL", "t"];
export const id = () => crypto.randomUUID();
export const num = (value: number, max = 2) =>
  value.toLocaleString("pt-BR", { maximumFractionDigits: max });
export const brl = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const moneyPer = (value: number) =>
  "R$ " +
  value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
export const round = (v: number, digits = 2) =>
  Math.round((v + Number.EPSILON) * 10 ** digits) / 10 ** digits;
export const vol = (n: number) => num(round(n, 3), 3) + " L";
// A mesma hora civil no celular e na API, inclusive perto da meia-noite UTC.
const civil = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export const nowLocal = () => civil.format(new Date()).replace(" ", "T");
export const day = (d?: Date) =>
  d
    ? new Date(d.getTime() - d.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 10)
    : nowLocal().slice(0, 10);
export function validDate(value: string, time = false) {
  if (!(time ? /^\d{4}-\d\d-\d\dT\d\d:\d\d$/ : /^\d{4}-\d\d-\d\d$/).test(value))
    return false;
  const when = new Date(value + (time ? ":00Z" : "T00:00:00Z"));
  return (
    Number.isFinite(when.getTime()) &&
    when.toISOString().slice(0, value.length) === value &&
    value >= "1900-01-01" &&
    value < "2200-01-01"
  );
}
export const dateBR = (s: string) =>
  s ? s.slice(0, 10).split("-").reverse().join("/") : "—";
export const dateTime = (s: string) =>
  s ? dateBR(s) + " às " + s.slice(11, 16) : "—";
export function offsetDay(s: string, d: number) {
  const when = new Date(s + "T12:00");
  when.setDate(when.getDate() + d);
  return day(when);
}
export function plusHours(last: string, h: number) {
  if (!Number.isSafeInteger(h) || h < 0 || h > 87600 || !validDate(last, true))
    throw Error("Confira a data da aplicação e a carência em horas.");
  return new Date(Date.parse(last + ":00Z") + h * 3600000)
    .toISOString()
    .slice(0, 16);
}
export const meta = (by: string, date = day()): RecordMeta => ({
  id: id(),
  at: new Date().toISOString(),
  by: by || "Dispositivo local",
  date,
});
export const emptyFarm = (): Farm => ({
  id: id(),
  name: "",
  city: "",
  state: "",
  area: 0,
  animals: [],
  milk: [],
  health: [],
  finance: [],
  assets: [],
  stock: [],
  moves: [],
  events: [],
  tasks: [],
  paddocks: [],
  paddockEvents: [],
  sales: [],
  diets: [],
  audit: [],
});
export const normalized = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
export const sum = <T>(items: T[], fn: (a: T) => number) =>
  round(
    items.reduce((v, x) => v + fn(x), 0),
    6,
  );
export const active = (f: Farm) =>
  f.animals.filter((a) => a.status === "Ativo");
export const dairy = (f: Farm) =>
  active(f).filter(
    (a) => a.category === "Vaca em lactação" && a.sex === "Fêmea",
  );
export const animalName = (f: Farm, animal: string) => {
  let a = f.animals.find((x) => x.id === animal);
  return a ? [a.name, a.tag].filter(Boolean).join(" · ") : "Sem identificação";
};
export function checkAnimal(f: Farm, a: Animal) {
  if (!a.category || !["Macho", "Fêmea"].includes(a.sex))
    throw Error("Selecione a categoria e o sexo do animal.");
  if (a.sex === "Fêmea" && ["Reprodutor", "Bezerro"].includes(a.category))
    throw Error("Confira o sexo e a categoria do animal.");
  if (
    f.animals.some(
      (child) =>
        (child.mother === a.id && a.sex !== "Fêmea") ||
        (child.father === a.id && a.sex !== "Macho"),
    )
  )
    throw Error(
      "A alteração de sexo é incompatível com a genealogia das crias.",
    );
  if (a.sex !== "Fêmea" && f.milk.some((m) => m.animal === a.id))
    throw Error(
      "Este animal tem histórico de ordenha. Revise a identificação.",
    );
  if (!a.tag.trim()) throw Error("Informe o brinco do animal.");
  if (
    f.animals.some(
      (x) => x.id !== a.id && normalized(x.tag) === normalized(a.tag),
    )
  )
    throw Error("Brinco já cadastrado nesta propriedade.");
  if (
    a.sex === "Macho" &&
    [
      "Vaca em lactação",
      "Vaca gestante",
      "Vaca seca",
      "Novilha",
      "Bezerra",
    ].includes(a.category)
  )
    throw Error("Confira o sexo e a categoria do animal.");
  if (a.birth && a.birth > day())
    throw Error("O nascimento não pode estar no futuro.");
  const family = [a.father, a.mother],
    seen = new Set<string>();
  while (family.length) {
    const ref = family.pop();
    if (!ref || seen.has(ref)) continue;
    if (ref === a.id)
      throw Error("O animal não pode ser o próprio ascendente.");
    seen.add(ref);
    const parent = f.animals.find((p) => p.id === ref);
    if (
      !parent ||
      (ref === a.mother && parent.sex !== "Fêmea") ||
      (ref === a.father && parent.sex !== "Macho")
    )
      throw Error("Confira a genealogia na propriedade.");
    family.push(parent.mother, parent.father);
  }
}
export function blocked(f: Farm, animal: string, when: string) {
  return f.health.some(
    (h) =>
      (h.animal === animal ||
        (!h.animal &&
          h.legacyName &&
          f.animals.some((a) => a.id === animal && a.name === h.legacyName))) &&
      h.first <= when &&
      when < h.until,
  );
}
export function milkAllocation(f: Farm, m: Milk) {
  if (m.legacyAvailable !== undefined)
    return {
      legacy: true,
      held: false,
      review: false,
      internal: 0,
      discard: 0,
      available: 0,
    };
  const held = !m.animal || blocked(f, m.animal, m.date);
  // Uma carência retroativa bloqueia o saldo e preserva o consumo já informado para revisão.
  return {
    legacy: false,
    held,
    review: held && m.internal > 0,
    internal: m.internal,
    discard: held ? round(m.liters - m.internal, 3) : m.discard,
    available: held ? 0 : round(m.liters - m.discard - m.internal, 3),
  };
}
export function available(f: Farm, m: Milk) {
  return milkAllocation(f, m).available;
}
export function validateMilk(f: Farm, m: Milk) {
  if (!dairy(f).some((a) => a.id === m.animal))
    throw Error("Selecione uma vaca ativa em lactação.");
  if (!["Manhã", "Tarde", "Noite"].includes(m.shift))
    throw Error("Selecione o turno.");
  if (!validDate(m.date, true) || m.date > nowLocal())
    throw Error("Informe a data e hora de uma ordenha já realizada.");
  if (
    ![m.liters, m.discard, m.internal].every(
      (v) => Number.isFinite(v) && v >= 0,
    ) ||
    !m.liters ||
    round(m.discard + m.internal, 3) > m.liters
  )
    throw Error("Confira o volume produzido, o descarte e o consumo interno.");
  if (m.discard && !m.reason.trim())
    throw Error("Informe o motivo do descarte.");
  if (blocked(f, m.animal, m.date) && m.internal)
    throw Error("Leite em carência não pode ir para consumo interno.");
  if (
    f.milk.some(
      (x) =>
        x.animal === m.animal &&
        x.date.slice(0, 10) === m.date.slice(0, 10) &&
        x.shift === m.shift &&
        x.id !== m.id,
    )
  )
    throw Error("Já existe ordenha deste animal no turno selecionado.");
}
export function balance(f: Farm, stockId: string, until = "9999-12-31") {
  let quantity = 0,
    price = 0;
  for (const m of f.moves
    .filter((x) => x.item === stockId && x.date <= until)
    // No mesmo dia vale a sequência de inclusão. Relógios dos aparelhos podem divergir.
    .sort((a, b) => a.date.localeCompare(b.date))) {
    const next = round(quantity + m.qty, 3);
    if (next < 0)
      throw Error("Estoque insuficiente. Confira o saldo e a data de consumo.");
    if (m.qty > 0) price = (quantity * price + m.qty * m.price) / next;
    quantity = next;
  }
  return { quantity, price };
}
export function move(f: Farm, m: Movement) {
  if (
    !f.stock.some((i) => i.id === m.item) ||
    !Number.isFinite(m.price) ||
    m.price < 0 ||
    !Number.isFinite(m.qty) ||
    !m.qty
  )
    throw Error("Confira o item, a quantidade e o preço.");
  if (f.moves.some((x) => x.id === m.id))
    throw Error("Movimentação já registrada.");
  if (f.moves.some((x) => x.item === m.item && x.date > m.date))
    throw Error(
      "Há movimentações posteriores. Use a data da última movimentação ou faça um ajuste atual.",
    );
  const prev = balance(f, m.item, m.date);
  if (round(prev.quantity + m.qty, 3) < 0)
    throw Error("Estoque insuficiente. Confira o saldo e a quantidade.");
  if (m.qty < 0) m.price = prev.price;
  f.moves.push(m);
}
export const inPeriod = (s: string, start: string, end: string) =>
  s.slice(0, 10) >= start && s.slice(0, 10) <= end;
export function totals(f: Farm, start: string, end: string) {
  const within = (x: RecordMeta) => inPeriod(x.date, start, end);
  const milk = f.milk.filter(within),
    financial = f.finance.filter(within);
  const amount = (t: string) =>
    sum(
      financial.filter((x) => x.type === t),
      (x) => x.amount,
    );
  const bought = sum(
    financial.filter(
      (x) => x.type === "Despesa" && x.ref.startsWith("estoque:"),
    ),
    (x) => x.amount,
  );
  const outputs = f.moves.filter((x) => within(x) && x.qty < 0);
  const stockCost = sum(outputs, (x) => -x.qty * x.price);
  const feedIds = new Set(
    f.stock
      .filter((x) => ["Ingrediente", "Volumoso", "Ração"].includes(x.kind))
      .map((x) => x.id),
  );
  const feedCost = sum(
    outputs.filter((x) => feedIds.has(x.item)),
    (x) => -x.qty * x.price,
  );
  const expense = round(amount("Despesa") - bought + stockCost);
  const cash = sum(
    f.finance.filter(
      (x) =>
        x.paid && inPeriod(x.paid, start, end) && x.type !== "Custo econômico",
    ),
    (x) => (x.type === "Receita" ? x.amount : -x.amount),
  );
  const liters = sum(milk, (x) => x.liters),
    allocations = milk.map((m) => milkAllocation(f, m)),
    saleable = sum(allocations, (x) => x.available);
  const legacy = sum(milk, (x) => x.legacyAvailable ?? 0);
  return {
    liters,
    saleable,
    legacy,
    discard: sum(allocations, (x) => x.discard),
    internal: sum(allocations, (x) => x.internal),
    reviewedInternal: sum(allocations, (x) => (x.review ? x.internal : 0)),
    cash,
    expense,
    stockCost,
    feedCost,
    revenue: amount("Receita"),
    investment: amount("Investimento"),
    economic: amount("Custo econômico"),
    cost: liters > 0 && expense > 0 ? expense / liters : null,
  };
}
export function shortage(f: Farm) {
  const sales = new Map<string, number>();
  for (const s of f.sales)
    sales.set(s.date, (sales.get(s.date) || 0) + s.liters);
  if (!sales.size) return "";
  const milk = f.milk.slice().sort((a, b) => a.date.localeCompare(b.date));
  let index = 0,
    liters = 0;
  for (const date of [...sales.keys()].sort()) {
    while (index < milk.length && milk[index].date.slice(0, 10) <= date)
      liters += available(f, milk[index++]);
    liters = round(liters - sales.get(date)!, 3);
    if (liters < 0) return date;
  }
  return "";
}
export function newData(): Data {
  const f = emptyFarm();
  return { version: 3, revision: 0, owner: "", active: f.id, farms: [f] };
}
export function migrate(raw: string | null): Data {
  const data = newData();
  if (raw === null) return data;
  const old = JSON.parse(raw);
  if (
    !old ||
    !["animals", "milk", "health", "finances", "feed"].every((k) =>
      Array.isArray(old[k]),
    )
  )
    throw Error("O cadastro antigo está incompleto.");
  const f = data.farms[0],
    legacy = () => meta("Versão anterior", "");
  f.name = old.farm || "Propriedade anterior";
  f.legacy = true;
  for (const a of old.animals)
    f.animals.push({
      ...legacy(),
      tag: String(a.tag),
      name: a.name,
      category: a.category,
      breed: a.breed,
      status: a.status,
      sex: a.category === "Reprodutor" ? "Macho" : "Fêmea",
      birth: "",
      origin: "",
      lot: "",
    });
  for (const m of old.milk)
    f.milk.push({
      ...legacy(),
      date: m.date,
      shift: m.shift,
      liters: m.liters,
      discard: 0,
      internal: 0,
      reason: "",
      animal: "",
      batch: "",
      legacyAvailable: m.saleable,
    });
  for (const h of old.health) {
    const matches = f.animals.filter((a) => a.name === h.animal);
    f.health.push({
      ...legacy(),
      kind: "Tratamento",
      drug: h.medicine,
      animal: matches.length === 1 ? matches[0].id : "",
      legacyName: h.animal,
      first: "",
      last: "",
      until: offsetDay(h.until, 1) + "T00:00",
      meatUntil: "",
      notes:
        "Horário e início ausentes na versão anterior. Confirme a liberação com o veterinário.",
      ingredient: "",
      dose: "",
      route: "",
    });
  }
  for (const e of old.finances)
    f.finance.push({
      ...legacy(),
      date: e.date,
      description: e.description,
      category: "Anterior",
      type: e.type,
      amount: e.value,
      paid: e.type === "Custo econômico" ? "" : e.date,
      ref: "",
      due: "",
      party: "",
      method: "",
      center: "",
    });
  for (const s of old.feed) {
    const item = {
      ...legacy(),
      name: s.name,
      kind: "Ingrediente",
      unit: s.unit,
      minimum: 0,
      lot: "",
      expires: "",
    };
    f.stock.push(item);
    if (s.stock > 0)
      move(f, {
        ...legacy(),
        item: item.id,
        qty: s.stock,
        price: s.price,
        kind: "Saldo inicial",
        animal: "",
        lot: "",
        notes: "",
      });
  }
  return data;
}
