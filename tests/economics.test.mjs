import test from "node:test";
import assert from "node:assert/strict";
import { newData, meta, day, offsetDay, round } from "../src/domain.ts";
import {
  economics,
  costHistory,
  assetExpense,
  cashEntries,
  maturity,
  scenario,
} from "../src/economics.ts";
import { makeReport } from "../src/reports.ts";
import { saveEntry } from "../src/commands.ts";
const start = "2025-01-01",
  end = "2025-12-31";
const asset = {
  ...meta("Bia", start),
  name: "Tanque",
  kind: "Equipamento",
  months: 12,
  acquisition: 1300,
  residual: 100,
  rate: 10,
  investment: "",
  animal: "",
  retired: "",
  reason: "",
};
function fixture() {
  const d = newData(),
    f = d.farms[0];
  d.owner = "Bia";
  f.name = "Barra";
  function add(kind, values, opts = {}) {
    const form = new FormData();
    for (const [k, v] of Object.entries({ date: start, ...values }))
      form.set(k, v);
    return saveEntry(f, d, { kind, ...opts }, form);
  }
  const book = (ftype, value, category = "Serviço") =>
    add("dinheiro", { ftype, value, category, description: category });
  return { f, d, add, book };
}
test("Depreciação linear fecha em centavos, respeita último dia de fevereiro e baixa", () => {
  assert.equal(maturity("2024-02-29", 12), "2025-02-28");
  assert.equal(maturity("2024-01-31", 1), "2024-02-29");
  const full = assetExpense(asset, start, "2026-03-01");
  assert.equal(full.days, 365);
  assert.equal(full.depreciation, 1200);
  assert.equal(full.factor, 70);
  let cents = 0;
  for (let i = 0; i < 365; i++) {
    const when = offsetDay(start, i);
    cents += Math.round(assetExpense(asset, when, when).depreciation * 100);
  }
  assert.equal(cents, 120000);
  assert.equal(
    assetExpense({ ...asset, retired: "2025-02-01" }, start, end).days,
    31,
  );
  assert.equal(assetExpense(asset, "2024-01-01", "2024-11-30").days, 0);
  assert.equal(assetExpense(asset, "2026-01-01", "2026-01-15").depreciation, 0);
  const inverted = assetExpense(asset, "2025-06-10", "2025-06-01");
  assert.equal(inverted.days, 0);
  assert.equal(inverted.depreciation, 0);
  assert.equal(inverted.factor, 0);
});
test("Competência, investimento, trabalho e fatores entram uma vez e fecham com os indicadores", () => {
  const { add, book, f } = fixture();
  book("Investimento", 1300);
  const investment = f.finance[0].id;
  const data = {
    kind: "Equipamento",
    name: "Tanque",
    investment,
    residual: 100,
    rate: 10,
    months: 12,
  };
  add("ativo", data);
  assert.throws(() => add("ativo", data), /vinculado/);
  assert.throws(
    () =>
      add("correcao", { value: 2500, notes: "Rever" }, { item: investment }),
    /vinculado/,
  );
  book("Custo econômico", 100, "Mão de obra familiar");
  book("Custo econômico", 25, "Remuneração da terra");
  book("Despesa", 50, "Energia");
  book("Receita", 2000, "Leite");
  add("insumo", { kind: "Ração", name: "Milho", unit: "kg" });
  const feed = f.stock[0].id;
  add("movimento", { kind: "Compra", feed, qty: 100, price: 2 });
  add("movimento", { kind: "Consumo", feed, qty: 15 });
  f.milk.push({
    ...meta("Bia", start),
    animal: "a",
    liters: 1000,
    discard: 90,
    internal: 10,
  });
  f.sales.push(
    { ...meta("Bia", start), liters: 200, price: 2 },
    { ...meta("Bia", start), liters: 600, price: 3 },
  );
  const t = economics(f, start, end);
  assert.equal(t.cash, 450);
  assert.equal(t.coe, 80);
  assert.equal(t.cot, 1380);
  assert.equal(t.total, 1475);
  assert.equal(t.gross, 1920);
  assert.equal(t.net, 620);
  assert.equal(t.profit, 525);
  assert.equal(t.feedingPerLiter, 0.03);
  assert.equal(t.totalPerLiter, 1.475);
  assert.equal(t.minimum, 1475 / 900);
  assert.equal(t.price, 2.75);
  assert.equal(t.breakEven, 1475 / 2.75);
  const saved = JSON.stringify(f);
  const simulated = scenario(f, start, end, {
    price: 3,
    quantity: 900,
    feedPercent: 10,
    item: feed,
  });
  assert.equal(simulated.profit, 1222);
  assert.equal(JSON.stringify(f), saved);
  assert.throws(() =>
    scenario(f, start, end, { price: 3, quantity: 900, feedPercent: -101 }),
  );
  assert.equal(
    makeReport(f, { kind: "custos", start, end }, true)
      .sections.find((s) => s.name === "Resumo de custos")
      .rows.find((r) => r[0] === "Custo total")[1],
    1475,
  );
});
test("Sem venda ou produção faltam bases para divisão. Bem sem desembolso não cria despesa", () => {
  const { add, f } = fixture();
  for (const bad of [
    { value: 99 },
    { months: 0 },
    { months: 1.5 },
    { months: 1201 },
    { rate: 101 },
    { investment: "outra" },
    { kind: "Animal produtivo" },
  ])
    assert.throws(() => add("ativo", { ...asset, value: 1300, ...bad }));
  add("ativo", { ...asset, value: 1300 });
  add(
    "encerrarAtivo",
    { date: "2025-05-01", notes: "Venda" },
    { item: f.assets[0].id },
  );
  const t = economics(f, start, end);
  assert.equal(t.cash, 0);
  assert.equal(t.coe, 0);
  assert.equal(t.depreciation, round((1200 * 120) / 365));
  assert.equal(t.minimum, null);
  assert.equal(t.breakEven, null);
  assert.equal(t.totalPerLiter, null);
  assert.ok(
    makeReport(
      f,
      { kind: "custos", start: "2025-02-01", end: "2025-02-28" },
      true,
    ).sections.length,
  );
  assert.equal(economics(f, "2025-05-01", end).hasData, false);
});
test("Relatórios mantêm liquidação de outra competência", () => {
  const { add, f } = fixture();
  add("dinheiro", {
    category: "Energia",
    description: "Fatura",
    ftype: "Despesa",
    pending: "on",
    value: 125,
  });
  add("quitar", { date: day(), method: "Pix" }, { item: f.finance[0].id });
  const summary = economics(f, day(), day());
  assert.equal(summary.coe, 0);
  assert.equal(summary.cash, -125);
  assert.equal(summary.hasEconomicData, false);
  assert.equal(summary.hasData, true);
  assert.equal(cashEntries(f.finance, day(), day()).length, 1);
  assert.equal(
    makeReport(
      f,
      { kind: "custos", start: day(), end: day() },
      true,
    ).sections[0].rows.find((row) => row[0] === "Fluxo de caixa")[1],
    -125,
  );
});
test("Evolução mensal e anual respeita competência, liquidação e recortes parciais", () => {
  const { add, f } = fixture();
  add("dinheiro", {
    category: "Serviço",
    description: "Bomba",
    ftype: "Despesa",
    pending: "on",
    value: 99,
  });
  add(
    "quitar",
    { date: "2025-02-15", method: "Pix" },
    { item: f.finance[0].id },
  );
  add("ativo", { ...asset, value: 1300 });
  const months = costHistory(f, start, end);
  assert.equal(months.length, 12);
  assert.equal(months[0].cash, 0);
  assert.equal(months[1].cash, -99);
  assert.equal(months[1].coe, 0);
  assert.equal(round(months.reduce((s, t) => s + t.total, 0)), 1369);
  const years = costHistory(f, "2025-01-15", "2026-02-10", true);
  assert.equal(years.length, 1);
  assert.equal(years[0].from, "2025-01-15");
  assert.equal(years[0].total, economics(f, "2025-01-15", end).total);
  assert.equal(years[0].cash, -99);
  assert.equal(years[0].coe, 0);
});
test("Composição do COE ignora custo zero e unifica categorias normalizadas", () => {
  const { add, book, f } = fixture();
  add("insumo", { kind: "Ração", name: "Farelo", unit: "kg" });
  const feed = f.stock[0].id;
  add("movimento", { kind: "Entrada", feed, qty: 20, price: 0 });
  add("movimento", { kind: "Consumo", feed, qty: 5 });
  assert.equal(economics(f, start, end).breakdown.length, 0);
  assert.equal(economics(f, start, end).hasEconomicData, false);
  book("Despesa", 40, "ração");
  book("Despesa", 60, "Ração");
  const t = economics(f, start, end);
  assert.equal(t.breakdown.length, 1);
  assert.equal(t.breakdown[0].cost, 100);
  assert.equal(t.breakdown[0].share, 100);
});
test("Encerramento retroativo, validação de animal produtivo, baixa e coluna no relatório", () => {
  const { add, f } = fixture();
  add("animal", {
    tag: "22",
    name: "Estrela",
    sex: "Fêmea",
    category: "Vaca em lactação",
    birth: "2024-03-01",
    acquired: "2024-06-01",
  });
  const animal = f.animals[0].id;
  assert.throws(
    () =>
      add("ativo", {
        ...asset,
        date: "2024-05-15",
        kind: "Animal produtivo",
        animal,
        value: 2000,
      }),
    /nascimento|aquisição/,
  );
  add("ativo", {
    ...asset,
    date: "2025-01-01",
    kind: "Animal produtivo",
    animal,
    value: 2000,
    months: 12,
  });
  const id = f.assets[0].id;
  assert.throws(
    () =>
      add("encerrarAtivo", { date: "2026-01-01", notes: "Fim" }, { item: id }),
    /data de encerramento/,
  );
  assert.throws(
    () => add("encerrarAtivo", { date: "2025-06-01", notes: "" }, { item: id }),
    /obrigatórios/,
  );
  assert.equal(f.assets[0].retired, "");
  add(
    "encerrarAtivo",
    { date: "2025-06-01", notes: "Secagem definitiva" },
    { item: id },
  );
  assert.throws(
    () =>
      add(
        "baixa",
        { date: "2024-12-15", status: "Vendido", notes: "Retroativa" },
        { animal },
      ),
    /antecede/,
  );
  assert.throws(
    () =>
      add("baixa", { date: "2025-03-01", status: "Vendido", notes: "" }, { animal }),
    /obrigatórios/,
  );
  assert.equal(f.assets[0].retired, "2025-06-01");
  add(
    "baixa",
    { date: "2025-03-01", status: "Vendido", notes: "Venda retroativa" },
    { animal },
  );
  assert.equal(f.assets[0].retired, "2025-03-01");
  assert.equal(f.assets[0].reason, "Venda retroativa");
  const report = makeReport(f, { kind: "custos", start, end }, true);
  const assetsSection = report.sections.find((s) => s.name === "Bens em uso");
  assert.ok(assetsSection.headers.includes("Encerramento"));
  const col = assetsSection.headers.indexOf("Encerramento");
  assert.equal(assetsSection.rows[0][col], "01/03/2025 · Venda retroativa");

  add("animal", {
    tag: "23",
    name: "Aurora",
    sex: "Fêmea",
    category: "Vaca em lactação",
    birth: "2020-01-01",
  });
  const animal2 = f.animals[1].id;
  add("ativo", {
    ...asset,
    date: "2024-01-01",
    kind: "Animal produtivo",
    animal: animal2,
    value: 1500,
    months: 12,
  });
  add(
    "baixa",
    { date: "2025-06-01", status: "Descartado", notes: "Após vida útil" },
    { animal: animal2 },
  );
  assert.equal(f.assets[1].retired, "");
});
