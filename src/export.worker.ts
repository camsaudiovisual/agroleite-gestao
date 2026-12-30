import { excelFile, pdfFile } from "./reportFiles.ts";
import type { Report } from "./reports.ts";

self.onmessage = async (
  event: MessageEvent<{ report: Report; format: "pdf" | "xlsx" }>,
) => {
  const { report, format } = event.data;
  try {
    const content =
      format === "pdf" ? pdfFile(report) : await excelFile(report);
    self.postMessage({ content });
  } catch {
    self.postMessage({ error: true });
  }
};
