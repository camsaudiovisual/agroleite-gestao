import { Landing } from "./landing.tsx";
import { SessionContext, Access } from "./access.tsx";
import {
  session,
  type User,
  bindAccount,
  matchesAccount,
  signOutPending,
} from "./api.ts";
import { useCloud, StorageSheet } from "./cloud.tsx";
import { initialize, financialAccess, mayWrite } from "./commands.ts";
import { rememberUser, offlineUser, actorName } from "./sync.ts";
import { titles } from "./actions.ts";
import { Legal } from "./legal.tsx";
import { Update } from "./offline.tsx";
import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef } from "react";
import {
  Bell,
  Moon,
  Sun,
  ChevronDown,
  House,
  Milk,
  Wallet,
  Menu,
  HardDrive,
  Plus,
  ArrowLeft,
  WifiOff,
  ChevronRight,
} from "lucide-react";
import { type Data, nowLocal, day } from "./domain.ts";
import { loadData, storeData, download } from "./repository.ts";
import { type Modal, Context, alerts, type AppState } from "./context.ts";
import {
  nav,
  Brand,
  Links,
  Btn,
  HomePage,
  AlertList,
  Sheet,
  QuickSheet,
  Cow,
  type NavItem,
} from "./ui.tsx";
import { EntryForm } from "./forms.tsx";
import { Pages, AnimalSheet } from "./pages.tsx";
import {
  AnimalQrSheet,
  QrScannerSheet,
  ReceiptSheet,
} from "./FieldTools.tsx";
import { syncDeviceNotifications } from "./notifications.ts";
import { demo } from "./demo.ts";
const route = () => location.hash.slice(1).split("?")[0] || "inicio";
const mobile: NavItem[] = [
  ["inicio", "Início", House],
  ["rebanho", "Rebanho", Cow],
  ["ordenha", "Ordenha", Milk],
  ["financeiro", "Financeiro", Wallet],
  ["mais", "Mais", Menu],
];
const gated = new Set([
  "animal",
  "leite",
  "tratamento",
  "evento",
  "venda",
  "pesagem",
  "tarefa",
  "piquete",
  "piqueteManejo",
  "silo",
  "anexo",
  "dinheiro",
  "ativo",
  "insumo",
  "movimento",
  "dieta",
]);
function App({
  initial,
  user = null,
  previewOnly = false,
}: {
  initial: Data;
  user?: User | null;
  previewOnly?: boolean;
}) {
  const scope = user ? "conta:" + user.id : "local";
  useEffect(() => {
    if (!user) return;
    let checking = false;
    const leave = () => location.replace("/painel");
    const check = async () => {
      if (!matchesAccount(user.id)) return leave();
      if (
        checking ||
        !navigator.onLine ||
        document.visibilityState === "hidden"
      )
        return;
      checking = true;
      try {
        const auth = await session();
        if (!auth.unavailable && auth.user?.id !== user.id) leave();
      } finally {
        checking = false;
      }
    };
    const otherTab = (e: StorageEvent) => {
      if (
        e.key === "agroleite-saida" ||
        (e.key === "agroleite-sessao" && e.newValue !== user.id)
      )
        leave();
    };
    const timer = setTimeout(
      leave,
      Math.max(0, user.expira_em * 1000 - Date.now()),
    );
    window.addEventListener("pageshow", check);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("storage", otherTab);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      window.removeEventListener("storage", otherTab);
      document.removeEventListener("visibilitychange", check);
    };
  }, [user]);
  const [real, setReal] = useState(initial),
    [sample, setSample] = useState<Data | null>(
      location.search.includes("demo=1") ? demo : null,
    );
  const [dark, setDark] = useState(() => {
    const t = localStorage.getItem("agroleite-theme");
    return t
      ? t === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches;
  });
  const [page, setPage] = useState(route),
    [modal, setModal] = useState<Modal | null>(null),
    [msg, notice] = useState("");
  const [offline, setOffline] = useState(!navigator.onLine),
    [clock, refresh] = useState(nowLocal);
  const saving = useRef(false);
  const data = sample || real,
    f = data.farms.find((x) => x.id === data.active)!,
    example = !!sample;
  const sync = useCloud(
    user,
    real,
    setReal,
    saving,
    !!(example || (modal && !["dados", "alertas"].includes(modal.kind))),
  );
  const rights = data.cloud?.access[f.id];
  const money = !rights || financialAccess(rights.role);
  const canWrite = (kind: string) => {
    if (kind === "fazenda" && data.cloud)
      return !Object.values(data.cloud.access).some(
        (a) => a.role === "owner" && a.readonly,
      );
    if (!rights || kind === "fazenda" || kind === "perfil") return true;
    if (kind === "movimento" && rights.role === "employee")
      return !rights.readonly;
    return mayWrite(rights, kind, new FormData());
  };
  const actor = user && !example ? actorName(user) : undefined;
  const list = alerts(f, clock, money),
    title = nav.find((x) => x[0] === page)?.[1] || "Mais";
  const close = () => setModal(null);
  function setExample(enable: boolean) {
    if (!enable && previewOnly) {
      location.assign("/painel");
      return;
    }
    close();
    setSample(enable ? demo() : null);
    history.replaceState(
      null,
      "",
      location.pathname + (enable ? "?demo=1" : "") + "#inicio",
    );
    setPage("inicio");
    window.scrollTo(0, 0);
  }
  const open: AppState["open"] = (kind, opts = {}) => {
    if (Object.hasOwn(titles, kind) && !canWrite(kind)) {
      notice("Seu perfil tem acesso somente para consulta nesta operação.");
      return;
    }
    if (!f.name && gated.has(kind)) setModal({ kind: "fazenda" });
    else setModal({ kind, ...opts });
  };
  const edit: AppState["edit"] = async (what, change) => {
    if (user && !example && !matchesAccount(user.id)) {
      location.replace("/painel");
      throw Error("A conta mudou em outra aba.");
    }
    if (saving.current)
      throw Error("Aguarde a conclusão do lançamento anterior.");
    saving.current = true;
    try {
      const next = structuredClone(data),
        farm = next.farms.find((x) => x.id === f.id)!;
      change(farm, next);
      if (example) setSample(next);
      else {
        await storeData(next, scope);
        if (user)
          localStorage.setItem(
            "agroleite-revisao",
            scope + ":" + next.revision,
          );
        setReal(next);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "QuotaExceededError")
        throw Error(
          "Não há espaço para salvar. Exporte seus dados e libere espaço no dispositivo.",
        );
      throw err;
    } finally {
      saving.current = false;
    }
  };
  useEffect(() => {
    const change = () => {
      setPage(route());
      close();
      window.scrollTo(0, 0);
    };
    const status = () => setOffline(!navigator.onLine);
    const tick = () => refresh(nowLocal());
    const timer = setInterval(tick, 15000);
    window.addEventListener("hashchange", change);
    window.addEventListener("offline", status);
    window.addEventListener("online", status);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("hashchange", change);
      window.removeEventListener("offline", status);
      window.removeEventListener("online", status);
      window.removeEventListener("focus", tick);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document
      .querySelector("meta[name=theme-color]")
      ?.setAttribute("content", dark ? "#211912" : "#4b2c1b");
  }, [dark]);
  useEffect(() => {
    document.title = title + " · AgroLeite Gestão";
  }, [title]);
  useEffect(() => {
    const t = setTimeout(() => notice(""), 3200);
    return () => clearTimeout(t);
  }, [msg]);
  useEffect(() => {
    if (example || !list.length) return;
    syncDeviceNotifications(list).catch(() => {});
  }, [example, list.map((a) => a.id).join("|")]);
  const home = page === "inicio";
  const named = home && f.name;
  const options = (
    <div className="tools">
      <button
        className="icon"
        aria-label={dark ? "Usar tema claro" : "Usar tema escuro"}
        title={dark ? "Tema claro" : "Tema escuro"}
        onClick={() => {
          localStorage.setItem("agroleite-theme", dark ? "light" : "dark");
          setDark(!dark);
        }}
      >
        {dark ? <Sun /> : <Moon />}
      </button>
      <button
        className="icon"
        title={user && !example ? sync.label : "Dados neste aparelho"}
        aria-label={
          user && !example
            ? "Sincronização, " + sync.label
            : "Dados neste aparelho"
        }
        onClick={() => open("dados")}
      >
        {offline ? (
          <WifiOff />
        ) : user && !example ? (
          <sync.Icon />
        ) : (
          <HardDrive />
        )}
        {!!sync.pending && !example && <sup>{sync.pending}</sup>}
      </button>
      <button
        className="icon"
        title="Alertas"
        aria-label={"Alertas, " + list.length}
        onClick={() => open("alertas")}
      >
        <Bell />
        {!!list.length && <sup>{list.length}</sup>}
      </button>
    </div>
  );
  return (
    <Context.Provider
      value={{
        data,
        f,
        example,
        setExample,
        open,
        close,
        edit,
        notice,
        clock,
        canWrite,
        money,
        actor,
        sync: sync.sync,
      }}
    >
      <a
        href="#principal"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("principal")?.focus();
        }}
        className="skip"
      >
        Ir ao conteúdo
      </a>
      <aside className="side">
        <Brand />
        <nav aria-label="Menu principal">
          <Links items={nav.slice(0, 1)} current={page} />
          <div className="section">Fazenda</div>
          <Links items={nav.slice(1, 8)} current={page} />
          <div className="section">Gestão</div>
          <Links items={nav.slice(8, 12)} current={page} />
          <div className="section">Conta</div>
          <Links items={nav.slice(12)} current={page} />
        </nav>
        <div className="side-footer">
          {example ? (
            <button onClick={() => setExample(false)}>
              <ArrowLeft />
              Sair do exemplo
            </button>
          ) : (
            <button onClick={() => open("dados")}>
              <sync.Icon />
              {sync.label}
            </button>
          )}
        </div>
      </aside>
      <div className={"shell " + (home ? "home" : "")}>
        <Update busy={!!modal || sync.busy || saving.current} />
        {example && (
          <div className="ribbon">
            Exemplo · alterações temporárias
            <button onClick={() => setExample(false)}>Sair do exemplo</button>
          </div>
        )}
        {offline && (
          <div className="ribbon">
            {user && !sync.local && !example
              ? "Sem internet. Sincronização ao reconectar."
              : "Sem internet. Dados neste aparelho."}
          </div>
        )}
        {!example &&
          user &&
          (sync.conflicts > 0 || sync.problem) &&
          !offline && (
            <div className="ribbon cloud-warning">
              {sync.conflicts
                ? "Há lançamentos para revisar."
                : "A sincronização foi interrompida."}
              <button type="button" onClick={() => open("dados")}>
                Ver sincronização
              </button>
            </div>
          )}
        {!example &&
          !!data.cloud?.invitations.length &&
          page !== "fazendas" && (
            <div className="ribbon">
              Convite para uma fazenda
              <button
                type="button"
                onClick={() => (location.hash = "fazendas")}
              >
                Ver convite
              </button>
            </div>
          )}
        <header>
          <div className="bar">
            <Brand />
            <div className="heading">
              <h1>{named || title}</h1>
              {!home && f.name && (
                <button className="link" onClick={() => open("troca")}>
                  {f.name}
                  <ChevronDown size={16} />
                </button>
              )}
            </div>
            {options}
          </div>
        </header>
        <main id="principal" tabIndex={-1} key={data.active + page}>
          {(!home || named) && (
            <div className="phone-title">
              <h1>{named || title}</h1>
              {!home && f.name && (
                <button className="link" onClick={() => open("troca")}>
                  {f.name}
                  <ChevronDown size={16} />
                </button>
              )}
            </div>
          )}
          {named && (
            <div className="datebar">
              <button onClick={() => open("troca")} className="link">
                <ChevronDown size={16} />
                Trocar fazenda
              </button>
              <span>
                {new Date().toLocaleDateString("pt-BR", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
              </span>
            </div>
          )}
          {rights?.readonly && (
            <p className="warning">
              Assinatura em modo de consulta. Você pode consultar e exportar os
              dados da fazenda.
            </p>
          )}
          {data.cloud?.privateIds.includes(f.id) && (
            <p className="warning">
              Fazenda da versão anterior, salva só neste aparelho. Exporte uma
              cópia em Meu perfil.
            </p>
          )}
          {f.legacy && (
            <p className="warning">
              Dados da versão anterior podem incluir exemplos. Ordenhas sem
              identificação ficam separadas do saldo para venda.
            </p>
          )}
          {home ? <HomePage /> : <Pages page={page} />}
        </main>
      </div>
      <nav className="bottom" aria-label="Navegação do celular">
        <Links
          items={mobile}
          current={mobile.some(([k]) => k === page) ? page : "mais"}
        />
      </nav>
      <div role="status" className={msg ? "toast" : ""}>
        {msg}
      </div>
      {modal &&
        (modal.kind === "alertas" ? (
          <Sheet title="Alertas">
            <AlertList showControls />
          </Sheet>
        ) : modal.kind === "scanner" ? (
          <QrScannerSheet />
        ) : modal.kind === "etiqueta" ? (
          <AnimalQrSheet modal={modal} />
        ) : modal.kind === "comprovante" ? (
          <ReceiptSheet modal={modal} />
        ) : modal.kind === "registrar" ? (
          <QuickSheet />
        ) : modal.kind === "ficha" ? (
          <AnimalSheet modal={modal} />
        ) : modal.kind === "dados" ? (
          <StorageSheet user={user} data={data} sync={sync} example={example} />
        ) : modal.kind === "troca" ? (
          <Sheet title="Minhas fazendas">
            {data.farms.map((farm) => (
              <button
                key={farm.id}
                className="line"
                onClick={() =>
                  edit("", (_, d) => {
                    d.active = farm.id;
                  })
                    .then(close)
                    .catch((e) => notice(e.message))
                }
              >
                {farm.name}
                <ChevronRight size={18} />
              </button>
            ))}
            <Btn onClick={() => open("fazenda")}>
              <Plus size={18} />
              Cadastrar fazenda
            </Btn>
          </Sheet>
        ) : (
          <EntryForm key={modal.kind} modal={modal} />
        ))}
    </Context.Provider>
  );
}
const root = createRoot(document.getElementById("app")!);
async function launch() {
  const path = location.pathname.replace(/\/+$/, "") || "/";
  const local = path === "/registros";
  const preview = new URLSearchParams(location.search).get("demo") === "1";
  const t = localStorage.getItem("agroleite-theme");
  document.documentElement.dataset.theme =
    t ||
    (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  if (path === "/termos" || path === "/privacidade") {
    root.render(<Legal privacy={path === "/privacidade"} />);
    return;
  }
  if (preview && !local && path !== "/administracao") {
    root.render(<App initial={demo()} previewOnly />);
    return;
  }
  if (local) {
    root.render(<App initial={await loadData()} />);
    return;
  }
  if (signOutPending() && !navigator.onLine)
    window.addEventListener("online", () => location.reload(), { once: true });
  const state = await session();
  if (!state.unavailable) bindAccount(state.user?.id || "");
  if (path === "/") {
    root.render(<Landing state={state} />);
    return;
  }
  const user =
    state.user ||
    (state.unavailable && !signOutPending() && path === "/painel"
      ? offlineUser()
      : null);
  if (!user) {
    root.render(
      <Access
        state={state}
        initial={
          path === "/criar-conta"
            ? "criar"
            : path === "/entrar"
              ? "entrar"
              : "acesso"
        }
      />,
    );
    return;
  }
  if (path === "/administracao") {
    if (state.user?.comercial === 1) {
      const { Administration } = await import("./Administration.tsx");
      root.render(<Administration user={state.user} />);
    } else
      root.render(
        <main className="stack" style={{ padding: "var(--pad)" }}>
          <h1>Área restrita</h1>
          <p>Somente a equipe comercial pode acessar esta área.</p>
          <a className="link" href="/painel">
            Voltar ao painel
          </a>
        </main>,
      );
    return;
  }
  if (path !== "/painel") history.replaceState(null, "", "/painel");
  bindAccount(user.id);
  rememberUser(user);
  const data = await loadData("conta:" + user.id);
  initialize(data);
  if (!data.owner) data.owner = actorName(user);
  root.render(
    <SessionContext.Provider value={user}>
      <App initial={data} user={user} />
    </SessionContext.Provider>,
  );
}
launch().catch(() =>
  root.render(
    <main>
      <h1>Não foi possível abrir os dados locais</h1>
      <p>
        Verifique o armazenamento do navegador. Seus dados anteriores não foram
        substituídos.
      </p>
      <Btn onClick={() => location.reload()}>Tentar novamente</Btn>
      <Btn
        onClick={() => {
          const raw = localStorage.getItem("agroleite-store");
          if (raw) download(new Blob([raw]), "agroleite-anterior.json");
        }}
      >
        Baixar cadastro anterior
      </Btn>
    </main>,
  ),
);
