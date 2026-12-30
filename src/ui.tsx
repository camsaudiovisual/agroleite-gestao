import {
  useEffect,
  useRef,
  type ReactNode,
  type ButtonHTMLAttributes,
  type ComponentType,
} from "react";
import {
  MessageCircleQuestionMark,
  AlertTriangle,
  ArrowUpRight,
  CalendarCheck,
  Check,
  ChevronRight,
  ClipboardList,
  FileDown,
  HeartPulse,
  Home,
  LandPlot,
  Milk,
  PackageOpen,
  Settings2,
  Wallet,
  ChartNoAxesCombined,
  Sprout,
  Store,
  X,
  Plus,
  Weight,
  NotebookText,
  Heart,
  HandCoins,
  BriefcaseBusiness,
} from "lucide-react";
import {
  active,
  day,
  dateBR,
  offsetDay,
  totals,
  num,
  sum,
  vol,
  brl,
  dairy,
  animalName,
  type Farm,
} from "./domain.ts";
import { saveEntry } from "./commands.ts";
import { useFarm, alerts } from "./context.ts";
import { NotificationSettings } from "./FieldTools.tsx";
import herdPhoto from "../assets/nelore.webp";
import profilePhoto from "../assets/porto-feliz.webp";
export function Cow({ size = 21 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden
    >
      <path d="M7 6Q4 6 4 2q2 3 5 2h6q3 1 5-2 0 4-3 4m0 1q3-2 6 0-1 4-5 3m-11-3Q4 5 1 7q1 4 5 3M7 6q-2 3 0 6l1 4m9-10q2 3 0 6l-1 4M9 10v1m6-1v1" />
      <rect x="6.5" y="15" width="11" height="7" rx="3.5" />
      <path d="M10 18.5h.1m3.8 0h.1" />
    </svg>
  );
}
export type NavItem = [string, string, ComponentType<{ size?: number }>];
export const nav: NavItem[] = [
  ["inicio", "Início", Home],
  ["fazendas", "Fazendas e piquetes", LandPlot],
  ["rebanho", "Rebanho", Cow],
  ["ordenha", "Ordenha", Milk],
  ["sanidade", "Manejo sanitário", HeartPulse],
  ["nutricao", "Nutrição e estoque", Sprout],
  ["reproducao", "Reprodução", Heart],
  ["agenda", "Agenda", CalendarCheck],
  ["financeiro", "Financeiro", Wallet],
  ["vendas", "Vendas de leite", HandCoins],
  ["relatorios", "Relatórios", ChartNoAxesCombined],
  ["assistente", "Assistente", MessageCircleQuestionMark],
  ["perfil", "Meu perfil", Settings2],
];
export function Brand({ href = "#inicio" }: { href?: string }) {
  return (
    <a className="brand" href={href} aria-label="AgroLeite, início">
      <img src="/marca.svg" alt="" />
      <strong>
        Agro<span>Leite</span>
      </strong>
    </a>
  );
}
export function Links({
  items,
  current,
}: {
  items: NavItem[];
  current: string;
}) {
  const { money } = useFarm();
  return items
    .filter(([k]) => money || !["financeiro", "vendas"].includes(k))
    .map(([path, label, Icon]) => (
      <a
        key={path}
        href={"#" + path}
        aria-current={path === current ? "page" : undefined}
      >
        <Icon size={21} />
        <span>{label}</span>
      </a>
    ));
}
export function Btn({
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={"btn " + className} {...props}>
      {children}
    </button>
  );
}
export function Add({
  kind,
  label,
  animal,
}: {
  kind: string;
  label: string;
  animal?: string;
}) {
  const { open, canWrite } = useFarm();
  if (!canWrite(kind)) return null;
  return (
    <Btn className="primary" onClick={() => open(kind, { animal })}>
      <Plus size={19} />
      {label}
    </Btn>
  );
}
export function Panel({
  title,
  actions,
  children,
  className = "",
}: {
  title?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={"panel " + className}>
      {(title || actions) && (
        <div className="panel-head">
          <h2>{title}</h2>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}
export function Blank({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}
export function Metric({ name, value }: { name: string; value: ReactNode }) {
  return (
    <div className="metric">
      <span>{name}</span>
      <strong>{value}</strong>
    </div>
  );
}
export function Line({
  title,
  detail,
  end,
  action,
}: {
  title: ReactNode;
  detail?: ReactNode;
  end?: ReactNode;
  action?: () => void;
}) {
  const content = (
    <>
      <span className="title">
        <strong>{title}</strong>
        {detail && <small>{detail}</small>}
      </span>
      {end && <span className="end">{end}</span>}
      {action && <ChevronRight size={18} />}
    </>
  );
  return action ? (
    <button type="button" className="line" onClick={action}>
      {content}
    </button>
  ) : (
    <div className="line">{content}</div>
  );
}
export function Sheet({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    { close } = useFarm();
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      id="modal"
      ref={dialog}
      aria-labelledby="dialog-label"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="inside">
        <div className="dialog-head">
          <h2 id="dialog-label">{title}</h2>
          <button
            type="button"
            className="icon"
            aria-label="Fechar"
            onClick={close}
          >
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function AlertList({
  showControls = false,
}: {
  showControls?: boolean;
}) {
  const { f, clock, open, close, money } = useFarm();
  const list = alerts(f, clock, money);
  return (
    <div className={showControls ? "stack" : undefined}>
      {showControls && <NotificationSettings collapsible />}
      {list.length ? (
        <div>
          {list.map((a) => (
            <Line
              key={a.id}
              title={
                <span className="warn">
                  <AlertTriangle size={18} />
                  {a.title}
                </span>
              }
              detail={a.description}
              action={() => {
                if (a.animal)
                  open("ficha", {
                    animal: a.animal,
                    tab:
                      a.page === "ordenha"
                        ? "Produção"
                        : a.page === "reproducao"
                          ? "Reprodução"
                          : "Saúde",
                  });
                else {
                  close();
                  location.hash = a.page;
                }
              }}
            />
          ))}
        </div>
      ) : (
        <Blank>Sem alertas de carência, reprodução, estoque ou vencimentos.</Blank>
      )}
    </div>
  );
}
export function Tasks({ short = false }: { short?: boolean }) {
  const { f, edit, notice, actor, canWrite } = useFarm();
  const list = f.tasks
    .filter((t) => !short || !t.done)
    .sort(
      (a, b) => Number(a.done) - Number(b.done) || a.date.localeCompare(b.date),
    );
  return (
    <Panel
      title={short ? "Próximas atividades" : "Tarefas"}
      actions={
        short ? (
          <a className="link" href="#agenda">
            Agenda <ChevronRight size={16} />
          </a>
        ) : (
          <Add kind="tarefa" label="Nova tarefa" />
        )
      }
    >
      {list.length ? (
        list.slice(0, short ? 4 : undefined).map((t) => (
          <label key={t.id} className="line task">
            <input
              type="checkbox"
              checked={t.done}
              disabled={!canWrite("concluir")}
              onChange={() =>
                edit("Tarefa · " + t.title, (x, d) => {
                  const form = new FormData();
                  form.set("done", t.done ? "0" : "1");
                  saveEntry(
                    x,
                    d,
                    { kind: "concluir", item: t.id },
                    form,
                    actor,
                  );
                }).catch((e) => notice(e.message))
              }
            />
            <span className="title">
              <strong>{t.title}</strong>
              <small>
                {t.date === day() ? "Hoje" : dateBR(t.date)}{" "}
                {t.animal && " · " + animalName(f, t.animal)}
              </small>
            </span>
          </label>
        ))
      ) : (
        <Blank>Nenhuma tarefa agendada.</Blank>
      )}
    </Panel>
  );
}
function Onboarding() {
  const { f, open, setExample } = useFarm();
  const steps: [string, string, string, boolean][] = [
    [
      "Cadastre sua fazenda",
      "Nome, município e área da propriedade.",
      "fazenda",
      !!f.name,
    ],
    [
      "Adicione o rebanho",
      "Identifique cada animal pelo brinco.",
      "animal",
      !!f.animals.length,
    ],
    [
      "Registre a primeira ordenha",
      "Informe os litros produzidos por vaca.",
      "leite",
      !!f.milk.length,
    ],
    [
      "Lance uma despesa",
      "Inclua os gastos da produção.",
      "dinheiro",
      f.finance.some((e) => e.type === "Despesa") ||
        f.moves.some((m) => m.qty < 0),
    ],
  ];
  const done = steps.filter((s) => s[3]).length,
    first = steps.findIndex((s) => !s[3]);
  return (
    <section className="intro panel">
      <div className="photo">
        <img
          src={herdPhoto}
          alt="Rebanho Nelore no pasto"
          fetchPriority="high"
        />
      </div>
      <div className="guide">
        <h2>Quanto custa produzir um litro de leite?</h2>
        <p>
          Registre as ordenhas e os gastos da fazenda para acompanhar o custo
          por litro.
        </p>
        <div className="progress-label">
          <strong>Comece por aqui</strong>
          <span>{done} de 4 concluídos</span>
        </div>
        <progress max="4" value={done} aria-label="Etapas concluídas" />
        <ol>
          {steps.map(([title, detail, kind, complete], i) => (
            <li
              key={kind}
              className={complete ? "checked" : i === first ? "next" : ""}
            >
              <button
                type="button"
                onClick={() => {
                  if (complete)
                    location.hash = [
                      "fazendas",
                      "rebanho",
                      "ordenha",
                      "financeiro",
                    ][i];
                  else open(kind);
                }}
              >
                <span className="number">
                  {complete ? <Check size={16} /> : i + 1}
                </span>
                <span className="title">
                  <strong>{title}</strong>
                  <small>{detail}</small>
                </span>
                {i === first && (
                  <span className="start">
                    {done ? "Continuar" : "Começar"}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ol>
        <button className="link demo" onClick={() => setExample(true)}>
          Explorar fazenda de exemplo <ArrowUpRight size={17} />
        </button>
      </div>
    </section>
  );
}
export function Quick() {
  const { open, f, setExample, money } = useFarm();
  const addKind = !f.name
    ? "fazenda"
    : !f.animals.length
      ? "animal"
      : "registrar";
  const label =
    addKind === "fazenda"
      ? "Cadastrar fazenda"
      : addKind === "animal"
        ? "Cadastrar animal"
        : "Registrar";
  const quick: NavItem[] = [
    ["rebanho", "Rebanho", Cow],
    ["sanidade", "Manejo", HeartPulse],
    ["financeiro", "Financeiro", HandCoins],
    ["relatorios", "Relatórios", ChartNoAxesCombined],
  ];
  return (
    <section className="quick">
      <h2>Acesso rápido</h2>
      <div className="tiles">
        {quick
          .filter(([kind]) => money || kind !== "financeiro")
          .map(([kind, name, Icon]) => (
            <a key={kind} href={"#" + kind}>
              <Icon size={29} />
              {name}
              <ChevronRight className="arrow" size={18} />
            </a>
          ))}
      </div>
      <Btn className="primary mobile-register" onClick={() => open(addKind)}>
        <Plus size={20} />
        {label}
      </Btn>
      {!f.name && (
        <button
          className="link mobile-example"
          onClick={() => setExample(true)}
        >
          Explorar fazenda de exemplo <ArrowUpRight size={17} />
        </button>
      )}
    </section>
  );
}
export function QuickSheet() {
  const { open, canWrite } = useFarm();
  const items: NavItem[] = [
    ["leite", "Ordenha", Milk],
    ["animal", "Animal", Cow],
    ["tratamento", "Manejo sanitário", HeartPulse],
    ["pesagem", "Pesagem", Weight],
    ["movimento", "Alimentação", PackageOpen],
    ["piqueteManejo", "Manejo de piquete", LandPlot],
    ["evento", "Reprodução", Heart],
    ["dinheiro", "Receita ou despesa", Wallet],
    ["tarefa", "Tarefa", ClipboardList],
  ];
  return (
    <Sheet title="Registrar">
      {items
        .filter(([kind]) => canWrite(kind))
        .map(([type, label, Icon]) => (
          <Line
            key={type}
            action={() => open(type)}
            title={
              <span className="with-icon">
                <Icon size={21} />
                {label}
              </span>
            }
          />
        ))}
    </Sheet>
  );
}
export function Chart({
  f,
  start,
  end,
}: {
  f: Farm;
  start?: string;
  end: string;
}) {
  const days = Array.from({ length: 7 }, (_, i) =>
      offsetDay(end, i - 6),
    ).filter((d) => !start || d >= start),
    values = days.map((d) =>
      sum(
        f.milk.filter((m) => m.date.slice(0, 10) === d),
        (m) => m.liters,
      ),
    ),
    max = Math.max(1, ...values);
  return (
    <Panel
      title={
        days.length === 1
          ? "Produção do dia (L)"
          : "Produção em " + days.length + " dias (L)"
      }
      actions={
        <a className="link" href="#ordenha">
          Ordenhas <ChevronRight size={16} />
        </a>
      }
    >
      {values.some(Boolean) ? (
        <div
          className="chart"
          role="list"
          aria-label="Litros produzidos por dia"
        >
          {days.map((d, i) => (
            <div
              key={d}
              className="column"
              role="listitem"
              title={dateBR(d) + " · " + vol(values[i])}
            >
              <b>{num(values[i], 1)}</b>
              <div>
                <span style={{ height: (values[i] / max) * 100 + "%" }} />
              </div>
              <small>
                {d === day() ? <strong>Hoje</strong> : dateBR(d).slice(0, 5)}
              </small>
            </div>
          ))}
        </div>
      ) : (
        <Blank>
          Sem ordenhas de {dateBR(days[0])} a {dateBR(end)}.
        </Blank>
      )}
    </Panel>
  );
}
export function HomePage() {
  const { f, open, money, canWrite } = useFarm();
  const [today, month] = [day(), day().slice(0, 8) + "01"];
  const t = totals(f, today, today),
    p = totals(f, month, today),
    cows = dairy(f).length;
  if (!f.name || (!f.milk.length && !f.legacy && money && canWrite("animal")))
    return (
      <div className="welcome">
        <Onboarding />
        <Quick />
      </div>
    );
  return (
    <div className="overview">
      <div className="stack production">
        <section className="panel summary">
          <div className="cover">
            <img src={profilePhoto} alt="" />
            <div>
              <span>Produção de hoje</span>
              <strong>{vol(t.liters)}</strong>
              <span>{vol(t.saleable)} comercializáveis hoje</span>
            </div>
          </div>
          {money && (
            <a href="#financeiro" className="cost">
              <strong>Custo operacional por litro</strong>
              <b>{p.cost === null ? "Sem base" : brl(p.cost)}</b>
              <ChevronRight size={18} />
              <small>
                De {dateBR(month)} a {dateBR(today)}
              </small>
            </a>
          )}
          <div className="summary-body">
            <div className="metrics">
              <Metric name="Rebanho ativo" value={active(f).length} />
              <Metric name="Em lactação" value={cows} />
              <Metric
                name="Média por vaca hoje"
                value={cows && t.liters ? vol(t.liters / cows) : "—"}
              />
            </div>
            {t.legacy > 0 && (
              <p className="hint">
                Há ordenha antiga sem rastreio sanitário. Confira em Ordenha.
              </p>
            )}
            <Add kind="leite" label="Registrar ordenha" />
          </div>
        </section>
        <Chart f={f} end={today} />
      </div>
      <div className="stack rail">
        {money &&
          canWrite("dinheiro") &&
          !f.finance.some((e) => e.type === "Despesa") &&
          !f.moves.some((m) => m.qty < 0) && (
            <Panel title="Falta uma etapa">
              <p className="hint">
                Registre uma despesa para ver o custo por litro.
              </p>
              <div className="actions">
                <Add kind="dinheiro" label="Lançar despesa" />
              </div>
            </Panel>
          )}
        <Panel title="Alertas" className="alerts">
          <AlertList />
        </Panel>
        <Tasks short />
        {money && (
          <Panel
            title="Caixa do mês"
            actions={
              <a className="link" href="#financeiro">
                Ver <ChevronRight size={16} />
              </a>
            }
          >
            <Line title="Saldo realizado" end={brl(p.cash)} />
          </Panel>
        )}
        {canWrite("leite") && (
          <Btn onClick={() => open("registrar")}>
            <Plus size={20} />
            Novo registro
          </Btn>
        )}
      </div>
    </div>
  );
}
