import test from "node:test";
import assert from "node:assert/strict";
import jsQR from "jsqr";
import { setup } from "./helpers.mjs";
import { initialize, saveEntry } from "../src/commands.ts";
import { synchronize } from "../src/sync.ts";
import { newData, day, offsetDay } from "../src/domain.ts";
import { cowReproduction, reproductionSummary } from "../src/reproduction.ts";
import { forageSummary, pastureSummary } from "../src/pasture.ts";
import { alerts } from "../src/context.ts";
import { buildCalendarIcs } from "../src/notifications.ts";
import {
  animalQrPayload,
  encodeQrMatrix,
  parseScannedAnimalCode,
  qrSvgMarkup,
} from "../src/qrcode.ts";
import { dietReport, dietSummaryText } from "../src/dietExport.ts";
import { excelFile, pdfFile } from "../src/reportFiles.ts";

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const TINY_PDF =
  "data:application/pdf;base64,JVBERi0xLjAKMSAwIG9iago8PC9UeXBlL0NhdGFsb2c+PgplbmRvYmoKdHJhaWxlcgo8PC9Sb290IDEgMCBSPj4KJSVFT0Y=";

function form(fields) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, String(v));
  return fd;
}

test("Reprodução calcula previsão de parto, IEP, período de serviço, secagem e alertas", () => {
  const data = newData();
  const f = data.farms[0];
  const today = day();
  saveEntry(f, data, { kind: "fazenda" }, form({ "farm-name": "Boa Vista", city: "Patos", state: "MG" }));
  saveEntry(
    f,
    data,
    { kind: "animal" },
    form({ tag: "101", name: "Mimosa", sex: "Fêmea", category: "Vaca em lactação", date: offsetDay(today, -900) }),
  );
  saveEntry(
    f,
    data,
    { kind: "animal" },
    form({ tag: "102", name: "Bonita", sex: "Fêmea", category: "Vaca em lactação", date: offsetDay(today, -400) }),
  );
  const [mimosa, bonita] = f.animals;

  // Ciclo completo de Mimosa: Parto 1 (-750d) -> Inseminação (-660d, PS=90d) -> Parto 2 (-380d, IEP=370d) -> Inseminação (-273d, PS=107d) -> Diagnóstico positivo (-220d) => parto previsto em +10d
  saveEntry(f, data, { kind: "evento", animal: mimosa.id }, form({ kind: "Parto", date: offsetDay(today, -750) }));
  saveEntry(f, data, { kind: "evento", animal: mimosa.id }, form({ kind: "Inseminação", date: offsetDay(today, -660) }));
  saveEntry(f, data, { kind: "evento", animal: mimosa.id }, form({ kind: "Parto", date: offsetDay(today, -380) }));
  saveEntry(f, data, { kind: "evento", animal: mimosa.id }, form({ kind: "Inseminação", date: offsetDay(today, -273) }));
  saveEntry(f, data, { kind: "evento", animal: mimosa.id }, form({ kind: "Diagnóstico de gestação", notes: "Positivo", date: offsetDay(today, -220) }));

  // Bonita: Inseminação há 38 dias sem diagnóstico => alerta de diagnóstico pendente
  saveEntry(f, data, { kind: "evento", animal: bonita.id }, form({ kind: "Inseminação", date: offsetDay(today, -38) }));

  const mStats = cowReproduction(f, mimosa.id, today);
  assert.deepEqual(mStats.calvingIntervals, [370]);
  assert.equal(mStats.averageInterval, 370);
  assert.deepEqual(mStats.servicePeriods, [90, 107]);
  assert.equal(mStats.averageService, 98.5);
  assert.equal(mStats.expectedCalving?.expected, offsetDay(today, 10));
  assert.equal(mStats.expectedCalving?.confirmed, true);

  const summary = reproductionSummary(f, today);
  assert.equal(summary.diagnoses.length, 1);
  assert.equal(summary.diagnoses[0].animal, bonita.id);
  assert.equal(summary.calvings.length, 2);

  const alertIds = alerts(f, today + "T12:00", true).map((a) => a.id);
  assert.ok(alertIds.includes("parto-" + mimosa.id));
  assert.ok(alertIds.includes("secagem-" + mimosa.id));
  assert.ok(alertIds.includes("diag-" + bonita.id));
});

