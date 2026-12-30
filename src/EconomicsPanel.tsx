import { useState } from "react";
import { brl, dateBR, day, moneyPer, num, vol } from "./domain.ts";
import { economics, scenario, maturity, costHistory } from "./economics.ts";
import { useFarm } from "./context.ts";
import { Panel, Line, Add, Btn, Blank } from "./ui.tsx";

const price = (n: number | null) => (n === null ? "Sem base" : moneyPer(n));
function Simulator({
  start,
  end,
  t,
}: {
  start: string;
  end: string;
  t: ReturnType<typeof economics>;
}) {
  const { f } = useFarm();
  const [amount, setAmount] = useState(t.price?.toFixed(4) ?? "");
  const [volume, setVolume] = useState(t.saleable ? String(t.saleable) : "");
  const [percent, setPercent] = useState("0"),
    [item, select] = useState("");
  const valid = !!(amount && volume && percent);
  let output;
  try {
    const s = valid
      ? scenario(f, start, end, {
          price: Number(amount),
          quantity: Number(volume),
          feedPercent: Number(percent),
          item,
        })
      : null;
    output = s ? (
      <div aria-live="polite">
        <Line title="Receita estimada do leite" end={brl(s.revenue)} />
        <Line title="Custo total estimado" end={brl(s.total)} />
        <Line title="Resultado estimado" end={brl(s.profit)} />
        <Line title="Preço mínimo estimado" end={price(s.minimum)} />
      </div>
    ) : (
      <p className="hint">Informe preço, volume e variação para calcular.</p>
    );
  } catch (e) {
    output = (
      <p role="alert" className="warning">
        {(e as Error).message}
      </p>
    );
  }
  return (
    <details>
      <summary>Simular preço e alimentação</summary>
      <div className="stack">
        <p className="hint">
          Estimativa para o período. Considere todo o volume indicado vendido. A
          variação afeta apenas o custo das saídas do alimento escolhido. Os
          outros custos ficam fixos. Outras receitas ficam fora. Simular não
          altera os registros.
        </p>
        <div className="form">
          <label className="field">
            Preço do leite (R$/L)
            <input
              type="number"
              step="0.0001"
              min="0"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label className="field">
            Volume de venda (L)
            <input
              type="number"
              step="0.001"
              min="0"
              inputMode="decimal"
              value={volume}
              onChange={(e) => setVolume(e.target.value)}
            />
          </label>
          <label className="field">
            Alimento
            <select value={item} onChange={(e) => select(e.target.value)}>
              <option value="">Toda a alimentação</option>
              {f.stock
                .filter((s) =>
                  ["Ingrediente", "Ração", "Volumoso"].includes(s.kind),
                )
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {[s.name, s.lot].filter(Boolean).join(" · ")}
                  </option>
                ))}
            </select>
          </label>
          <label className="field">
            Variação de custo (%)
            <input
              type="number"
              step="0.01"
              min="-100"
              max="10000"
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
            />
          </label>
        </div>
        {output}
      </div>
    </details>
  );
}
function History({ start, end }: { start: string; end: string }) {
  const { f } = useFarm();
  const [annual, set] = useState(false),
    [visible, toggle] = useState(false);
  const history = visible ? costHistory(f, start, end, annual) : [];
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>Evolução dos custos</summary>
      <div className="tabs">
        <button type="button" aria-pressed={!annual} onClick={() => set(false)}>
          Mensal
        </button>
        <button type="button" aria-pressed={annual} onClick={() => set(true)}>
          Anual
        </button>
      </div>
      <p className="hint">
        Somente intervalos com registros dentro das datas selecionadas.
      </p>
      {history.map((h) => (
        <Line
          key={h.from}
          title={dateBR(h.from) + " a " + dateBR(h.until)}
          detail={
            brl(h.total) + " de custo total · " + vol(h.liters) + " produzidos"
          }
          end={h.unit === null ? "Sem base" : price(h.unit) + "/L"}
        />
      ))}
    </details>
  );
}
export function Economics({
  start,
  end,
  interactive,
}: {
  start: string;
  end: string;
  interactive: boolean;
}) {
  const { f, canWrite, open, money } = useFarm();
  if (!money) return null;
  const t = economics(f, start, end);
  return (
    <>
      <Panel title="Custos e rentabilidade">
        <p className="hint">
          De {dateBR(start)} a {dateBR(end)}. A apuração considera apenas os
          valores registrados.
        </p>
        {!t.hasEconomicData ? (
          <Blank>Sem lançamentos ou bens em uso no período.</Blank>
        ) : (
          <>
            <Line title="Custo operacional efetivo (COE)" end={brl(t.coe)} />
            <Line
              title="Custo operacional total (COT)"
              detail="COE, depreciação e trabalho familiar"
              end={brl(t.cot)}
            />
            <Line
              title="Custo total"
              detail="COT, remuneração do capital e demais custos econômicos"
              end={brl(t.total)}
            />
            <Line
              title="Margem líquida operacional"
              detail="Receita menos COT"
              end={brl(t.net)}
            />
            <Line
              title="Resultado econômico"
              detail="Receita menos custo total"
              end={brl(t.profit)}
            />
            <Line
              title="Custo total por litro"
              detail={vol(t.liters) + " produzidos"}
              end={price(t.totalPerLiter)}
            />
            <Line
              title="Custo alimentar por litro"
              detail="Saídas de alimentos divididas pela produção"
              end={price(t.feedingPerLiter)}
            />
            <Line
              title="Preço mínimo por litro"
              detail={
                t.saleable === 0
                  ? "Não há leite comercializável registrado."
                  : "Custo total dividido por " +
                    vol(t.saleable) +
                    " comercializáveis"
              }
              end={price(t.minimum)}
            />
            <Line
              title="Ponto de equilíbrio"
              detail={
                t.price
                  ? "Preço médio das entregas de " +
                    price(t.price) +
                    "/L. Custos constantes."
                  : "Registre entregas com preço para calcular."
              }
              end={t.breakEven === null ? "Sem base" : vol(t.breakEven)}
            />
            <details>
              <summary>Composição dos custos</summary>
              {t.breakdown.map((c) => (
                <Line
                  key={c.name}
                  title={c.name}
                  detail={c.share === null ? "" : num(c.share, 1) + "% do COE"}
                  end={brl(c.cost)}
                />
              ))}
              <Line title="Mão de obra familiar" end={brl(t.family)} />
              <Line title="Depreciação" end={brl(t.depreciation)} />
              <Line
                title="Remuneração do capital em bens"
                end={brl(t.factor)}
              />
              <Line title="Outros custos econômicos" end={brl(t.other)} />
              <p>
                A depreciação distribui o valor inicial menos o residual pelos
                dias de vida útil. A remuneração usa a média desses valores
                multiplicada pela taxa anual e pelos dias em uso, dividida por
                365.
              </p>
              <p>
                O preço mínimo e o equilíbrio consideram que o leite cobre todos
                os custos, sem outras receitas. O ponto de equilíbrio divide o
                custo total pelo preço médio ponderado dos litros entregues.
              </p>
            </details>
            {interactive && <History start={start} end={end} />}
            {interactive && (
              <Simulator
                key={start + end + f.id}
                t={t}
                start={start}
                end={end}
              />
            )}
          </>
        )}
      </Panel>
      {interactive && (
        <Panel
          title="Bens e depreciação"
          actions={<Add kind="ativo" label="Cadastrar bem" />}
        >
          <p className="hint">
            Cadastre equipamentos, instalações e animais produtivos. A lista
            mantém o histórico de todos os bens. Os custos seguem as datas
            selecionadas.
          </p>
          {f.assets.map((a) => {
            const cost = t.assets.find((v) => v.asset.id === a.id);
            const stop = maturity(a.date, a.months);
            return (
              <details key={a.id}>
                <summary>
                  {a.name}
                  <small>
                    {a.kind} ·{" "}
                    {a.retired
                      ? "Encerrado em " + dateBR(a.retired)
                      : stop <= day()
                        ? "Vida útil concluída"
                        : "Em uso"}
                  </small>
                </summary>
                <Line
                  title="Entrada em uso"
                  end={dateBR(a.date)}
                  detail={a.months + " meses · " + num(a.rate) + "% ao ano"}
                />
                <Line
                  title="Valor inicial"
                  end={brl(a.acquisition)}
                  detail={"Residual de " + brl(a.residual)}
                />
                <Line
                  title="Depreciação no período"
                  end={brl(cost?.depreciation ?? 0)}
                />
                <Line
                  title="Remuneração no período"
                  end={brl(cost?.factor ?? 0)}
                />
                {a.reason && <p>{a.reason}</p>}
                {canWrite("encerrarAtivo") && !a.retired && (
                  <Btn onClick={() => open("encerrarAtivo", { item: a.id })}>
                    Encerrar apropriação
                  </Btn>
                )}
              </details>
            );
          })}
        </Panel>
      )}
    </>
  );
}
