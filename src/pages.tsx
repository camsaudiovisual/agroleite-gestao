import { AssistantPage } from "./AssistantPage.tsx";
import { Economics } from "./EconomicsPanel.tsx";
import { cashEntries } from "./economics.ts";
import { cowReproduction, reproductionSummary } from "./reproduction.ts";
import { forageSummary, pastureSummary } from "./pasture.ts";
import { dietSummaryText, exportDietFile } from "./dietExport.ts";
import { NotificationSettings } from "./FieldTools.tsx";
import { RangeDate, ReportExport } from "./ReportExport.tsx";
import { TeamPanel } from "./team.tsx";
import { AccountPanel } from "./access.tsx";
import { useState, type ReactNode } from "react";
import {
  Check,
  Copy,
  Download,
  FileCheck,
  FileSpreadsheet,
  FileText,
  Paperclip,
  Printer,
  QrCode,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import {
  active,
  animalName,
  available,
  balance,
  blocked,
  brl,
  dateBR,
  dateTime,
  day,
  dairy,
  inPeriod,
  moneyPer,
  normalized,
  num,
  offsetDay,
  round,
  shortage,
  statusList,
  sum,
  totals,
  vol,
  validDate,
  type Farm,
  type Health,
  type Milk,
  type RecordMeta,
} from "./domain.ts";
import { useFarm, type Modal } from "./context.ts";
import {
  Add,
  Blank,
  Btn,
  Line,
  Links,
  Metric,
  Panel,
  Sheet,
  Tasks,
  nav,
  Chart,
} from "./ui.tsx";
import { backup, csv } from "./repository.ts";

const ordered = <T extends RecordMeta>(rows: T[]) =>
  rows
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));
const join = (...items: (string | undefined | false)[]) =>
  items.filter(Boolean).join(" · ");
const animalInfo = (f: Farm, id?: string) => (id ? animalName(f, id) : "");
const stockInfo = (f: Farm, id: string) => f.stock.find((x) => x.id === id)!;
const reproduction = (kind: string) =>
  !["Pesagem", "Alteração cadastral", ...statusList].includes(kind);
