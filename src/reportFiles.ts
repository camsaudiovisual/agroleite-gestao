import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import writeXlsxFile, {
  type Row,
  type Sheet,
  type FileContent,
} from "write-excel-file/universal-single-thread";
import type { Report, Section } from "./reports.ts";

const clean = (raw: string) =>
  raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").normalize("NFC");
const pretty = (text: string) => clean(text).replaceAll("\u00a0", " ");
function sheet({ name, headers, rows }: Section): Sheet<FileContent> {
  const widths = headers.map((h, i) =>
    Math.min(
      52,
      Math.max(
        15,
        h.length + 5,
        ...rows.slice(0, 200).map((r) => String(r[i]).length + 3),
      ),
    ),
  );
  const data: Row[] = [
    headers.map((value) => ({
      value,
      fontWeight: "bold",
      textColor: "#FFFFFF",
      backgroundColor: "#4B2B19",
      height: 26,
      alignVertical: "center",
    })),
  ];
  for (const [index, row] of rows.entries()) {
    const backgroundColor = index % 2 ? "#F7F3EA" : "#FFFFFF";
    data.push(
      row.map((cell, i) => {
        const style = { backgroundColor, alignVertical: "top" as const };
        if (typeof cell === "number")
          return {
            ...style,
            type: Number,
            value: cell,
            format: headers[i].includes("R$") ? "#,##0.00##" : "General",
          };
        // Textos ficam em células de texto, inclusive brincos iniciados em zero e notas com sinal de igual.
        return { ...style, type: String, value: clean(cell), wrap: true };
      }),
    );
  }
  return {
    sheet: name,
    stickyRowsCount: 1,
    autoFilter: {
      from: { row: 1, column: 1 },
      to: { row: data.length, column: headers.length },
    },
    orientation: "landscape",
    columns: widths.map((width) => ({ width })),
    data,
  };
}
export function excelFile(report: Report) {
  const cover: Section = {
    name: "Relatório",
    headers: ["AgroLeite Gestão", "Seleção"],
    rows: [
      ["Fazenda", report.farm],
      ["Relatório", report.title],
      ["Período", report.period],
      ["Filtros", report.filters || "Toda a fazenda"],
      ...report.notes.map((note) => ["Critério", note]),
    ],
  };
  return writeXlsxFile([sheet(cover), ...report.sections.map(sheet)], {
    fontSize: 11,
  }).toBlob();
}
export function pdfFile(report: Report) {
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "pt",
    format: "a4",
    compress: true,
    putOnlyUsedFonts: true,
  });
  doc.setProperties({
    title: report.title + " · " + report.farm,
    author: "AgroLeite Gestão",
  });
  const w = doc.internal.pageSize.getWidth(),
    h = doc.internal.pageSize.getHeight(),
    pad = 33,
    top = 83;
  const font = (size: number, bold = false, color = "#30231A") =>
    doc
      .setFont("helvetica", bold ? "bold" : "normal")
      .setFontSize(size)
      .setTextColor(color);
  let y = top;
  function paragraph(s: string, bold = false) {
    font(bold ? 13 : 10, bold, bold ? "#235331" : "#53483F");
    const lines = doc.splitTextToSize(pretty(s), w - 2 * pad);
    for (const line of lines) {
      if (y > h - 55) {
        doc.addPage();
        y = top;
      }
      doc.text(line, pad, y + 11);
      y += bold ? 18 : 14;
    }
    y += 4;
  }
  paragraph(report.farm, true);
  if (report.filters) paragraph(report.filters);
  for (const note of report.notes) paragraph(note);
  for (const section of report.sections) {
    if (y > h - 130) {
      doc.addPage();
      y = top;
    }
    y += 9;
    paragraph(section.name, true);
    const formats = section.headers.map((header, index) => {
      let decimals = header.includes("R$") ? 2 : 0,
        numeric = false;
      for (const row of section.rows) {
        const value = row[index];
        if (typeof value !== "number") continue;
        numeric = true;
        decimals = Math.max(
          decimals,
          Math.min(4, String(value).split(".")[1]?.length || 0),
        );
      }
      return numeric
        ? new Intl.NumberFormat("pt-BR", {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
          })
        : null;
    });
    autoTable(doc, {
      startY: y + 2,
      margin: { top, left: pad, right: pad, bottom: 42 },
      rowPageBreak: "avoid",
      showHead: "everyPage",
      theme: "plain",
      head: [section.headers],
      body: section.rows.map((r) =>
        r.map((cell, i) =>
          typeof cell === "number"
            ? formats[i]!.format(cell)
            : pretty(cell) || "—",
        ),
      ),
      styles: {
        font: "helvetica",
        fontSize: 9.5,
        cellPadding: 6,
        textColor: "#2D211A",
        valign: "middle",
        overflow: "linebreak",
      },
      headStyles: {
        fillColor: "#245337",
        textColor: "#FFFFFF",
        fontStyle: "bold",
      },
      alternateRowStyles: { fillColor: "#F7F3EA" },
      didParseCell: (cell) => {
        if (
          formats[cell.column.index] &&
          (cell.section === "head" ||
            typeof section.rows[cell.row.index]?.[cell.column.index] ===
              "number")
        )
          cell.cell.styles.halign = "right";
      },
      didDrawPage: (data) => {
        y = data.cursor?.y ?? top;
      },
    });
  }
  const count = doc.getNumberOfPages();
  for (let i = 1; i <= count; i++) {
    doc.setPage(i);
    doc.setFillColor("#462919").rect(0, 0, w, 61, "F");
    font(16, true, "#FFFFFF").text("AgroLeite", pad, 36);
    font(14, false, "#FFE5BF").text(report.title, pad + 104, 36);
    font(11, false, "#FFFFFF").text(report.period, w - pad, 36, {
      align: "right",
    });
    doc.setDrawColor("#D8CABE").line(pad, h - 34, w - pad, h - 34);
    font(9, false, "#5C5045").text(
      doc.splitTextToSize(pretty(report.farm), w - 2 * pad - 140)[0],
      pad,
      h - 18,
    );
    doc.text("Página " + i + " de " + count, w - pad, h - 18, {
      align: "right",
    });
  }
  return doc.output("blob");
}