test("Silos/volumosos calculam autonomia, perdas e rotação de pastagens sincroniza no D1", async (t) => {
  const { login, db } = setup(t);
  const owner = await login("carlos");
  const emp = await login("pedro");
  const data = newData();
  initialize(data);
  data.owner = owner.user.nome;
  const farm = () => data.farms.find((x) => x.id === data.active);
  const today = day();

  const send = async (path, payload) => {
    const res = await owner.request(path, payload);
    const body = await res.json();
    assert.ok(res.ok, path + " " + res.status + " " + JSON.stringify(body));
    return body;
  };
  const add = (kind, fields, opts = {}) =>
    saveEntry(farm(), data, { kind, ...opts }, form(fields));

  add("fazenda", { "farm-name": "Fazenda Verde", city: "Castro", state: "PR", area: 40 });
  add("insumo", {
    name: "Silagem de milho",
    kind: "Volumoso",
    unit: "kg",
    qty: 1000,
    price: 0.35,
    minimum: 200,
    lot: "Silo A",
    location: "Trincheira Leste",
    quality: "Boa",
    date: offsetDay(today, -10),
  });
  const siloId = farm().stock[0].id;
  add("movimento", { feed: siloId, kind: "Perda", qty: 50, notes: "Vedação", date: offsetDay(today, -5) });
  add("movimento", { feed: siloId, kind: "Consumo", qty: 700, lot: "Lote 1", date: offsetDay(today, -1) });
  add("silo", { location: "Trincheira Principal", quality: "Ótima", minimum: 300 }, { item: siloId });

  add("piquete", { name: "Piquete Norte", area: 2, grass: "Mombaça", limit: 4, restDays: 28, date: offsetDay(today, -20) });
  add("piquete", { name: "Piquete Sul", area: 3, grass: "Tifton 85", limit: 4, restDays: 25, date: offsetDay(today, -20) });
  const [p1, p2] = farm().paddocks;

  add("piqueteManejo", { paddock: p1.id, kind: "Entrada", lot: "Lote 1", headCount: 16, date: offsetDay(today, -9) });
  add("piqueteManejo", { paddock: p2.id, kind: "Saída", lot: "Lote 1", headCount: 16, date: offsetDay(today, -10) });
  add("piqueteManejo", { paddock: p2.id, kind: "Adubação", product: "Ureia 45%", dose: "140 kg/ha", date: offsetDay(today, -8) });

  const synced = await synchronize(data, send);
  assert.equal(synced.cloud.pending.length, 0);
  const f = synced.farms[0];
  assert.equal(f.stock[0].location, "Trincheira Principal");
  assert.equal(f.stock[0].quality, "Ótima");
  assert.equal(f.paddocks[0].restDays, 28);
  assert.equal(f.paddockEvents.length, 3);

  const forages = forageSummary(f, today);
  assert.equal(forages.length, 1);
  assert.equal(forages[0].quantity, 250);
  assert.equal(forages[0].losses, 50);
  assert.equal(forages[0].lossPercent, 5);
  assert.equal(forages[0].autonomyDays, 2.5); // 250 / (700/7) = 2.5 dias
  assert.equal(forages[0].status, "critico");

  const pasture = pastureSummary(f, today);
  assert.equal(pasture.occupied, 1);
  assert.equal(pasture.resting, 1);
  const r1 = pasture.items.find((i) => i.paddock.id === p1.id);
  const r2 = pasture.items.find((i) => i.paddock.id === p2.id);
  assert.equal(r1.occupiedDays, 9);
  assert.equal(r1.stockingRate, 8);
  assert.equal(r2.state, "descanso");
  assert.equal(r2.restDays, 10);
  assert.equal(r2.lastFertilization.product, "Ureia 45%");

  const alertIds = alerts(f, today + "T12:00", true).map((a) => a.id);
  assert.ok(alertIds.includes("forage-" + siloId));
  assert.ok(alertIds.includes("paddock-" + p1.id));

  // Funcionário pode registrar manejo de piquete no servidor
  db.prepare("INSERT INTO memberships(farm_id,user_id,role) VALUES(?,?,'employee')").run(f.id, emp.user.id);
  const empCmd = saveEntry(
    structuredClone(f),
    structuredClone(synced),
    { kind: "piqueteManejo" },
    form({ paddock: p1.id, kind: "Saída", lot: "Lote 1", headCount: 16, date: today }),
    emp.user.nome,
  );
  const empRes = await emp.request("sincronizar", empCmd);
  assert.equal(empRes.status, 201);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});