function Rows<T extends { id: string }>({
  rows,
  render,
  empty = "Nenhum registro neste período.",
}: {
  rows: T[];
  render: (x: T) => ReactNode;
  empty?: string;
}) {
  const [count, setCount] = useState(40);
  if (!rows.length) return <Blank>{empty}</Blank>;
  return (
    <>
      {rows.slice(0, count).map((item) => (
        <div key={item.id} className="entry">
          {render(item)}
        </div>
      ))}
      {rows.length > count && (
        <Btn onClick={() => setCount(count + 40)}>Mostrar mais</Btn>
      )}
    </>
  );
}
function Farms() {
  const { data, f, edit, open, notice, canWrite } = useFarm();
  const farms = data.farms.filter((x) => x.name);
  return (
    <div className="stack">
      <Panel
        title="Minhas propriedades"
        actions={<Add label="Cadastrar fazenda" kind="fazenda" />}
      >
        {farms.length ? (
          farms.map((x) => (
            <Line
              key={x.id}
              title={x.name}
              detail={join(
                [x.city, x.state].filter(Boolean).join(" / "),
                !!x.area && num(x.area, 3) + " ha",
                active(x).length + " animais ativos",
                data.cloud?.access[x.id]?.plan &&
                  "Plano " + data.cloud.access[x.id].plan,
              )}
              end={
                x.id === f.id ? (
                  <span className="badge">Selecionada</span>
                ) : (
                  "Acessar"
                )
              }
              action={
                x.id === f.id
                  ? canWrite("editar")
                    ? () => open("editar")
                    : undefined
                  : () =>
                      edit("", (_, d) => {
                        d.active = x.id;
                      })
                        .then(() => notice("Fazenda selecionada."))
                        .catch((err) => notice(err.message))
              }
            />
          ))
        ) : (
          <Blank>Cadastre a primeira fazenda para começar.</Blank>
        )}
        {f.name && canWrite("editar") && (
          <Btn onClick={() => open("editar")}>Editar fazenda selecionada</Btn>
        )}
      </Panel>
      <TeamPanel />
      {f.name &&
        (() => {
          const pasture = pastureSummary(f);
          return (
            <Panel
              title={"Rotação de pastagens · " + f.name}
              actions={<Add kind="piquete" label="Novo piquete" />}
            >
              {!!pasture.items.length && (
                <div className="metrics" style={{ marginBottom: 14 }}>
                  <Metric name="Ocupados" value={String(pasture.occupied)} />
                  <Metric name="Em descanso" value={String(pasture.resting)} />
                  <Metric name="Prontos" value={String(pasture.ready)} />
                </div>
              )}
              <Rows
                rows={pasture.items.map((item) => ({
                  ...item,
                  id: item.paddock.id,
                }))}
                empty="Nenhum piquete cadastrado."
                render={(item) => {
                  const p = item.paddock;
                  const stateLabel =
                    item.state === "ocupado"
                      ? "Ocupado"
                      : item.state === "descanso"
                        ? "Em descanso"
                        : "Pronto";
                  const badgeClass =
                    item.state === "pronto"
                      ? "badge"
                      : item.state === "ocupado"
                        ? "badge amber"
                        : "badge muted";
                  const pct =
                    item.state === "descanso" && item.restTarget > 0
                      ? Math.min(100, Math.round((item.restDays / item.restTarget) * 100))
                      : item.state === "ocupado"
                        ? Math.min(100, Math.round((item.occupiedDays / 7) * 100))
                        : 100;
                  const meterTone =
                    item.state === "ocupado"
                      ? item.occupiedDays > 7
                        ? "danger"
                        : "amber"
                      : "";
                  return (
                    <div className="paddock-card">
                      <div className="paddock-head">
                        <div className="title">
                          <strong>
                            {p.name} · {num(p.area, 2)} ha
                          </strong>
                          <small>
                            {join(
                              p.grass,
                              !!p.limit && num(p.limit) + " UA/ha",
                              "Meta descanso " + item.restTarget + "d",
                            )}
                          </small>
                        </div>
                        <span className={badgeClass}>{stateLabel}</span>
                      </div>
                      <div className="meter" aria-hidden>
                        <span
                          className={meterTone}
                          style={{ width: pct + "%" }}
                        />
                      </div>
                      <div className="paddock-meta">
                        <small>
                          {item.state === "ocupado"
                            ? join(
                                item.lot || "Lote em pastejo",
                                !!item.headCount &&
                                  item.headCount + " cabeças",
                                item.stockingRate !== null &&
                                  num(item.stockingRate, 1) + " cab/ha",
                                item.occupiedDays +
                                  (item.occupiedDays === 1
                                    ? " dia ocupado"
                                    : " dias ocupados"),
                              )
                            : item.state === "descanso"
                              ? join(
                                  item.restDays +
                                    " de " +
                                    item.restTarget +
                                    " dias de descanso",
                                  item.readyDate &&
                                    "Liberação em " + dateBR(item.readyDate),
                                )
                              : item.lastGrazing
                                ? "Descanso concluído (" +
                                  item.restDays +
                                  " dias)"
                                : "Pronto para entrada de lote"}
                          {item.lastFertilization &&
                            " · " +
                              item.lastFertilization.kind +
                              " em " +
                              dateBR(item.lastFertilization.date) +
                              (item.lastFertilization.product
                                ? " (" +
                                  join(
                                    item.lastFertilization.product,
                                    item.lastFertilization.dose,
                                  ) +
                                  ")"
                                : "")}
                        </small>
                        {canWrite("piqueteManejo") && (
                          <Btn
                            className="compact"
                            onClick={() =>
                              open("piqueteManejo", {
                                item: p.id,
                                tab:
                                  item.state === "ocupado"
                                    ? "Saída"
                                    : "Entrada",
                              })
                            }
                          >
                            {item.state === "ocupado"
                              ? "Registrar saída"
                              : "Registrar manejo"}
                          </Btn>
                        )}
                      </div>
                      {!!item.events.length && (
                        <details className="paddock-history">
                          <summary>
                            Histórico de manejo ({item.events.length})
                          </summary>
                          {item.events.slice(0, 6).map((ev) => (
                            <Line
                              key={ev.id}
                              title={join(
                                ev.kind,
                                ev.lot,
                                !!ev.headCount && ev.headCount + " cab.",
                                ev.product,
                              )}
                              detail={join(
                                dateBR(ev.date),
                                ev.dose,
                                ev.notes,
                                ev.by,
                              )}
                            />
                          ))}
                        </details>
                      )}
                    </div>
                  );
                }}
              />
            </Panel>
          );
        })()}
    </div>
  );
}
function Herd() {
  const { f, open, clock } = useFarm();
  const [query, setQuery] = useState(""),
    [status, setStatus] = useState(""),
    [category, setCategory] = useState(""),
    [breed, setBreed] = useState("");
  const animals = f.animals.filter(
    (a) =>
      (!status || status === a.status) &&
      (!category || category === a.category) &&
      (!breed || breed === a.breed) &&
      normalized(
        [a.name, a.tag, a.breed, a.category, a.lot].join(" "),
      ).includes(normalized(query)),
  );
  const options = (values: string[]) =>
    Array.from(new Set(values.filter(Boolean))).map((v) => (
      <option key={v}>{v}</option>
    ));
  return (
    <Panel
      title={"Animais (" + animals.length + ")"}
      actions={<Add kind="animal" label="Cadastrar animal" />}
    >
      {!!f.animals.length && (
        <div className="filters">
          <div className="search-row">
            <label className="search">
              <Search size={19} />
              <input
                type="search"
                id="search"
                aria-label="Buscar no rebanho"
                placeholder="Nome, brinco ou lote"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <Btn
              className="icon-btn"
              title="Ler QR Code ou código de barras"
              aria-label="Ler QR Code ou código de barras"
              onClick={() => open("scanner")}
            >
              <QrCode size={20} />
              <span className="scan-label">Ler QR</span>
            </Btn>
          </div>
          <select
            id="filter"
            aria-label="Situação"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">Situações</option>
            {options(statusList)}
          </select>
          <select
            aria-label="Categoria"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">Categorias</option>
            {options(f.animals.map((a) => a.category))}
          </select>
          <select
            aria-label="Raça"
            value={breed}
            onChange={(e) => setBreed(e.target.value)}
          >
            <option value="">Raças</option>
            {options(f.animals.map((a) => a.breed))}
          </select>
        </div>
      )}
      <Rows
        rows={animals}
        empty={
          f.animals.length
            ? "Nenhum animal encontrado com estes filtros."
            : "Cadastre um animal pelo número do brinco."
        }
        render={(a) => (
          <Line
            title={animalName(f, a.id)}
            detail={join(a.category, a.breed, a.lot)}
            end={
              <span
                className={
                  blocked(f, a.id, clock)
                    ? "badge amber"
                    : a.status === "Ativo"
                      ? "badge"
                      : "badge muted"
                }
              >
                {a.status === "Ativo" && blocked(f, a.id, clock)
                  ? "Em carência"
                  : a.status}
              </span>
            }
            action={() => open("ficha", { animal: a.id })}
          />
        )}
      />
      {!!animals.length && (
        <Btn
          onClick={() =>
            csv(
              [
                [
                  "Brinco",
                  "Nome",
                  "Categoria",
                  "Raça",
                  "Sexo",
                  "Nascimento",
                  "Lote",
                  "Situação",
                ],
                ...animals.map((a) => [
                  a.tag,
                  a.name,
                  a.category,
                  a.breed,
                  a.sex,
                  dateBR(a.birth),
                  a.lot,
                  a.status,
                ]),
              ],
              "rebanho",
            )
          }
        >
          <Download size={18} />
          Exportar seleção
        </Btn>
      )}
    </Panel>
  );
}
function MilkLine({
  m,
  individual = false,
}: {
  m: Milk;
  individual?: boolean;
}) {
  const { f } = useFarm(),
    legacy = m.legacyAvailable !== undefined;
  return (
    <Line
      title={join(!individual && animalName(f, m.animal), m.shift)}
      end={vol(m.liters)}
      detail={join(
        legacy ? dateBR(m.date) : dateTime(m.date),
        legacy
          ? "Sem rastreio de carência"
          : blocked(f, m.animal, m.date)
            ? "Bloqueado por carência"
            : vol(available(f, m)) + " comercializáveis",
        !!m.discard && "Descarte de " + vol(m.discard),
        m.reason,
        !!m.internal && "Uso interno de " + vol(m.internal),
        m.by,
      )}
    />
  );
}
function HealthLine({
  h,
  individual = false,
}: {
  h: Health;
  individual?: boolean;
}) {
  const { f, clock } = useFarm(),
    hold = h.first <= clock && clock < h.until;
  return (
    <details>
      <summary>
        {join(
          !individual && (animalInfo(f, h.animal) || h.legacyName),
          h.kind,
          h.drug,
        )}
        <small className={hold ? "warn" : ""}>
          {(hold ? "Leite bloqueado até " : "Fim da carência do leite em ") +
            dateTime(h.until)}
        </small>
      </summary>
      <p>{join(h.ingredient, h.dose, h.route, h.notes)}</p>
      <p>
        {h.first
          ? "Aplicações de " + dateTime(h.first) + " a " + dateTime(h.last)
          : "Início desconhecido"}
      </p>
      <p>Fim da carência da carne em {dateTime(h.meatUntil)}</p>
      <p>Responsável · {h.by}</p>
    </details>
  );
}
export function AnimalSheet({ modal }: { modal: Modal }) {
  const { f, open, money, canWrite } = useFarm();
  const [tab, setTab] = useState(modal.tab || "Identificação");
  const a = f.animals.find((a) => a.id === modal.animal)!;
  const enabled = a.status === "Ativo",
    events = ordered(f.events.filter((x) => x.animal === a.id)),
    milk = ordered(f.milk.filter((x) => x.animal === a.id)),
    health = ordered(f.health.filter((x) => x.animal === a.id)),
    moves = ordered(f.moves.filter((x) => x.animal === a.id));
  const tabs = [
    "Identificação",
    "Produção",
    "Reprodução",
    "Saúde",
    "Alimentação",
    "Pesagens",
    "Movimentações",
    "Histórico",
  ];
  const add = (kind: string, label: string) =>
    enabled && <Add kind={kind} animal={a.id} label={label} />;
  const details = [
    ["Brinco", a.tag],
    ["Situação", a.status],
    ["Categoria", a.category],
    ["Raça", a.breed],
    ["Grau de sangue", a.blood],
    ["Sexo", a.sex],
    ["Nascimento", dateBR(a.birth)],
    ["Lote", a.lot],
    ["Mãe", animalInfo(f, a.mother || "")],
    ["Pai", animalInfo(f, a.father || "")],
    ["Origem", a.origin],
    ["Data da aquisição", a.acquired ? dateBR(a.acquired) : ""],
    ...(money ? [["Aquisição", a.price ? brl(a.price) : ""]] : []),
    ["Cadastro", dateBR(a.date)],
    ["Responsável", a.by],
  ];
  const selections = events.filter((e) =>
    tab === "Pesagens"
      ? e.kind === "Pesagem"
      : tab === "Reprodução"
        ? reproduction(e.kind)
        : statusList.includes(e.kind),
  );
  const history = ordered([
    ...events.map((x) => ({
      ...x,
      text: join(x.kind, x.notes, x.weight ? num(x.weight) + " kg" : ""),
    })),
    ...milk.map((x) => ({ ...x, text: "Ordenha · " + vol(x.liters) })),
    ...health.map((x) => ({ ...x, text: join(x.kind, x.drug) })),
    ...moves.map((x) => ({
      ...x,
      text: join(x.kind, stockInfo(f, x.item).name),
    })),
    ...(money ? f.finance : [])
      .filter((x) => x.animal === a.id)
      .map((x) => ({ ...x, text: join(x.type, x.description, brl(x.amount)) })),
  ]);
  return (
    <Sheet title={animalName(f, a.id)}>
      <div className="tabs" role="group" aria-label="Ficha do animal">
        {tabs.map((x) => (
          <button key={x} aria-pressed={tab === x} onClick={() => setTab(x)}>
            {x}
          </button>
        ))}
      </div>
      <div id="animal-tab-content">
        {tab === "Identificação" && (
          <>
            {a.photo && (
              <img
                className="animal-photo"
                src={a.photo}
                alt={"Foto de " + animalName(f, a.id)}
              />
            )}
            <dl className="facts">
              {details.map(([key, v]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{v || "—"}</dd>
                </div>
              ))}
            </dl>
            <div className="actions">
              <Btn onClick={() => open("etiqueta", { animal: a.id })}>
                <QrCode size={18} />
                Etiqueta QR
              </Btn>
              {enabled && canWrite("cadastro") && (
                <>
                  <Btn onClick={() => open("baixa", { animal: a.id })}>
                    Alterar situação
                  </Btn>
                  <Btn
                    className="primary"
                    onClick={() => open("cadastro", { animal: a.id })}
                  >
                    Editar cadastro
                  </Btn>
                </>
              )}
            </div>
          </>
        )}
        {tab === "Produção" && (
          <>
            {dairy(f).some((c) => c.id === a.id) &&
              add("leite", "Registrar ordenha")}
            <Rows rows={milk} render={(m) => <MilkLine m={m} individual />} />
          </>
        )}
        {tab === "Saúde" && (
          <>
            {add("tratamento", "Registrar manejo")}
            <Rows
              rows={health}
              render={(h) => <HealthLine h={h} individual />}
            />
          </>
        )}
        {tab === "Alimentação" && (
          <>
            <Rows
              rows={moves}
              render={(m) => (
                <Line
                  title={stockInfo(f, m.item).name}
                  detail={join(dateBR(m.date), m.kind)}
                  end={
                    num(Math.abs(m.qty), 3) + " " + stockInfo(f, m.item).unit
                  }
                />
              )}
            />
            <p className="hint">
              Consumos registrados por lote ficam em Nutrição e estoque.
            </p>
          </>
        )}
        {["Reprodução", "Pesagens", "Movimentações"].includes(tab) && (() => {
          const repro = tab === "Reprodução" ? cowReproduction(f, a.id) : null;
          return (
            <>
              {tab === "Pesagens"
                ? add("pesagem", "Pesar animal")
                : tab === "Reprodução"
                  ? add("evento", "Registrar evento")
                  : null}
              {repro &&
                (repro.averageInterval !== null ||
                  repro.averageService !== null ||
                  repro.expectedCalving ||
                  repro.pendingDiagnosis) && (
                  <div className="repro-preview" style={{ marginBottom: 16 }}>
                    {repro.averageInterval !== null && (
                      <div>
                        <small>Intervalo entre partos</small>
                        <strong>{num(repro.averageInterval, 1)} dias</strong>
                      </div>
                    )}
                    {repro.averageService !== null && (
                      <div>
                        <small>Período de serviço</small>
                        <strong>{num(repro.averageService, 1)} dias</strong>
                      </div>
                    )}
                    {repro.expectedCalving && (
                      <div>
                        <small>
                          Parto (
                          {repro.expectedCalving.confirmed
                            ? "confirmado"
                            : "estimado"}
                          )
                        </small>
                        <strong>{dateBR(repro.expectedCalving.expected)}</strong>
                      </div>
                    )}
                    {repro.expectedCalving?.needsDryOff && (
                      <div>
                        <small>Secagem prevista</small>
                        <strong>{dateBR(repro.expectedCalving.dryOff)}</strong>
                      </div>
                    )}
                    {repro.pendingDiagnosis && (
                      <div>
                        <small>Diagnóstico pendente</small>
                        <strong>{repro.pendingDiagnosis.daysSince} dias</strong>
                      </div>
                    )}
                  </div>
                )}
              <Rows
                rows={selections}
                render={(e) => (
                  <Line
                    title={e.weight ? num(e.weight) + " kg" : e.kind}
                    detail={join(
                      dateBR(e.date),
                      e.notes,
                      e.by,
                      e.due && "Previsão " + dateBR(e.due),
                    )}
                  />
                )}
              />
            </>
          );
        })()}
        {tab === "Histórico" && (
          <Rows
            rows={history}
            render={(x) => (
              <Line title={x.text} detail={join(dateBR(x.date), x.by)} />
            )}
          />
        )}
      </div>
    </Sheet>
  );
}
function HealthPage() {
  const { f, clock } = useFarm();
  const [only, setOnly] = useState(false);
  const list = ordered(
    f.health.filter((h) => !only || (h.first <= clock && clock < h.until)),
  );
  return (
    <Panel
      title="Ficha sanitária"
      actions={<Add kind="tratamento" label="Registrar manejo" />}
    >
      <label className="checkline">
        <input
          type="checkbox"
          checked={only}
          onChange={(e) => setOnly(e.target.checked)}
        />
        Somente carência ativa para leite
      </label>
      <Rows
        rows={list}
        render={(h) => <HealthLine h={h} />}
        empty={
          only
            ? "Nenhuma carência ativa registrada."
            : "Nenhum manejo registrado."
        }
      />
    </Panel>
  );
}
function Breeding() {
  const { f, open } = useFarm();
  const today = day();
  const repro = reproductionSummary(f, today);
  return (
    <div className="stack">
      <Panel title="Indicadores reprodutivos">
        <div className="metrics">
          <Metric
            name="Intervalo entre partos"
            value={
              repro.averageInterval === null
                ? "Sem base"
                : num(repro.averageInterval, 1) + " d"
            }
          />
          <Metric
            name="Período de serviço"
            value={
              repro.averageService === null
                ? "Sem base"
                : num(repro.averageService, 1) + " d"
            }
          />
          <Metric
            name="Partos previstos"
            value={String(repro.calvings.length)}
          />
        </div>
        {!!repro.diagnoses.length && (
          <div className="repro-group">
            <h3 className="repro-subtitle">
              Diagnósticos pendentes (30+ dias após cobertura)
            </h3>
            {repro.diagnoses.map((d) => (
              <Line
                key={d.animal}
                title={d.name}
                detail={"Cobertura em " + dateBR(d.serviceDate)}
                end={
                  <span className="end-stack">
                    <span>{d.daysSince} dias</span>
                    <span
                      className={
                        d.daysSince >= 60 ? "badge danger" : "badge amber"
                      }
                    >
                      {d.daysSince >= 60 ? "Atrasado" : "Pendente"}
                    </span>
                  </span>
                }
                action={() =>
                  open("ficha", { animal: d.animal, tab: "Reprodução" })
                }
              />
            ))}
          </div>
        )}
        {!!repro.dryOffs.length && (
          <div className="repro-group">
            <h3 className="repro-subtitle">
              Secagens previstas (60 dias antes do parto)
            </h3>
            {repro.dryOffs.map((c) => {
              const overdue = c.dryOff < today;
              const soon = !overdue && c.dryOff <= offsetDay(today, 14);
              return (
                <Line
                  key={"dry-" + c.animal}
                  title={c.name}
                  detail={"Parto previsto em " + dateBR(c.expected)}
                  end={
                    <span className="end-stack">
                      <span>{dateBR(c.dryOff)}</span>
                      <span
                        className={
                          overdue
                            ? "badge danger"
                            : soon
                              ? "badge amber"
                              : "badge muted"
                        }
                      >
                        {overdue
                          ? "Atrasada"
                          : soon
                            ? "Próxima"
                            : "Programada"}
                      </span>
                    </span>
                  }
                  action={() =>
                    open("ficha", { animal: c.animal, tab: "Reprodução" })
                  }
                />
              );
            })}
          </div>
        )}
        {!!repro.calvings.length && (
          <div className="repro-group">
            <h3 className="repro-subtitle">
              Previsões de parto (gestação de 283 dias)
            </h3>
            {repro.calvings.map((c) => {
              const overdue = c.expected < today;
              const soon = !overdue && c.expected <= offsetDay(today, 15);
              return (
                <Line
                  key={c.animal}
                  title={c.name}
                  detail={join(
                    c.confirmed
                      ? "Gestação confirmada"
                      : "Estimativa por cobertura",
                    c.needsDryOff && "Secar em " + dateBR(c.dryOff),
                  )}
                  end={
                    <span className="end-stack">
                      <span>{dateBR(c.expected)}</span>
                      <span
                        className={
                          overdue
                            ? "badge danger"
                            : soon
                              ? "badge amber"
                              : c.confirmed
                                ? "badge"
                                : "badge muted"
                        }
                      >
                        {overdue
                          ? "Atrasada"
                          : soon
                            ? "Próxima"
                            : c.confirmed
                              ? "Confirmada"
                              : "Estimada"}
                      </span>
                    </span>
                  }
                  action={() =>
                    open("ficha", { animal: c.animal, tab: "Reprodução" })
                  }
                />
              );
            })}
          </div>
        )}
      </Panel>
      <Panel
        title="Eventos reprodutivos"
        actions={<Add kind="evento" label="Registrar evento" />}
      >
        <Rows
          rows={ordered(f.events.filter((x) => reproduction(x.kind)))}
          render={(e) => (
            <Line
              title={join(animalName(f, e.animal), e.kind)}
              detail={join(
                dateBR(e.date),
                e.notes,
                e.by,
                e.due && "Previsão " + dateBR(e.due),
              )}
            />
          )}
        />
      </Panel>
    </div>
  );
}
function Feed() {
  const { f, money, open, canWrite, notice } = useFarm();
  const [copiedDiet, setCopiedDiet] = useState("");
  const forages = forageSummary(f);
  return (
    <div className="stack">
      <Panel
        title="Controle de silos e volumosos"
        actions={<Add kind="insumo" label="Cadastrar volumoso" />}
      >
        <Rows
          rows={forages.map((r) => ({ ...r, id: r.item.id }))}
          empty="Cadastre silagem, feno ou outros itens do grupo Volumoso para acompanhar autonomia em dias, qualidade e perdas."
          render={(r) => {
            const pct =
              r.autonomyDays !== null
                ? Math.min(100, Math.round((r.autonomyDays / 45) * 100))
                : 0;
            const badgeClass =
              r.status === "critico"
                ? "badge danger"
                : r.status === "atencao"
                  ? "badge amber"
                  : r.status === "confortavel"
                    ? "badge"
                    : "badge muted";
            const statusText =
              r.status === "critico"
                ? "Crítico (<15d)"
                : r.status === "atencao"
                  ? "Atenção (<30d)"
                  : r.status === "confortavel"
                    ? "Confortável"
                    : "Sem consumo";
            const meterClass =
              r.status === "critico"
                ? "danger"
                : r.status === "atencao"
                  ? "amber"
                  : "";
            return (
              <div className="paddock-card">
                <div className="paddock-head">
                  <div className="title">
                    <strong>{join(r.item.name, r.item.lot)}</strong>
                    <small>
                      {join(
                        num(r.quantity, 2) + " " + r.item.unit + " em estoque",
                        r.item.location,
                        r.item.quality && "Qualidade " + r.item.quality,
                        r.losses > 0 &&
                          "Perdas: " +
                            num(r.losses, 2) +
                            " " +
                            r.item.unit +
                            " (" +
                            num(r.lossPercent, 1) +
                            "%)",
                      )}
                    </small>
                  </div>
                  <span className="end-stack">
                    <strong>
                      {r.autonomyDays === null
                        ? "—"
                        : num(r.autonomyDays, 1) + " dias"}
                    </strong>
                    <span className={badgeClass}>{statusText}</span>
                  </span>
                </div>
                {r.autonomyDays !== null && (
                  <div className="meter" aria-hidden>
                    <span className={meterClass} style={{ width: pct + "%" }} />
                  </div>
                )}
                <div className="paddock-meta">
                  <small>
                    {r.dailyRate !== null
                      ? r.basis +
                        " · " +
                        num(r.dailyRate, 2) +
                        " " +
                        r.item.unit +
                        "/dia"
                      : r.basis}
                  </small>
                  {canWrite("silo") && (
                    <Btn
                      className="compact"
                      onClick={() => open("silo", { item: r.item.id })}
                    >
                      <SlidersHorizontal size={16} />
                      Editar silo
                    </Btn>
                  )}
                </div>
              </div>
            );
          }}
        />
      </Panel>
      <Panel
        title="Estoque"
        actions={<Add kind="insumo" label="Cadastrar item" />}
      >
        <Rows
          rows={f.stock}
          empty="Cadastre ingredientes, volumosos e outros insumos."
          render={(item) => {
            const b = balance(f, item.id),
              consumed = sum(
                f.moves.filter(
                  (m) =>
                    m.item === item.id &&
                    m.kind === "Consumo" &&
                    inPeriod(m.date, offsetDay(day(), -6), day()),
                ),
                (m) => -m.qty,
              );
            return (
              <Line
                title={join(item.name, item.lot)}
                detail={join(
                  item.kind,
                  item.location,
                  item.quality && "Qualidade " + item.quality,
                  money && moneyPer(b.price) + "/" + item.unit,
                  item.expires && "Validade " + dateBR(item.expires),
                  consumed > 0 &&
                    num((b.quantity * 7) / consumed, 1) +
                      " dias de estoque pela média de 7 dias",
                )}
                end={
                  <span
                    className={
                      item.minimum && b.quantity <= item.minimum ? "warn" : ""
                    }
                  >
                    {num(b.quantity, 3)} {item.unit}
                  </span>
                }
              />
            );
          }}
        />
      </Panel>
      <Panel
        title="Movimentações"
        actions={<Add kind="movimento" label="Movimentar estoque" />}
      >
        <Rows
          rows={ordered(f.moves)}
          render={(m) => {
            const s = stockInfo(f, m.item);
            const linkedEntry =
              money && m.kind === "Compra"
                ? f.finance.find((e) => e.ref === "estoque:" + m.id)
                : undefined;
            return (
              <div className="line-inline-action">
                <Line
                  title={join(m.kind, s.name, s.lot)}
                  detail={join(
                    dateBR(m.date),
                    animalInfo(f, m.animal),
                    m.lot,
                    m.notes,
                    money && brl(Math.abs(m.qty) * m.price),
                  )}
                  end={num(m.qty, 3) + " " + s.unit}
                />
                {linkedEntry && (linkedEntry.receipt || canWrite("anexo")) && (
                  <button
                    type="button"
                    className={
                      linkedEntry.receipt
                        ? "icon receipt-btn attached"
                        : "icon receipt-btn"
                    }
                    title={
                      linkedEntry.receipt
                        ? "Ver comprovante"
                        : "Anexar comprovante"
                    }
                    aria-label={
                      linkedEntry.receipt
                        ? "Ver comprovante de " + s.name
                        : "Anexar comprovante de " + s.name
                    }
                    onClick={() =>
                      linkedEntry.receipt
                        ? open("comprovante", {
                            item: linkedEntry.id,
                            targetType: "entry",
                          })
                        : open("anexo", {
                            item: linkedEntry.id,
                            targetType: "entry",
                          })
                    }
                  >
                    {linkedEntry.receipt ? (
                      <FileCheck size={19} />
                    ) : (
                      <Paperclip size={18} />
                    )}
                  </button>
                )}
              </div>
            );
          }}
        />
      </Panel>
      <Panel title="Dietas" actions={<Add kind="dieta" label="Nova dieta" />}>
        <Rows
          rows={ordered(f.diets)}
          empty="Cadastre os ingredientes em kg para montar uma dieta."
          render={(x) => {
            const total = sum(x.items, (i) => i.quantity * i.unitCost),
              kg = sum(x.items, (i) => i.quantity);
            return (
              <details>
                <summary>
                  {join(x.name, x.group)}
                  <small>
                    {dateBR(x.date)} · {num(kg, 3)} kg/animal por dia{" "}
                    {money && (
                      <>
                        · {brl(total)}/dia · {moneyPer(total / kg)}/kg
                      </>
                    )}
                  </small>
                </summary>
                {x.items.map((i) => (
                  <Line
                    key={i.item}
                    title={stockInfo(f, i.item).name}
                    detail={join(
                      kg > 0 && num((i.quantity / kg) * 100, 1) + "% da mistura",
                      money ? moneyPer(i.unitCost) + "/kg" : "",
                    )}
                    end={num(i.quantity, 3) + " kg"}
                  />
                ))}
                <div className="actions diet-exports">
                  <Btn
                    className="compact"
                    onClick={() =>
                      exportDietFile(f, x, "pdf", money)
                        .then(() => notice("PDF da dieta baixado."))
                        .catch(() => notice("Não foi possível gerar o PDF."))
                    }
                  >
                    <FileText size={16} />
                    PDF
                  </Btn>
                  <Btn
                    className="compact"
                    onClick={() =>
                      exportDietFile(f, x, "xlsx", money)
                        .then(() => notice("Planilha Excel da dieta baixada."))
                        .catch(() => notice("Não foi possível gerar o Excel."))
                    }
                  >
                    <FileSpreadsheet size={16} />
                    Excel
                  </Btn>
                  <Btn
                    className="compact"
                    onClick={() =>
                      csv(
                        [
                          [
                            "Dieta",
                            "Vigência",
                            "Ingrediente",
                            "kg por dia",
                            ...(money ? ["R$ por kg"] : []),
                          ],
                          ...x.items.map((i) => [
                            x.name,
                            dateBR(x.date),
                            stockInfo(f, i.item).name,
                            i.quantity,
                            ...(money ? [i.unitCost] : []),
                          ]),
                        ],
                        "dieta",
                      )
                    }
                  >
                    <Download size={16} />
                    CSV
                  </Btn>
                  <Btn
                    className="compact"
                    onClick={async () => {
                      const text = dietSummaryText(f, x, money);
                      try {
                        await navigator.clipboard.writeText(text);
                        setCopiedDiet(x.id);
                        notice("Composição copiada para compartilhar.");
                        window.setTimeout(() => setCopiedDiet(""), 2200);
                      } catch {
                        notice("Não foi possível copiar automaticamente.");
                      }
                    }}
                  >
                    {copiedDiet === x.id ? (
                      <Check size={16} />
                    ) : (
                      <Copy size={16} />
                    )}
                    {copiedDiet === x.id ? "Copiado" : "Copiar"}
                  </Btn>
                </div>
              </details>
            );
          }}
        />
      </Panel>
    </div>
  );
}
function Sales() {
  const { f, open, canWrite } = useFarm();
  const availableNow = round(
    sum(f.milk, (m) => available(f, m)) - sum(f.sales, (s) => s.liters),
    3,
  );
  return (
    <Panel
      title="Entregas"
      actions={<Add kind="venda" label="Registrar venda" />}
    >
      <div className="metrics">
        <Metric
          name="Saldo comercializável"
          value={vol(Math.max(0, availableNow))}
        />
        <Metric
          name="Volume entregue"
          value={vol(sum(f.sales, (s) => s.liters))}
        />
      </div>
      {shortage(f) && (
        <p className="warning">
          Há entregas acima do volume liberado. Confira as ordenhas, os
          tratamentos e as entregas com o responsável.
        </p>
      )}
      <Rows
        rows={ordered(f.sales)}
        empty="Nenhuma entrega registrada."
        render={(s) => (
          <div className="line-inline-action">
            <Line
              title={s.customer}
              detail={join(
                dateBR(s.date),
                vol(s.liters),
                moneyPer(s.price) + "/L",
              )}
              end={brl(round(s.liters * s.price))}
            />
            {(s.receipt || canWrite("anexo")) && (
              <button
                type="button"
                className={
                  s.receipt ? "icon receipt-btn attached" : "icon receipt-btn"
                }
                title={s.receipt ? "Ver comprovante" : "Anexar comprovante"}
                aria-label={
                  s.receipt
                    ? "Ver comprovante de " + s.customer
                    : "Anexar comprovante de " + s.customer
                }
                onClick={() =>
                  s.receipt
                    ? open("comprovante", {
                        item: s.id,
                        targetType: "delivery",
                      })
                    : open("anexo", { item: s.id, targetType: "delivery" })
                }
              >
                {s.receipt ? <FileCheck size={19} /> : <Paperclip size={18} />}
              </button>
            )}
          </div>
        )}
      />
    </Panel>
  );
}
function Profile() {
  const { data, f, open, example, setExample, money } = useFarm();
  return (
    <div className="stack">
      <Panel
        title="Produtor"
        actions={<Btn onClick={() => open("perfil")}>Editar perfil</Btn>}
      >
        <Line
          title={data.owner || "Nome não informado"}
          detail={f.name || "Sem fazenda"}
        />
        <p className="hint">
          {example
            ? "Dados de exemplo. Alterações temporárias."
            : data.cloud && !data.cloud.privateIds.includes(f.id)
              ? "Os lançamentos desta conta são sincronizados quando há conexão."
              : "Seus registros ficam neste navegador. Mantenha uma cópia em local seguro."}
        </p>
        <div className="actions">
          <Btn onClick={() => backup(data)}>
            <Download size={18} />
            Exportar meus dados
          </Btn>
          <Btn onClick={() => setExample(!example)}>
            {example ? "Sair do exemplo" : "Explorar exemplo"}
          </Btn>
        </div>
      </Panel>
      <NotificationSettings />
      {!example && <AccountPanel />}
      {money && (
        <Panel title="Histórico de alterações">
          <Rows
            rows={f.audit.slice().reverse()}
            empty="Ainda não há alterações."
            render={(e) => (
              <Line
                title={e.text}
                detail={join(new Date(e.at).toLocaleString("pt-BR"), e.by)}
              />
            )}
          />
        </Panel>
      )}
    </div>
  );
}
function PeriodPage({ page }: { page: string }) {
  const params = new URLSearchParams(location.hash.split("?")[1]);
  const initial = params.get("de") || "",
    final = params.get("ate") || "";
  const { f, open, money: financial, canWrite } = useFarm(),
    [start, from] = useState(
      validDate(initial) ? initial : day().slice(0, 8) + "01",
    ),
    [end, until] = useState(validDate(final) ? final : day()),
    [account, setAccount] = useState("Todas");
  const within = (r: RecordMeta) => inPeriod(r.date, start, end),
    t = totals(f, start, end);
  const finance = ordered(f.finance.filter(within)),
    milk = ordered(f.milk.filter(within)),
    fin = page === "financeiro",
    report = page === "relatorios",
    production = page === "ordenha";
  const cashable = (x: (typeof finance)[number]) =>
    x.type !== "Custo econômico" && !x.paid;
  const paid = cashEntries(f.finance, start, end);
  const money =
    account === "Pagas"
      ? paid
      : account === "Pendentes"
        ? ordered(f.finance.filter(cashable))
        : finance;
  const byCow = new Map<string, number>();
  for (const m of milk)
    byCow.set(m.animal, (byCow.get(m.animal) || 0) + m.liters);
  const ranking = f.animals
    .filter((a) => byCow.has(a.id))
    .map((a) => ({
      id: a.id,
      name: [a.name, a.tag].filter(Boolean).join(" · "),
      liters: round(byCow.get(a.id)!, 3),
    }))
    .sort((a, b) => b.liters - a.liters);
  const invalid = !start || !end || start > end || end > day();
  return (
    <div className="stack period-page">
      <div className="range">
        <RangeDate label="De" value={start} set={from} />
        <RangeDate label="Até" value={end} set={until} />
        {fin ? (
          <Add kind="dinheiro" label="Novo lançamento" />
        ) : production ? (
          <Add kind="leite" label="Registrar ordenha" />
        ) : null}
      </div>
      {invalid ? (
        <p className="warning">Selecione um período válido até hoje.</p>
      ) : (
        <>
          {report && (
            <>
              <ReportExport start={start} end={end} />
              <div className="farm-summary-title">
                <h2>Resumo da fazenda</h2>
                <Btn onClick={() => window.print()}>
                  <Printer size={18} />
                  Imprimir resumo
                </Btn>
              </div>
            </>
          )}
          {report && (
            <h2 className="print-title">
              {f.name} · {dateBR(start)} a {dateBR(end)}
            </h2>
          )}
          {!fin && (
            <Panel title="Produção de leite">
              <div className="metrics">
                <Metric name="Produzido" value={vol(t.liters)} />
                <Metric name="Comercializável" value={vol(t.saleable)} />
                <Metric name="Consumo interno" value={vol(t.internal)} />
              </div>
              <Line
                title="Descarte e bloqueio sanitário"
                end={vol(t.discard)}
              />
              {t.reviewedInternal > 0 && (
                <p className="warning">
                  Revise {vol(t.reviewedInternal)} de consumo interno registrado
                  durante carência. Confira as ordenhas e avise o responsável.
                </p>
              )}
              {f.legacy && (
                <Line
                  title="Volume antigo sem rastreio"
                  end={vol(
                    sum(
                      milk.filter((m) => m.legacyAvailable !== undefined),
                      (m) => m.liters,
                    ),
                  )}
                />
              )}
            </Panel>
          )}
          {production && (
            <>
              <Chart f={f} start={start} end={end} />
              <Panel
                title="Ordenhas"
                actions={
                  <Btn
                    disabled={!milk.length}
                    onClick={() =>
                      csv(
                        [
                          [
                            "Data",
                            "Animal",
                            "Turno",
                            "Litros",
                            "Comercializável (L)",
                            "Responsável",
                          ],
                          ...milk.map((m) => [
                            m.date.length > 10
                              ? dateTime(m.date)
                              : dateBR(m.date),
                            animalName(f, m.animal),
                            m.shift,
                            m.liters,
                            available(f, m),
                            m.by,
                          ]),
                        ],
                        "ordenhas",
                      )
                    }
                  >
                    <Download size={18} />
                    CSV
                  </Btn>
                }
              >
                <Rows rows={milk} render={(m) => <MilkLine m={m} />} />
              </Panel>
            </>
          )}
          {financial && !production && (
            <>
              <Panel title="Resultado do período">
                <div className="metrics">
                  <Metric name="Receita bruta" value={brl(t.revenue)} />
                  <Metric name="Despesa operacional" value={brl(t.expense)} />
                  <Metric
                    name="Custo por litro"
                    value={t.cost === null ? "Sem base" : brl(t.cost)}
                  />
                </div>
                <Line title="Margem bruta" end={brl(t.revenue - t.expense)} />
                <Line
                  title="Saldo de caixa"
                  detail="Recebimentos menos pagamentos, incluindo investimentos pagos."
                  end={brl(t.cash)}
                />
                <details>
                  <summary>Como o custo foi calculado</summary>
                  <p>
                    Despesa operacional do período mais o custo das saídas do
                    estoque, divididos pelos litros produzidos. Compras de
                    estoque entram no caixa e só viram custo com a saída.
                    Investimentos e custos econômicos ficam separados.
                  </p>
                  <Line title="Saídas de estoque" end={brl(t.stockCost)} />
                  <Line title="Litros produzidos" end={vol(t.liters)} />
                  <Line
                    title="Investimentos lançados"
                    end={brl(t.investment)}
                  />
                  <Line title="Custos econômicos" end={brl(t.economic)} />
                  {t.cost === null && (
                    <p className="hint">
                      Informe produção e despesas para calcular o custo.
                    </p>
                  )}
                </details>
              </Panel>
              <Economics start={start} end={end} interactive={fin} />
              {fin && (
                <Panel
                  title="Lançamentos"
                  actions={
                    <select
                      aria-label="Situação da conta"
                      value={account}
                      onChange={(e) => setAccount(e.target.value)}
                    >
                      {["Todas", "Pendentes", "Pagas"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  }
                >
                  <p className="hint">
                    {account === "Pagas"
                      ? "Por data de pagamento ou recebimento. Inclui contas de períodos anteriores."
                      : account === "Pendentes"
                        ? "Todas as contas em aberto, inclusive de períodos anteriores."
                        : "Por data de competência."}
                  </p>
                  <Rows
                    rows={money}
                    render={(x) => (
                      <details>
                        <summary>
                          {join(x.description, brl(x.amount))}
                          <small>
                            {join(
                              dateBR(x.date),
                              x.type,
                              x.paid
                                ? "Pago em " + dateBR(x.paid)
                                : cashable(x)
                                  ? "Pendente · vence em " + dateBR(x.due)
                                  : "Sem desembolso",
                            )}
                          </small>
                        </summary>
                        <p>
                          {join(
                            x.category,
                            x.party,
                            x.method,
                            x.center,
                            animalInfo(f, x.animal),
                            x.by,
                          )}
                        </p>
                        <div className="actions">
                          {cashable(x) && canWrite("quitar") && (
                            <Btn onClick={() => open("quitar", { item: x.id })}>
                              <Check size={17} />
                              {x.type === "Receita"
                                ? "Marcar recebimento"
                                : "Marcar pagamento"}
                            </Btn>
                          )}
                          {(() => {
                            const linkedSale = x.ref.startsWith("venda:")
                              ? f.sales.find((s) => s.id === x.ref.slice(6))
                              : undefined;
                            const hasReceipt = !!(
                              x.receipt || linkedSale?.receipt
                            );
                            if (x.type === "Custo econômico") return null;
                            if (hasReceipt)
                              return (
                                <Btn
                                  className="compact"
                                  onClick={() =>
                                    open("comprovante", {
                                      item: x.id,
                                      targetType: "entry",
                                    })
                                  }
                                >
                                  <Paperclip size={16} />
                                  Ver comprovante
                                </Btn>
                              );
                            if (canWrite("anexo"))
                              return (
                                <Btn
                                  className="compact"
                                  onClick={() =>
                                    open(
                                      "anexo",
                                      linkedSale
                                        ? {
                                            item: linkedSale.id,
                                            targetType: "delivery",
                                          }
                                        : { item: x.id, targetType: "entry" },
                                    )
                                  }
                                >
                                  <Paperclip size={16} />
                                  Anexar comprovante
                                </Btn>
                              );
                            return null;
                          })()}
                          {!x.ref &&
                            canWrite("correcao") &&
                            !f.assets.some((a) => a.investment === x.id) && (
                              <Btn
                                onClick={() => open("correcao", { item: x.id })}
                              >
                                Corrigir valor
                              </Btn>
                            )}
                          {x.ref && (
                            <p className="hint">
                              Gerado automaticamente pela operação de origem.
                            </p>
                          )}
                        </div>
                      </details>
                    )}
                  />
                </Panel>
              )}
            </>
          )}
          {report && (
            <>
              <Panel title="Produção por animal">
                <Rows
                  rows={ranking}
                  render={(r) => <Line title={r.name} end={vol(r.liters)} />}
                />
              </Panel>
              {financial && (
                <Panel title="Planilhas do período">
                  <div className="actions">
                    <Btn
                      disabled={!finance.length}
                      onClick={() =>
                        csv(
                          [
                            [
                              "Data",
                              "Tipo",
                              "Categoria",
                              "Descrição",
                              "Valor (R$)",
                              "Pagamento",
                              "Centro de custo",
                            ],
                            ...finance.map((x) => [
                              dateBR(x.date),
                              x.type,
                              x.category,
                              x.description,
                              x.amount,
                              dateBR(x.paid),
                              x.center,
                            ]),
                          ],
                          "financeiro",
                        )
                      }
                    >
                      <Download size={18} />
                      Competência CSV
                    </Btn>
                    <Btn
                      disabled={!paid.length}
                      onClick={() =>
                        csv(
                          [
                            [
                              "Liquidação",
                              "Competência",
                              "Descrição",
                              "Movimento (R$)",
                            ],
                            ...paid.map((x) => [
                              dateBR(x.paid),
                              dateBR(x.date),
                              x.description,
                              x.type === "Receita" ? x.amount : -x.amount,
                            ]),
                          ],
                          "caixa",
                        )
                      }
                    >
                      <Download size={18} />
                      Caixa CSV
                    </Btn>
                    <Btn
                      disabled={!ranking.length}
                      onClick={() =>
                        csv(
                          [
                            ["Animal", "Litros", "De", "Até"],
                            ...ranking.map((x) => [
                              x.name,
                              x.liters,
                              dateBR(start),
                              dateBR(end),
                            ]),
                          ],
                          "producao",
                        )
                      }
                    >
                      <Download size={18} />
                      Produção CSV
                    </Btn>
                  </div>
                </Panel>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
export function Pages({ page }: { page: string }) {
  const { money } = useFarm();
  if (!money && ["financeiro", "vendas"].includes(page))
    return (
      <Panel>
        <Blank>
          Seu perfil não tem acesso aos dados financeiros desta fazenda.
        </Blank>
      </Panel>
    );
  if (page === "assistente") return <AssistantPage />;
  if (page === "fazendas") return <Farms />;
  if (page === "rebanho") return <Herd />;
  if (page === "sanidade") return <HealthPage />;
  if (page === "agenda") return <Tasks />;
  if (page === "reproducao") return <Breeding />;
  if (page === "nutricao") return <Feed />;
  if (page === "vendas") return <Sales />;
  if (page === "perfil") return <Profile />;
  if (["ordenha", "financeiro", "relatorios"].includes(page))
    return <PeriodPage page={page} />;
  return (
    <Panel>
      <nav className="more" aria-label="Todos os módulos">
        <Links items={nav} current={page} />
      </nav>
    </Panel>
  );
}
