import { useEffect, useMemo, useRef, useState } from "react";
import { FileSpreadsheet, FileText, Share2, CalendarDays } from "lucide-react";
import { animalName, dateBR, day } from "./domain.ts";
import {
  byAnimal,
  financialReport,
  makeReport,
  reports,
  type ReportKind,
} from "./reports.ts";
import { useFarm } from "./context.ts";
import { download } from "./repository.ts";
import { Btn, Panel } from "./ui.tsx";
import "./reports.css";

export function RangeDate({
  label,
  value,
  set,
}: {
  label: string;
  value: string;
  set: (next: string) => void;
}) {
  return (
    <label>
      {label}
      <span className="range-date">
        <input
          type="date"
          value={value}
          max={day()}
          onChange={(e) => set(e.target.value)}
        />
        {value && (
          <span aria-hidden="true">
            {dateBR(value)}
            <CalendarDays size={17} />
          </span>
        )}
      </span>
    </label>
  );
}

const choices = Object.keys(reports) as ReportKind[];
export function ReportExport({ start, end }: { start: string; end: string }) {
  const { f, money, example, data } = useFarm();
  const [kind, select] = useState<ReportKind>("producao");
  const [category, group] = useState(""),
    [animal, pick] = useState(""),
    [center, choose] = useState("");
  const [busy, work] = useState(""),
    [problem, fail] = useState(""),
    [file, save] = useState<File>();
  const running = useRef<Worker | null>(null);
  const selection = useMemo(() => {
    try {
      return {
        report: makeReport(
          f,
          { start, end, kind, category, animal, center },
          money,
          example,
        ),
      };
    } catch (err) {
      return { error: (err as Error).message };
    }
  }, [f, money, example, start, end, kind, category, animal, center]);
  const report = selection.report;
  const pending = data.cloud?.pending.some((x) => x.farmId === f.id);
  const animals = f.animals.filter((a) => !category || a.category === category);
  const groups = [...new Set(f.animals.map((a) => a.category))].sort();
  const centers = [
    ...new Set(f.finance.map((e) => e.center).filter(Boolean)),
  ].sort();
  useEffect(() => {
    save(undefined);
    fail("");
    work("");
    return () => {
      running.current?.terminate();
      running.current = null;
    };
  }, [selection]);
  function generate(format: "pdf" | "xlsx") {
    if (!report?.sections.length || running.current) return;
    save(undefined);
    fail("");
    work(format);
    const stop = () => {
      running.current?.terminate();
      running.current = null;
      work("");
    };
    const failed = () => {
      stop();
      fail(
        "Não foi possível gerar o arquivo. Confira o período e tente novamente.",
      );
    };
    try {
      const worker = new Worker(
        new URL("./export.worker.ts", import.meta.url),
        { type: "module" },
      );
      running.current = worker;
      worker.onerror = failed;
      worker.onmessageerror = failed;
      worker.onmessage = (e) => {
        if (running.current !== worker) return;
        const blob = e.data.content;
        if (!(blob instanceof Blob) || !blob.size) {
          failed();
          return;
        }
        const generated = new File([blob], report.filename + "." + format, {
          type: blob.type,
        });
        stop();
        save(generated);
        download(generated, generated.name);
      };
      worker.postMessage({ format, report });
    } catch {
      failed();
    }
  }
  async function share() {
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: report?.title });
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        fail(
          "Use o arquivo baixado para compartilhar pelo aplicativo de sua preferência.",
        );
    }
  }
  const canShare = file && navigator.canShare?.({ files: [file] });
  return (
    <Panel title="Exportar relatório" className="report-export">
      <div className="report-filters">
        <label className="field">
          Relatório
          <select
            value={kind}
            onChange={(e) => {
              select(e.target.value as ReportKind);
              pick("");
              group("");
              choose("");
            }}
          >
            {choices
              .filter((k) => money || !financialReport(k))
              .map((k) => (
                <option value={k} key={k}>
                  {reports[k]}
                </option>
              ))}
          </select>
        </label>
        {byAnimal(kind) && (
          <>
            <label className="field">
              Categoria do animal
              <select
                value={category}
                onChange={(e) => {
                  group(e.target.value);
                  pick("");
                }}
              >
                <option value="">Todas</option>
                {groups.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Animal
              <select value={animal} onChange={(e) => pick(e.target.value)}>
                <option value="">
                  {kind === "ficha" ? "Escolha o animal" : "Todos"}
                </option>
                {animals.map((a) => (
                  <option key={a.id} value={a.id}>
                    {animalName(f, a.id)}
                    {a.status === "Ativo" ? "" : " · " + a.status}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {kind === "financeiro" && (
          <label className="field">
            Centro de custo
            <select value={center} onChange={(e) => choose(e.target.value)}>
              <option value="">Todos</option>
              {centers.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p className="hint" aria-live="polite">
        {selection.error ||
          (!report?.sections.length
            ? "Nenhum registro para esta seleção."
            : report.sections
                .map((s) => s.name + " (" + s.rows.length + ")")
                .join(" · "))}
      </p>
      {pending && (
        <p className="hint">
          O arquivo inclui os registros locais ainda não sincronizados.
        </p>
      )}
      <div className="actions" aria-busy={!!busy}>
        <Btn
          className="primary"
          disabled={!report?.sections.length || !!busy}
          onClick={() => generate("pdf")}
        >
          <FileText size={18} />
          {busy === "pdf" ? "Gerando…" : "Baixar PDF"}
        </Btn>
        <Btn
          disabled={!report?.sections.length || !!busy}
          onClick={() => generate("xlsx")}
        >
          <FileSpreadsheet size={18} />
          {busy === "xlsx" ? "Gerando…" : "Baixar Excel"}
        </Btn>
        {canShare && (
          <Btn onClick={share}>
            <Share2 size={18} />
            Compartilhar {file.name.endsWith(".pdf") ? "PDF" : "Excel"}
          </Btn>
        )}
      </div>
      {file && (
        <p role="status" className="hint">
          {file.name} gerado.
          {!canShare && " Para compartilhar, use o menu do arquivo baixado."}
        </p>
      )}
      {problem && (
        <p role="alert" className="warning">
          {problem}
        </p>
      )}
    </Panel>
  );
}
