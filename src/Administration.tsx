import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  ChevronRight,
  CircleHelp,
  LogOut,
  Moon,
  Search,
  Sun,
  Users,
  X,
} from "lucide-react";
import {
  ApiError,
  endpoint,
  errorText,
  matchesAccount,
  session,
  signOut,
  type User,
} from "./api.ts";
import { brl, dateBR, day, num, offsetDay } from "./domain.ts";
import { Brand, Btn, Panel, Blank } from "./ui.tsx";
import { CivilDate } from "./CivilDate.tsx";
import { Update } from "./offline.tsx";
import { NextPage, PaymentList, Usage } from "./SubscriptionPanel.tsx";
import {
  calendar,
  dueDay,
  nextDue,
  parseCents,
  subscriptionStatuses,
  statusReadOnly,
  type Client,
  type Overview,
  type Payment,
  type Plan,
  type Results,
  type Status,
  type SupportRequest,
} from "./subscriptions.ts";
import "./administration.css";

type Save = (message: string) => void;
type Modal = { client: Client } | { plan: Plan } | { ticket: SupportRequest };
const topics: Record<string, string> = {
  suporte: "Suporte",
  cadastro: "Cadastro",
  assinatura: "Assinatura",
  privacidade: "Privacidade",
  exclusao: "Exclusão de conta",
};
const ticketStates = {
  aberto: "Aberto",
  respondido: "Respondido",
  concluido: "Concluído",
};
const statuses = Object.entries(subscriptionStatuses);
const price = (cents: number | null) =>
  cents === null ? "A definir" : brl(cents / 100);