test("Comprovantes em vendas, compras e despesas sincronizam no D1 e ficam ocultos de perfis sem acesso financeiro", async (t) => {
  const { login, db } = setup(t);
  const owner = await login("marina");
  const emp = await login("joao");
  const data = newData();
  initialize(data);
  data.owner = owner.user.nome;
  const farm = () => data.farms.find((x) => x.id === data.active);
  const today = day();
  const yesterday = offsetDay(today, -1);

  const send = async (path, payload) => {
    const res = await owner.request(path, payload);
    const body = await res.json();
    assert.ok(res.ok, path + " " + res.status + " " + JSON.stringify(body));
    return body;
  };
  const add = (kind, fields, opts = {}) =>
    saveEntry(farm(), data, { kind, ...opts }, form(fields));

  add("fazenda", { "farm-name": "Sítio Leiteiro", city: "Passos", state: "MG" });
  add("animal", { tag: "01", name: "Estrela", sex: "Fêmea", category: "Vaca em lactação" });
  const cowId = farm().animals[0].id;
  add("leite", { animal: cowId, shift: "Manhã", time: yesterday + "T06:30", liters: 25 });
  add("venda", {
    party: "Laticínio Serra",
    liters: 20,
    price: 2.6,
    date: yesterday,
    receipt: TINY_PDF,
    receiptName: "nota-leite.pdf",
  });
  add("insumo", { name: "Ração 22%", kind: "Ração", unit: "kg", date: yesterday });
  const feedId = farm().stock[0].id;
  add("movimento", {
    feed: feedId,
    kind: "Compra",
    qty: 100,
    price: 2.1,
    party: "AgroLoja",
    date: yesterday,
    receipt: TINY_PNG,
    receiptName: "cupom-racao.png",
  });
  add("dinheiro", {
    ftype: "Despesa",
    category: "Energia",
    description: "Conta de luz",
    value: "310.50",
    pending: "on",
    due: offsetDay(today, 2),
    date: yesterday,
  });
  const billId = farm().finance.find((e) => e.description === "Conta de luz").id;
  add("anexo", { targetType: "entry", receipt: TINY_PNG, receiptName: "boleto-luz.png", date: today }, { item: billId });

  const synced = await synchronize(data, send);
  assert.equal(synced.cloud.pending.length, 0);
  const f = synced.farms[0];
  assert.equal(f.sales[0].receipt, TINY_PDF);
  assert.equal(f.sales[0].receiptName, "nota-leite.pdf");
  assert.equal(f.finance.find((e) => e.ref.startsWith("estoque:")).receipt, TINY_PNG);
  assert.equal(f.finance.find((e) => e.id === billId).receiptName, "boleto-luz.png");

  // Conta vencendo em 2 dias aparece em alertas financeiros
  const dueAlerts = alerts(f, today + "T10:00", true).filter((a) => a.category === "financeiro");
  assert.equal(dueAlerts.length, 1);

  // Funcionário não recebe comprovantes financeiros nem de vendas
  db.prepare("INSERT INTO memberships(farm_id,user_id,role) VALUES(?,?,'employee')").run(f.id, emp.user.id);
  const empSnap = await (await emp.request("fazendas/" + f.id + "?desde=0")).json();
  assert.equal(empSnap.farm.finance.length, 0);
  assert.equal(empSnap.farm.sales.length, 0);
  assert.ok(!JSON.stringify(empSnap.farm).includes("boleto-luz.png"));
  assert.ok(!JSON.stringify(empSnap.farm).includes("nota-leite.pdf"));

  // Rejeita MIME inválido em comprovante
  assert.throws(
    () =>
      add("anexo", {
        targetType: "entry",
        receipt: "data:text/html;base64,PGgxPnhzczwvaDE+",
        receiptName: "x.html",
        date: today,
      }, { item: billId }),
    /Confira|Comprovante/,
  );
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});

