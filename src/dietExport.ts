import {
  brl,
  dateBR,
  moneyPer,
  num,
  round,
  sum,
  type Diet,
  type Farm,
} from "./domain.ts";
import { download } from "./repository.ts";
import type { Report } from "./reports.ts";

export function dietReport(f: Farm, diet: Diet, money: boolean): Report {
  const totalKg = sum(diet.items, (i) => i.quantity);
  const totalCost = sum(diet.items, (i) => i.quantity * i.unitCost);
  const itemName = (id: string) => {
    const s = f.stock.find((x) => x.id === id);
    return s ? [s.name, s.lot].filter(Boolean).join(" · ") : "Ingrediente";
  };

  const rows = diet.items.map((i) => {
    const share = totalKg > 0 ? round((i.quantity / totalKg) * 100, 1) : 0;
    const subtotal = round(i.quantity * i.unitCost, 2);
    return money
      ? [itemName(i.item), i.quantity, share, i.unitCost, subtotal]
      : [itemName(i.item), i.quantity, share];
  });

  return {
    title: "Composição da dieta · " + diet.name,
    farm: f.name || "Propriedade",
    period: "Vigência " + dateBR(diet.date),
    filters: "Lote/categoria: " + diet.group,
    notes: [
      `Total diário por animal: ${num(totalKg, 3)} kg` +
        (money
          ? ` · Custo diário: ${brl(totalCost)} · Custo por kg: ${moneyPer(totalKg > 0 ? totalCost / totalKg : 0)}`
          : ""),
      "Quantidades expressas em matéria natural por animal/dia com preço histórico gravado na formulação.",
    ],
    filename:
      "dieta-" +
      diet.name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, ""),
    sections: [
      {
        name: "Ingredientes da mistura",
        headers: money
          ? [
              "Ingrediente",
              "kg/animal/dia",
              "Participação (%)",
              "Custo (R$/kg)",
              "Subtotal (R$/dia)",
            ]
          : ["Ingrediente", "kg/animal/dia", "Participação (%)"],
        rows,
      },
    ],
  };
}

export function dietSummaryText(f: Farm, diet: Diet, money: boolean): string {
  const totalKg = sum(diet.items, (i) => i.quantity);
  const totalCost = sum(diet.items, (i) => i.quantity * i.unitCost);
  const lines = [
    `*Dieta: ${diet.name}* (${diet.group})`,
    `Fazenda: ${f.name || "AgroLeite"} · Vigência: ${dateBR(diet.date)}`,
    "",
    ...diet.items.map((i) => {
      const s = f.stock.find((x) => x.id === i.item);
      const share = totalKg > 0 ? round((i.quantity / totalKg) * 100, 1) : 0;
      return (
        `- ${s?.name || "Ingrediente"}: ${num(i.quantity, 3)} kg (${num(share, 1)}%)` +
        (money ? ` · ${moneyPer(i.unitCost)}/kg` : "")
      );
    }),
    "",
    `Total: ${num(totalKg, 3)} kg/animal/dia` +
      (money
        ? ` · ${brl(totalCost)}/dia (${moneyPer(totalKg > 0 ? totalCost / totalKg : 0)}/kg)`
        : ""),
  ];
  return lines.join("\n");
}

export async function exportDietFile(
  f: Farm,
  diet: Diet,
  format: "pdf" | "xlsx",
  money: boolean,
) {
  const report = dietReport(f, diet, money);
  const mod = await import("./reportFiles.ts");
  const blob =
    format === "pdf" ? mod.pdfFile(report) : await mod.excelFile(report);
  download(blob, report.filename + "." + format);
}
