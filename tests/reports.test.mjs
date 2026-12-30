import assert from "node:assert/strict";
import test from "node:test";
import { alerts } from "../src/context.ts";
import { demo } from "../src/demo.ts";
import { day, offsetDay, meta, round, totals } from "../src/domain.ts";
import { reports, makeReport } from "../src/reports.ts";
import { excelFile, pdfFile } from "../src/reportFiles.ts";

const end = day(),
  start = offsetDay(end, -14);
const selection = (kind, filters = {}) => ({ kind, start, end, ...filters });
function farm() {
  const f = demo().farms[0];
  f.events.push({
    ...meta("Ana"),
    animal: f.animals[0].id,
    kind: "Cio",
    notes: "Observação",
  });
  f.sales.push({
    ...meta("Ana"),
    customer: "Cooperativa",
    liters: 40,
    price: 2.53,
  });
  f.diets.push({
    ...meta("Ana"),
    name: "Dieta 1",
    group: "Lote 1",
    items: [{ item: f.stock[0].id, quantity: 10, unitCost: 0.32 }],
  });
  return f;
}

test("Cada relatório com dados gera um PDF e um XLSX com colunas coerentes", async () => {
  const f = farm();
  for (const kind of Object.keys(reports)) {
    const r = makeReport(
      f,
      selection(kind, kind === "ficha" ? { animal: f.animals[0].id } : {}),
      true,
    );
    assert.ok(r.sections.length, kind);
    for (const section of r.sections) {
      assert.ok(section.name.length <= 31);
      assert.ok(
        section.rows.every((row) => row.length === section.headers.length),
        section.name,
      );
    }
    const excel = await excelFile(r);
    assert.equal(await excel.slice(0, 2).text(), "PK");
    assert.match(excel.type, /spreadsheetml/);
    assert.equal(await pdfFile(r).slice(0, 5).text(), "%PDF-");
  }
});
test("Perfil sem acesso financeiro não exporta custos, valores de compras, entregas ou da dieta", () => {
  const f = farm();
  f.animals[0].price = 555555;
  f.moves[1].price = 11111;
  f.diets[0].items[0].unitCost = 44444;
  for (const kind of ["financeiro", "vendas", "custos"])
    assert.throws(() => makeReport(f, selection(kind), false), /perfil/);
  for (const kind of [
    "ficha",
    "rebanho",
    "estoque",
    "volumosos",
    "alimentacao",
  ]) {
    const r = makeReport(
      f,
      selection(kind, kind === "ficha" ? { animal: f.animals[0].id } : {}),
      false,
    );
    assert.doesNotMatch(
      JSON.stringify(r),
      /555555|44444|11111|R\$|Cooperativa/,
    );
  }
});
test("Filtros respeitam animal, categoria atual, período e propriedade sem ratear a fazenda", () => {
  const f = farm(),
    other = farm();
  const r = makeReport(
    f,
    selection("producao", {
      category: "Vaca em lactação",
      animal: f.animals[1].id,
      start: end,
    }),
    true,
  );
  assert.equal(r.sections[1].rows.length, 1);
  assert.equal(r.sections[1].rows[0][3], 31.2);
  assert.doesNotMatch(JSON.stringify(r), /Jasmim/);
  assert.equal(
    makeReport(f, selection("producao", { category: "Novilha" }), true).sections
      .length,
    0,
  );
  assert.throws(
    () =>
      makeReport(f, selection("ficha", { animal: other.animals[0].id }), true),
    /animal/,
  );
  assert.throws(() => makeReport(f, selection("ficha"), true), /animal/);
  assert.throws(
    () => makeReport(f, selection("custos", { center: "Geral" }), true),
    /filtros/,
  );
  assert.throws(
    () => makeReport(f, selection("producao", { start: "2026-02-30" }), true),
    /datas/,
  );
});
test("Saldos anteriores e liquidações respeitam o período e o centro de custo", () => {
  const f = farm();
  const stock = makeReport(f, selection("volumosos", { start: end }), true);
  assert.deepEqual(stock.sections[0].rows[0].slice(3, 7), [350, 0, 80, 270]);
  f.finance[0].date = start;
  f.finance[0].center = "Ordenha";
  const cash = makeReport(
    f,
    selection("financeiro", { start: end, center: "Ordenha" }),
    true,
  );
  assert.deepEqual(
    cash.sections.map((s) => s.name),
    ["Fluxo de caixa"],
  );
  assert.equal(cash.sections[0].rows[0].at(-1), 175.5);
});
test("Carência retroativa preserva uso interno declarado e separa o volume restante bloqueado", () => {
  const f = farm(),
    m = f.milk.at(-1);
  m.internal = 2;
  m.reason = "Amostra";
  m.discard = 1;
  f.health[0].animal = m.animal;
  const r = makeReport(
    f,
    selection("producao", { start: end, animal: m.animal }),
    true,
  );
  const row = r.sections[1].rows[0];
  assert.deepEqual(row.slice(3, 7), [31.2, 29.2, 2, 0]);
  assert.match(row[7], /revisar/i);
  const result = totals(f, end, end);
  assert.equal(result.internal, 2);
  assert.equal(result.reviewedInternal, 2);
  assert.equal(
    round(result.discard + result.internal + result.saleable, 3),
    result.liters,
  );
  assert.match(row[7], /Amostra/);
  assert.equal(m.discard, 1);
  assert.equal(
    alerts(f).find((a) => a.id === "revisar-uso-" + m.id)?.page,
    "ordenha",
  );
});