function responseError(error: unknown) {
  if (error instanceof ApiError && [401, 403].includes(error.status))
    location.replace("/painel");
  return errorText(error);
}
function Resource<T>({
  path,
  children,
}: {
  path: string;
  children: (data: T) => ReactNode;
}) {
  const [result, set] = useState<{ key: string; data?: T; error?: string }>();
  const [count, retry] = useState(0);
  useEffect(() => {
    let live = true;
    endpoint<T>(path)
      .then((data) => {
        if (live) set({ key: path, data });
      })
      .catch((e) => {
        if (live) set({ key: path, error: responseError(e) });
      });
    return () => {
      live = false;
    };
  }, [path, count]);
  if (!result || result.key !== path)
    return (
      <p role="status" className="hint">
        Consultando dados…
      </p>
    );
  if (result.error)
    return (
      <div className="stack">
        <p role="alert" className="warning">
          {result.error}
        </p>
        <Btn
          onClick={() => {
            set(undefined);
            retry((v) => v + 1);
          }}
        >
          Tentar novamente
        </Btn>
      </div>
    );
  return <>{children(result.data!)}</>;
}
function Editor({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className="commercial-editor"
      aria-labelledby="com-title"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="inside stack">
        <div className="dialog-head">
          <h2 id="com-title">{title}</h2>
          <button
            type="button"
            className="icon"
            aria-label="Fechar"
            onClick={close}
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function Write({
  path,
  id,
  revision,
  values,
  button,
  done,
  children,
  success,
  lock,
}: {
  path: string;
  id: string;
  revision: number;
  values: (data: FormData) => object;
  button: string;
  done: Save;
  children: ReactNode;
  success: string;
  lock: (saving: boolean) => void;
}) {
  const [error, fail] = useState(""),
    [busy, saving] = useState(false);
  return (
    <form
      className="form"
      aria-busy={busy}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const fields = new FormData(e.currentTarget);
        fail("");
        saving(true);
        lock(true);
        try {
          await endpoint("comercial/" + path, {
            id,
            revision,
            reason: fields.get("reason"),
            ...values(fields),
          });
          done(success);
        } catch (e) {
          fail(responseError(e));
        } finally {
          saving(false);
          lock(false);
        }
      }}
    >
      {children}
      {path !== "chamado" && (
        <label className="field full">
          Justificativa
          <input
            required
            minLength={3}
            maxLength={300}
            name="reason"
            placeholder="Motivo para o histórico"
          />
        </label>
      )}
      {error && (
        <p className="warning full" role="alert">
          {error}
        </p>
      )}
      <Btn className="primary full" type="submit" disabled={busy}>
        {busy ? "Salvando…" : button}
      </Btn>
    </form>
  );
}
type EditProps = { done: Save; lock: (saving: boolean) => void };
function PlanForm({ plan, done, lock }: EditProps & { plan: Plan }) {
  const limits = [
    ["animals", "Animais ativos", 1, 100000],
    ["farms", "Fazendas", 1, 1000],
    ["users", "Pessoas", 1, 10000],
    ["trial_days", "Dias de teste", 0, 365],
  ] as const;
  return (
    <>
      <p className="hint">
        Os limites valem para todos os assinantes do plano. Uma redução preserva
        o histórico e impede novos cadastros acima do limite.
      </p>
      <Write
        path="plano"
        id={plan.id}
        revision={plan.revision}
        done={done}
        lock={lock}
        button="Salvar plano"
        success="Plano atualizado."
        values={(d) => ({
          ...Object.fromEntries(
            limits.map(([name]) => [name, Number(d.get(name))]),
          ),
          monthly_cents: parseCents(String(d.get("monthly_cents"))),
          yearly_cents: parseCents(String(d.get("yearly_cents"))),
        })}
      >
        {limits.map(([name, title, min, max]) => (
          <label key={name} className="field">
            {title}
            <input
              name={name}
              type="number"
              inputMode="numeric"
              required
              min={min}
              max={max}
              step={1}
              defaultValue={plan[name]}
            />
          </label>
        ))}
        {(["monthly_cents", "yearly_cents"] as const).map((name) => (
          <label key={name} className="field">
            {name === "monthly_cents" ? "Mensal (R$)" : "Anual (R$)"}
            <input
              inputMode="decimal"
              placeholder="A definir"
              name={name}
              defaultValue={
                plan[name] === null
                  ? ""
                  : (plan[name] / 100).toFixed(2).replace(".", ",")
              }
            />
          </label>
        ))}
        <p className="hint full">
          Deixe o preço em branco se ainda não foi definido. A edição não faz
          cobranças.
        </p>
      </Write>
    </>
  );
}
function SupportForm({
  ticket: t,
  done,
  lock,
}: EditProps & { ticket: SupportRequest }) {
  return (
    <>
      <div>
        <strong>{t.nome}</strong>
        <p className="hint">
          {t.email} · {dateBR(calendar(t.criado_em))}
        </p>
      </div>
      <p className="ticket-copy">{t.descricao}</p>
      {t.situacao === "concluido" ? (
        <div>
          <h3>Resposta enviada</h3>
          <p className="ticket-copy">{t.resposta}</p>
        </div>
      ) : (
        <Write
          path="chamado"
          id={t.id}
          revision={t.revision}
          lock={lock}
          done={done}
          button="Enviar resposta"
          success="Resposta disponível no perfil do titular."
          values={(d) => ({ status: d.get("status"), answer: d.get("answer") })}
        >
          <label className="field full">
            Resposta ao titular
            <textarea
              name="answer"
              rows={5}
              required
              maxLength={2000}
              defaultValue={t.resposta || ""}
            />
          </label>
          <label className="field full">
            Situação do chamado
            <select name="status">
              <option value="respondido">Respondido</option>
              {t.assunto !== "exclusao" && (
                <option value="concluido">Concluído</option>
              )}
            </select>
          </label>
          {t.assunto === "exclusao" && (
            <p className="warning full">
              Trate o pedido pelo procedimento de privacidade. Enviar a resposta
              mantém a conta e o pedido.
            </p>
          )}
        </Write>
      )}
    </>
  );
}
function ClientForm({
  client: s,
  plans,
  done,
  lock,
}: EditProps & { client: Client; plans: Plan[] }) {
  const [tab, pick] = useState("assinatura"),
    [page, change] = useState(1);
  const [status, update] = useState<Status>(s.status),
    [planId, choose] = useState(s.plan_id);
  const plan = plans.find((p) => p.id === s.plan_id)!;
  const next = plans.find((p) => p.id === planId)!;
  const expiry = dueDay(s.due_at);
  const defaultDue = nextDue(s.cycle, expiry > day() ? expiry : day());
  const [busy, setBusy] = useState(false);
  const hold = (v: boolean) => {
    setBusy(v);
    lock(v);
  };
  return (
    <>
      <div>
        <p className="hint">{s.email}</p>
        <Usage plan={plan} subscription={s} />
      </div>
      <div className="tabs">
        {[
          ["assinatura", "Assinatura"],
          ["pagamento", "Pagamento"],
          ["historico", "Histórico"],
        ].map(([id, title]) => (
          <button
            key={id}
            aria-pressed={tab === id}
            onClick={() => pick(id)}
            disabled={busy}
          >
            {title}
          </button>
        ))}
      </div>
      {tab === "assinatura" && (
        <Write
          key={tab}
          id={s.organization_id}
          revision={s.revision}
          path="assinatura"
          lock={hold}
          done={done}
          button="Salvar assinatura"
          success="Assinatura atualizada."
          values={(d) => ({
            status,
            plan_id: planId,
            cycle: d.get("cycle"),
            due: d.get("due"),
          })}
        >
          <label className="field">
            Plano
            <select value={planId} onChange={(e) => choose(e.target.value)}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Ciclo
            <select name="cycle" defaultValue={s.cycle}>
              <option value="mensal">Mensal</option>
              <option value="anual">Anual</option>
            </select>
          </label>
          <label className="field">
            Situação
            <select
              value={status}
              onChange={(e) => update(e.target.value as Status)}
            >
              {statuses.map(([id, title]) => (
                <option
                  value={id}
                  key={id}
                  disabled={id === "teste" && !next.trial_days}
                >
                  {title}
                </option>
              ))}
            </select>
          </label>
          {status === "ativa" && (
            <label className="field">
              Vencimento
              <CivilDate
                required
                type="date"
                name="due"
                min={day()}
                defaultValue={expiry >= day() ? expiry : defaultDue}
              />
            </label>
          )}
          {status === "teste" && (
            <p className="hint full">
              {!next.trial_days
                ? "Este plano não oferece período de teste."
                : "Teste até " +
                  dateBR(
                    s.status === "teste" && planId === s.plan_id
                      ? expiry
                      : offsetDay(day(), next.trial_days - 1),
                  ) +
                  "."}
            </p>
          )}
          {statusReadOnly(status) && (
            <p className="warning full">
              A fazenda ficará em modo de consulta e exportação. Lançamentos
              pendentes terão de aguardar regularização.
            </p>
          )}
        </Write>
      )}
      {tab === "pagamento" && s.status === "cancelada" && (
        <p className="warning">
          Revise o plano e a situação da assinatura cancelada antes de registrar
          um pagamento.
        </p>
      )}
      {tab === "pagamento" && s.status !== "cancelada" && (
        <Write
          key={tab}
          id={s.organization_id}
          revision={s.revision}
          path="pagamento"
          lock={hold}
          done={done}
          button="Registrar pagamento"
          success="Pagamento registrado e assinatura ativada."
          values={(d) => ({
            reference: d.get("reference"),
            cents: parseCents(String(d.get("value"))),
            paid: d.get("paid"),
            due: d.get("due"),
          })}
        >
          <p className="hint full">
            Confirme somente valores recebidos fora do app. O registro ativa o
            plano {plan.name} no ciclo {s.cycle}.
          </p>
          <label className="field">
            Valor recebido (R$)
            <input
              inputMode="decimal"
              name="value"
              required
              placeholder="0,00"
            />
          </label>
          <label className="field">
            Pagamento em
            <CivilDate
              name="paid"
              type="date"
              max={day()}
              defaultValue={day()}
              required
            />
          </label>
          <label className="field full">
            Referência do pagamento
            <input
              name="reference"
              minLength={3}
              maxLength={80}
              autoComplete="off"
              required
            />
          </label>
          <label className="field full">
            Novo vencimento
            <CivilDate
              name="due"
              type="date"
              min={expiry >= day() ? offsetDay(expiry, 1) : day()}
              defaultValue={defaultDue}
              required
            />
          </label>
        </Write>
      )}
      {tab === "historico" && (
        <Resource<Results<Payment>>
          path={
            "comercial/pagamentos?cliente=" +
            encodeURIComponent(s.organization_id) +
            "&pagina=" +
            page
          }
        >
          {(data) => (
            <div>
              <PaymentList items={data.items} />
              <NextPage page={page} more={data.hasMore} change={change} />
            </div>
          )}
        </Resource>
      )}
    </>
  );
}
const tabs = [
  ["clientes", "Assinantes", Users],
  ["planos", "Planos", BadgeCheck],
  ["chamados", "Suporte", CircleHelp],
] as const;
type Tab = (typeof tabs)[number][0];
export function Administration({ user }: { user: User }) {
  const [section, go] = useState<Tab>("clientes"),
    [page, change] = useState(1);
  const [status, filter] = useState(""),
    [term, search] = useState(""),
    [typed, type] = useState("");
  const [modal, open] = useState<Modal>(),
    [busy, lock] = useState(false);
  const [message, say] = useState(""),
    [revision, bump] = useState(0);
  const [dark, theme] = useState(
    document.documentElement.dataset.theme === "dark",
  );
  const [blocked, hide] = useState(false);
  function navigate(tab: Tab) {
    change(1);
    type("");
    search("");
    filter("");
    go(tab);
    say("");
  }
  function saved(success: string) {
    open(undefined);
    say(success);
    bump((n) => n + 1);
  }
  useEffect(() => {
    const deny = () => hide(true);
    const storage = () => {
      if (!matchesAccount(user.id)) deny();
    };
    const verify = async () => {
      if (document.visibilityState !== "visible") return;
      storage();
      const state = await session();
      if (state.user?.id !== user.id || state.user.comercial !== 1) deny();
    };
    const timeout = setTimeout(
      deny,
      Math.max(0, user.expira_em * 1000 - Date.now()),
    );
    window.addEventListener("storage", storage);
    window.addEventListener("offline", deny);
    document.addEventListener("visibilitychange", verify);
    const onPage = (e: PageTransitionEvent) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener("pageshow", onPage);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("offline", deny);
      window.removeEventListener("storage", storage);
      document.removeEventListener("visibilitychange", verify);
      window.removeEventListener("pageshow", onPage);
    };
  }, [user.id, user.expira_em]);
  if (blocked)
    return (
      <main className="stack">
        <h1>Reconecte-se ao painel comercial</h1>
        <p>O acesso precisa de conexão e de uma sessão válida.</p>
        <a href="/administracao" className="link">
          Verificar acesso
        </a>
      </main>
    );
  const common = { done: saved, lock };
  return (
    <div className="commercial">
      <Update busy={busy} />
      <header>
        <div className="commercial-bar">
          <Brand href="/painel" />
          <div className="actions">
            <a href="/painel" className="return-panel">
              <ArrowLeft size={18} />
              Painel da fazenda
            </a>
            <button
              type="button"
              className="icon"
              aria-label={dark ? "Usar tema claro" : "Usar tema escuro"}
              onClick={() => {
                const t = dark ? "light" : "dark";
                document.documentElement.dataset.theme = t;
                localStorage.setItem("agroleite-theme", t);
                theme(!dark);
              }}
            >
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <button
              type="button"
              className="icon"
              aria-label="Sair da conta"
              onClick={() => signOut()}
            >
              <LogOut size={19} />
            </button>
          </div>
        </div>
      </header>
      <main className="stack">
        <div className="commercial-title">
          <h1>Painel comercial</h1>
          <small>{user.email}</small>
        </div>
        {message && (
          <p className="commercial-success" role="status">
            {message}
          </p>
        )}
        <Resource<Overview> key={revision} path="comercial">
          {({ totals: t, plans }) => (
            <>
              <dl className="commercial-totals">
                {[
                  ["Assinantes", t.organizations],
                  ["Ativos", t.active],
                  ["Em teste", t.trial],
                  ["Vencidos", t.late],
                  ["Fazendas", t.farms],
                  ["Contas", t.accounts],
                  ["Chamados abertos", t.open],
                ].map(([title, total]) => (
                  <div key={title}>
                    <dt>{title}</dt>
                    <dd>{num(Number(total))}</dd>
                  </div>
                ))}
              </dl>
              <nav className="commercial-nav" aria-label="Administração">
                {tabs.map(([id, title, Icon]) => (
                  <button
                    key={id}
                    aria-current={section === id ? "page" : undefined}
                    onClick={() => navigate(id)}
                  >
                    <Icon size={19} />
                    {title}
                  </button>
                ))}
              </nav>
              {section === "clientes" && (
                <Panel title="Assinantes">
                  <div className="commercial-filters">
                    <div className="field">
                      <label htmlFor="client-search">Nome ou e-mail</label>
                      <div className="search-field">
                        <input
                          type="search"
                          id="client-search"
                          maxLength={120}
                          value={typed}
                          onChange={(e) => type(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              search(typed.trim());
                              change(1);
                            }
                          }}
                        />
                        <Btn
                          aria-label="Buscar assinante"
                          onClick={() => {
                            search(typed.trim());
                            change(1);
                          }}
                        >
                          <Search size={19} />
                        </Btn>
                      </div>
                    </div>
                    <label className="field">
                      Situação
                      <select
                        value={status}
                        onChange={(e) => {
                          filter(e.target.value);
                          change(1);
                        }}
                      >
                        <option value="">Todas</option>
                        {statuses.map(([id, title]) => (
                          <option value={id} key={id}>
                            {title}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <Resource<Results<Client>>
                    path={
                      "comercial/clientes?pagina=" +
                      page +
                      "&situacao=" +
                      status +
                      "&busca=" +
                      encodeURIComponent(term)
                    }
                  >
                    {({ items, hasMore }) => (
                      <>
                        {!items.length && (
                          <Blank>Nenhum assinante encontrado.</Blank>
                        )}
                        {items.map((s) => (
                          <button
                            className="client-row"
                            key={s.organization_id}
                            onClick={() => open({ client: s })}
                          >
                            <span>
                              <strong>{s.name}</strong>
                              <small>{s.email}</small>
                            </span>
                            <span>
                              {plans.find((p) => p.id === s.plan_id)?.name}
                              <small>
                                {s.cycle === "mensal" ? "Mensal" : "Anual"}
                              </small>
                            </span>
                            <span>
                              {s.farms} {s.farms === 1 ? "fazenda" : "fazendas"}
                              <small>
                                {s.animals}{" "}
                                {s.animals === 1
                                  ? "animal ativo"
                                  : "animais ativos"}
                              </small>
                            </span>
                            <span
                              className={
                                statusReadOnly(s.status)
                                  ? "commercial-due"
                                  : "commercial-state"
                              }
                            >
                              {subscriptionStatuses[s.status]}
                              <small>
                                {s.due_at
                                  ? "Venc. " + dateBR(dueDay(s.due_at))
                                  : "Sem vencimento"}
                              </small>
                            </span>
                            <ChevronRight size={18} />
                          </button>
                        ))}
                        <NextPage page={page} more={hasMore} change={change} />
                      </>
                    )}
                  </Resource>
                </Panel>
              )}
              {section === "planos" && (
                <Panel title="Planos e limites">
                  {plans.map((p) => (
                    <button
                      key={p.id}
                      className="client-row"
                      onClick={() => open({ plan: p })}
                    >
                      <span>
                        <strong>{p.name}</strong>
                        <small>
                          {p.trial_days
                            ? num(p.trial_days) + " dias de teste"
                            : "Sem teste"}
                        </small>
                      </span>
                      <span>
                        {num(p.animals)} animais
                        <small>
                          {num(p.farms)} fazendas · {num(p.users)} pessoas
                        </small>
                      </span>
                      <span>
                        {price(p.monthly_cents)}
                        <small>Mensal</small>
                      </span>
                      <span>
                        {price(p.yearly_cents)}
                        <small>Anual</small>
                      </span>
                      <ChevronRight size={18} />
                    </button>
                  ))}
                </Panel>
              )}
              {section === "chamados" && (
                <Panel
                  title="Chamados"
                  actions={
                    <select
                      aria-label="Filtrar chamados"
                      value={status}
                      onChange={(e) => {
                        filter(e.target.value);
                        change(1);
                      }}
                    >
                      <option value="">Todos</option>
                      {Object.entries(ticketStates).map(([id, title]) => (
                        <option value={id} key={id}>
                          {title}
                        </option>
                      ))}
                    </select>
                  }
                >
                  <Resource<Results<SupportRequest>>
                    path={
                      "comercial/chamados?pagina=" +
                      page +
                      "&situacao=" +
                      status
                    }
                  >
                    {({ items, hasMore }) => (
                      <>
                        {!items.length && (
                          <Blank>Nenhum chamado encontrado.</Blank>
                        )}
                        {items.map((t) => (
                          <button
                            key={t.id}
                            className="client-row"
                            onClick={() => open({ ticket: t })}
                          >
                            <span>
                              <strong>{t.nome}</strong>
                              <small>{t.email}</small>
                            </span>
                            <span>{topics[t.assunto]}</span>
                            <span>
                              {dateBR(calendar(t.criado_em))}
                              <small>Abertura</small>
                            </span>
                            <span
                              className={
                                t.situacao === "aberto"
                                  ? "commercial-due"
                                  : "commercial-state"
                              }
                            >
                              {ticketStates[t.situacao]}
                            </span>
                            <ChevronRight size={18} />
                          </button>
                        ))}
                        <NextPage page={page} more={hasMore} change={change} />
                      </>
                    )}
                  </Resource>
                </Panel>
              )}
              {modal && (
                <Editor
                  title={
                    "client" in modal
                      ? modal.client.name
                      : "ticket" in modal
                        ? topics[modal.ticket.assunto]
                        : "Plano " + modal.plan.name
                  }
                  close={() => {
                    if (!busy) open(undefined);
                  }}
                >
                  {"client" in modal ? (
                    <ClientForm
                      client={modal.client}
                      plans={plans}
                      {...common}
                    />
                  ) : "plan" in modal ? (
                    <PlanForm plan={modal.plan} {...common} />
                  ) : (
                    <SupportForm ticket={modal.ticket} {...common} />
                  )}
                </Editor>
              )}
            </>
          )}
        </Resource>
      </main>
    </div>
  );
}
