import { useRef, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { answer, choices } from "./assistant.ts";
import { dateBR, day, normalized } from "./domain.ts";
import { useFarm } from "./context.ts";
import { Btn, Line, Panel } from "./ui.tsx";
import { RangeDate } from "./ReportExport.tsx";

export function AssistantPage() {
  const { f, money, data } = useFarm();
  const resultBox = useRef<HTMLDivElement>(null);
  const month = day().slice(0, 8) + "01";
  const [start, from] = useState(month),
    [end, until] = useState(day());
  const [typed, type] = useState(""),
    [question, ask] = useState("");
  const period = normalized(question).includes("do mes")
    ? [month, day()]
    : [start, end];
  const result = question
    ? answer(f, period[0], period[1], money, question)
    : null;
  function submit(q: string) {
    if (normalized(q).includes("do mes")) {
      from(month);
      until(day());
    }
    type(q);
    ask(q.trim());
    requestAnimationFrame(() => {
      const box = resultBox.current;
      if (box && q.trim()) {
        box.focus({ preventScroll: true });
        box.scrollIntoView({ block: "center" });
      }
    });
  }
  return (
    <div className="stack">
      <Panel title="Consultar a fazenda">
        <div className="stack">
          <p className="hint">
            Escolha uma pergunta ou digite uma consulta sobre os temas abaixo. O
            cálculo usa os registros disponíveis neste aparelho.
          </p>
          <div className="range">
            <RangeDate
              label="De"
              value={start}
              set={(v) => {
                from(v);
                ask("");
              }}
            />
            <RangeDate
              label="Até"
              value={end}
              set={(v) => {
                until(v);
                ask("");
              }}
            />
          </div>
          <div className="actions">
            <label className="field" style={{ flex: "1 1 280px" }}>
              Pergunta
              <input
                type="search"
                value={typed}
                maxLength={200}
                onChange={(e) => {
                  type(e.target.value);
                  ask("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submit(typed);
                }}
                placeholder="Qual o estoque de silagem?"
              />
            </label>
            <Btn
              className="primary"
              style={{ alignSelf: "end" }}
              disabled={!typed.trim()}
              onClick={() => submit(typed)}
            >
              <Search size={18} />
              Consultar
            </Btn>
          </div>
          {data.cloud?.pending.some((v) => v.farmId === f.id) && (
            <p className="warning">
              Há registros aguardando sincronização. O resultado pode mudar após
              o envio.
            </p>
          )}
        </div>
      </Panel>
      <div
        role="status"
        aria-live="polite"
        tabIndex={-1}
        ref={resultBox}
        hidden={!result}
      >
        {result && (
          <Panel title={result.title}>
            <p className="hint">
              {f.name} · {dateBR(period[0])} a {dateBR(period[1])}
            </p>
            {result.facts.map((r, i) => (
              <Line key={i} title={r.name} detail={r.detail} end={r.value} />
            ))}
            <p className="hint">{result.note}</p>
            {money && result.facts.length > 0 && (
              <a
                className="link"
                href={"#financeiro?de=" + period[0] + "&ate=" + period[1]}
              >
                Ver custos e simular
                <ArrowRight size={16} />
              </a>
            )}
          </Panel>
        )}
      </div>
      <Panel title="Perguntas disponíveis">
        {choices(money).map((q) => (
          <Line
            key={q}
            title={q}
            action={() => {
              submit(q);
            }}
          />
        ))}
      </Panel>
    </div>
  );
}