test("QR Code gerado decodifica com jsQR e calendário .ics respeita permissão financeira", async () => {
  const payload = animalQrPayload("0421");
  const matrix = encodeQrMatrix(payload);
  const n = matrix.length;
  const quiet = 4;
  const scale = 4;
  const dim = (n + quiet * 2) * scale;
  const rgba = new Uint8ClampedArray(dim * dim * 4).fill(255);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!matrix[r][c]) continue;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const px = ((r + quiet) * scale + dy) * dim + ((c + quiet) * scale + dx);
          rgba[px * 4] = 0;
          rgba[px * 4 + 1] = 0;
          rgba[px * 4 + 2] = 0;
          rgba[px * 4 + 3] = 255;
        }
      }
    }
  }
  const decoded = jsQR(rgba, dim, dim);
  assert.ok(decoded, "jsQR deve decodificar a matriz gerada");
  assert.equal(decoded.data, payload);
  assert.equal(parseScannedAnimalCode(decoded.data), "0421");
  assert.equal(parseScannedAnimalCode("https://agroleite-gestao.pages.dev/painel?brinco=0387"), "0387");
  assert.ok(qrSvgMarkup(payload).startsWith("<svg"));

  // Calendário .ics e exportação individual de dieta (PDF + Excel + texto)
  const data = newData();
  const f = data.farms[0];
  const today = day();
  saveEntry(f, data, { kind: "fazenda" }, form({ "farm-name": "Estância Sul", city: "Lages", state: "SC" }));
  saveEntry(f, data, { kind: "insumo" }, form({ name: "Milho", kind: "Ingrediente", unit: "kg", qty: 500, price: 1.5, date: today }));
  const corn = f.stock[0].id;
  saveEntry(f, data, { kind: "dieta" }, form({ name: "Pós-parto", group: "Lote 1", ["item-" + corn]: 6, date: today }));
  saveEntry(f, data, { kind: "tarefa" }, form({ title: "Vacina aftosa", date: offsetDay(today, 2) }));
  saveEntry(
    f,
    data,
    { kind: "dinheiro" },
    form({ ftype: "Despesa", category: "Energia", description: "Fatura", value: 200, pending: "on", due: offsetDay(today, 5), date: today }),
  );

  const icsOwner = buildCalendarIcs(f, true, today);
  const icsEmp = buildCalendarIcs(f, false, today);
  assert.match(icsOwner, /BEGIN:VCALENDAR/);
  assert.match(icsOwner, /Vacina aftosa/);
  assert.match(icsOwner, /Fatura/);
  assert.doesNotMatch(icsEmp, /Fatura/);

  const rep = dietReport(f, f.diets[0], true);
  const pdf = await pdfFile(rep).text();
  const xlsx = new Uint8Array(await (await excelFile(rep)).arrayBuffer());
  assert.ok(pdf.startsWith("%PDF-"));
  assert.equal(xlsx[0], 0x50); // 'P'
  assert.equal(xlsx[1], 0x4b); // 'K'
  assert.match(dietSummaryText(f, f.diets[0], true), /R\$/);
  assert.doesNotMatch(dietSummaryText(f, f.diets[0], false), /R\$/);
});
