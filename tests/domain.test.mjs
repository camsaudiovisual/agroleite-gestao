import assert from "node:assert/strict";
import test from "node:test";
import { submitEntry } from "../src/actions.ts";
import {
  active,
  available,
  balance,
  blocked,
  dairy,
  day,
  migrate,
  newData,
  offsetDay,
  plusHours,
  shortage,
  totals,
} from "../src/domain.ts";
const at = offsetDay(day(), -3);
function start() {
  const data = newData(),
    farm = () => data.farms.find((x) => x.id === data.active);
  function entry(kind, values, opts = {}) {
    const form = new FormData();
    for (const [key, val] of Object.entries(values)) {
      for (const v of Array.isArray(val) ? val : [val]) form.append(key, v);
    }
    const draft = structuredClone(data);
    submitEntry(
      draft.farms.find((x) => x.id === data.active),
      draft,
      { kind, ...opts },
      form,
    );
    Object.assign(data, draft);
  }
  entry("fazenda", {
    "farm-name": "São José",
    city: "Passos",
    state: "MG",
    by: "Ana",
  });
  const cow = (tag) =>
    entry("animal", {
      tag,
      sex: "Fêmea",
      category: "Vaca em lactação",
      name: "Sol",
    });
  cow("12");
  const id = farm().animals[0].id;
  const milk = (time = "08:00", opts = {}) =>
    entry("leite", {
      animal: id,
      time: at + "T" + time,
      shift: "Manhã",
      liters: 10,
      ...opts,
    });
  const drug = () =>
    entry("tratamento", {
      animal: id,
      medicine: "Teste",
      kind: "Tratamento",
      start: at + "T07:00",
      last: at + "T18:00",
      days: 12,
      meat: 48,
    });
  const period = () => totals(farm(), at, day());
  return { data, farm, entry, id, cow, milk, drug, period };
}
test("Brinco é único por fazenda e uma baixa mantém a ficha anterior", () => {
  const { farm, entry, id, cow, milk, period } = start();
  assert.throws(() => cow("12 "), /Brinco/);
  milk();
  entry("baixa", { status: "Vendido", notes: "Venda" }, { animal: id });
  assert.equal(active(farm()).length, 0);
  assert.equal(farm().animals.length, 1);
  assert.equal(period().liters, 10);
  assert.throws(() => milk("18:00", { shift: "Tarde" }), /animal/);
  entry("fazenda", {
    "farm-name": "Lagoa",
    city: "Franca",
    state: "SP",
    by: "Ana",
  });
  cow("12");
  assert.equal(period().liters, 0);
  assert.equal(dairy(farm()).length, 1);
});
test("Descarte e consumo saem da venda e não permitem volumes inválidos ou duplicidade", () => {
  const { farm, milk, period } = start();
  assert.throws(() => milk("08:00", { discard: 3 }), /motivo/);
  assert.throws(
    () => milk("08:00", { internal: 8, discard: 5, reason: "Outro" }),
    /volume/,
  );
  milk("08:00", { internal: "1,2", discard: 2, reason: "Outro" });
  assert.equal(period().saleable, 6.8);
  assert.throws(() => milk("10:00"), /Já existe/);
  assert.equal(farm().milk.length, 1);
});
test("Carência começa na primeira aplicação e termina após a última, com precisão de minuto", () => {
  const { farm, id, drug, milk, period } = start();
  drug();
  const f = farm();
  assert.equal(blocked(f, id, at + "T06:59"), false);
  assert.equal(blocked(f, id, at + "T07:00"), true);
  assert.equal(blocked(f, id, offsetDay(at, 1) + "T05:59"), true);
  assert.equal(blocked(f, id, offsetDay(at, 1) + "T06:00"), false);
  assert.equal(f.health[0].meatUntil, offsetDay(at, 2) + "T18:00");
  milk();
  assert.equal(period().saleable, 0);
  assert.equal(farm().milk[0].discard, 10);
  assert.throws(() => plusHours(at + "T12:00", -1));
});
test("Carência retroativa reclassifica a ordenha e sinaliza entrega anterior inconsistente", () => {
  const { farm, milk, entry, drug, period } = start();
  milk();
  entry("venda", { party: "Cooperativa", date: at, liters: 8, price: 2.5 });
  assert.equal(period().revenue, 20);
  assert.throws(
    () =>
      entry("venda", { party: "Cooperativa", date: at, liters: 3, price: 2.5 }),
    /saldo/,
  );
  drug();
  assert.equal(available(farm(), farm().milk[0]), 0);
  assert.equal(shortage(farm()), at);
  assert.throws(
    () =>
      entry("venda", {
        party: "Cooperativa",
        date: day(),
        liters: 1,
        price: 2.5,
      }),
    /histórico/,
  );
});
test("Ordenha por lote é atômica e identifica os animais", () => {
  const { farm, cow, entry, period } = start();
  cow("13");
  const batch = farm().animals.map((a) => a.id),
    base = {
      time: at + "T07:00",
      shift: "Manhã",
      group: 1,
      batch,
      ["liters-" + batch[0]]: 10,
    };
  assert.throws(() => entry("leite", base));
  assert.equal(farm().milk.length, 0);
  entry("leite", { ...base, ["liters-" + batch[1]]: 11 });
  assert.equal(period().liters, 21);
  assert.equal(new Set(farm().milk.map((m) => m.batch)).size, 1);
  assert.deepEqual(
    farm().milk.map((m) => m.animal),
    batch,
  );
});
test("Compra única e consumo ponderado, sem saldo negativo nem alteração da dieta", () => {
  const { farm, entry, period, milk } = start();
  milk();
  entry("insumo", {
    name: "Milho",
    kind: "Ingrediente",
    unit: "kg",
    qty: 20,
    price: 1,
    date: at,
  });
  const feed = farm().stock[0].id;
  entry("dieta", {
    name: "Matriz",
    group: "Lote 1",
    ["item-" + feed]: 5,
    date: at,
  });
  entry("movimento", { feed, kind: "Compra", qty: 20, price: 3, date: at });
  assert.equal(farm().finance.length, 1);
  assert.equal(period().cash, -60);
  assert.equal(period().expense, 0);
  assert.equal(balance(farm(), feed).price, 2);
  assert.equal(farm().diets[0].items[0].unitCost, 1);
  entry("movimento", { feed, kind: "Consumo", qty: 10, date: at });
  assert.equal(period().cost, 2);
  assert.equal(period().feedCost, 20);
  assert.throws(
    () => entry("movimento", { feed, kind: "Perda", qty: 31 }),
    /insuficiente/,
  );
  assert.equal(balance(farm(), feed).quantity, 30);
});
test("Caixa considera liquidação e investimento, custo operacional ignora imobilizado", () => {
  const { farm, milk, entry, period } = start();
  milk();
  const pay = (ftype, value, pending = "") =>
    entry("dinheiro", {
      ftype,
      value,
      date: at,
      category: "Operação",
      description: "Teste",
      pending,
    });
  pay("Despesa", 20, "on");
  pay("Investimento", 500);
  pay("Custo econômico", 35);
  assert.equal(period().cash, -500);
  assert.equal(period().cost, 2);
  const item = farm().finance[0].id;
  entry("quitar", { date: day(), method: "Pix" }, { item });
  assert.equal(totals(farm(), day(), day()).cash, -20);
  assert.throws(() => entry("quitar", { date: day() }, { item }));
  entry(
    "correcao",
    { value: "18,10", notes: "Valor da nota fiscal" },
    { item },
  );
  assert.equal(period().expense, 18.1);
  assert.match(farm().audit.at(-1).text, /nota fiscal/);
});
test("Importação antiga preserva dados e não libera ordenha sem animal identificado", () => {
  const d = migrate(
    JSON.stringify({
      farm: "Vale",
      animals: [],
      health: [],
      feed: [],
      finances: [],
      milk: [{ date: at, liters: 10, saleable: 8, shift: "Manhã" }],
    }),
  );
  const t = totals(d.farms[0], at, day());
  assert.equal(t.legacy, 8);
  assert.equal(t.liters, 10);
  assert.equal(t.saleable, 0);
  assert.throws(() => migrate("{}"));
});
test("Alteração não pode transformar mãe ou vaca com ordenha em reprodutor", () => {
  const x = start(),
    y = start();
  x.entry("animal", {
    tag: "13",
    mother: x.id,
    sex: "Fêmea",
    category: "Bezerra",
  });
  y.milk();
  for (const c of [x, y]) {
    assert.throws(
      () =>
        c.entry(
          "cadastro",
          {
            tag: "12",
            sex: "Macho",
            category: "Reprodutor",
            notes: "correção",
          },
          { animal: c.id },
        ),
      /genealogia|ordenha/,
    );
    assert.equal(c.farm().animals[0].sex, "Fêmea");
  }
});
test("Relógio atrasado entre compra e consumo do mesmo dia não inverte a ordem do estoque", () => {
  const { entry, farm } = start();
  entry("insumo", { name: "Milho", kind: "Ingrediente", unit: "kg", date: at });
  const feed = farm().stock[0].id;
  entry("movimento", { kind: "Compra", price: 2, qty: 10, date: at, feed });
  entry("movimento", { kind: "Consumo", qty: 10, date: at, feed });
  const f = farm();
  f.moves[1].at = new Date(Date.parse(f.moves[0].at) - 10).toISOString();
  assert.equal(balance(f, feed).quantity, 0);
});
test("Bezerra não pode ser convertida em vaca em lactação via evento", () => {
  const { entry, farm } = start();
  entry("animal", { sex: "Fêmea", category: "Bezerra", tag: "17" });
  const calf = farm().animals[1].id;
  assert.throws(
    () => entry("evento", { animal: calf, kind: "Início de lactação" }),
    /categoria/,
  );
});
