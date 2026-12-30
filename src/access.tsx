import {
  createContext,
  useContext,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  HardDrive,
  LogOut,
  Moon,
  Sun,
  ShieldCheck,
  Mail,
  Milk,
  HeartPulse,
  Wallet,
  Menu,
  X,
} from "lucide-react";
import { Brand, Btn, Panel, Cow, Line } from "./ui.tsx";
import { download } from "./repository.ts";
import { Update } from "./offline.tsx";
import herd from "../assets/nelore.webp";
import animal from "../assets/porto-feliz.webp";
import "./access.css";

export type User = {
  id: string;
  nome: string;
  email: string;
  provedor: string;
  expira_em: number;
  comercial: number;
};
export type Session = {
  user: User | null;
  google: boolean;
  email: boolean;
  unavailable?: boolean;
};
export const SessionContext = createContext<User | null>(null);
export async function endpoint<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch("/api/" + path, {
    method: body === undefined ? "GET" : "POST",
    cache: "no-store",
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.headers.get("Content-Type")?.includes("application/json"))
    throw Error("Serviço de conta indisponível.");
  const data = await res.json();
  if (!res.ok)
    throw Error(data.error || "Não foi possível realizar a operação.");
  return data;
}
export async function session(): Promise<Session> {
  try {
    const value = await endpoint<Session>("auth/session");
    if (typeof value.email !== "boolean" || typeof value.google !== "boolean")
      throw Error();
    return value;
  } catch {
    return { user: null, email: false, google: false, unavailable: true };
  }
}
function errorText(error: unknown) {
  if (error instanceof TypeError || error instanceof DOMException)
    return "Não foi possível conectar. Confira a internet e tente novamente.";
  return error instanceof Error ? error.message : "Não foi possível continuar.";
}
export async function signOut(all = false) {
  await endpoint("auth/logout", { all });
  localStorage.setItem("agroleite-saida", String(Date.now()));
  location.replace("/entrar");
}
function ThemeButton() {
  const [dark, set] = useState(
    () => document.documentElement.dataset.theme === "dark",
  );
  return (
    <button
      type="button"
      className="icon"
      aria-label={dark ? "Usar tema claro" : "Usar tema escuro"}
      onClick={() => {
        const theme = dark ? "light" : "dark";
        localStorage.setItem("agroleite-theme", theme);
        document.documentElement.dataset.theme = theme;
        set(!dark);
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}
function GoogleMark() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25q0-1.17-.2-2.25H12v4.26h5.92a5.1 5.1 0 0 1-2.21 3.32v2.76h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.22 1.05-3.71 1.05-2.86 0-5.29-1.93-6.16-4.53H2.16v2.85A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.05H2.16a11 11 0 0 0 0 9.9Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.37c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.55 10.55 0 0 0 12 1a11 11 0 0 0-9.84 6.05L5.84 9.9C6.71 7.3 9.14 5.37 12 5.37Z"
      />
    </svg>
  );
}
const textByKind = {
  entrar: ["Entrar com e-mail", "Use o e-mail e a senha do seu cadastro."],
  criar: ["Criar conta", "Você vai receber um link para confirmar seu e-mail."],
  recuperar: ["Recuperar senha", "Informe o e-mail usado no cadastro."],
  reenviar: [
    "Reenviar confirmação",
    "Confirme o e-mail e a senha usados no cadastro.",
  ],
  acesso: [
    "Entre para abrir seu painel",
    "Acesse sua conta ou crie uma para registrar a produção da fazenda.",
  ],
};
type Kind = keyof typeof textByKind;
const errors: Record<string, string> = {
  google: "O Google não confirmou o acesso. Tente de novo.",
  sessao: "O prazo de entrada terminou. Inicie o login novamente.",
  cancelado: "Entrada cancelada.",
  metodo: "Use o mesmo método de entrada do seu primeiro acesso.",
};
export function Access({ state, initial }: { state: Session; initial: Kind }) {
  const [kind, change] = useState<Kind>(initial),
    [visible, toggle] = useState(false),
    [busy, setBusy] = useState(""),
    [email, typeEmail] = useState(""),
    [feedback, sent] = useState(""),
    [problem, fail] = useState(
      errors[new URLSearchParams(location.search).get("falha") || ""] || "",
    );
  const [title, description] = textByKind[kind];
  const home = kind === "acesso",
    signup = kind === "criar",
    login = kind === "entrar";
  useEffect(() => {
    document.title = title + " · AgroLeite Gestão";
  }, [title]);
  function switchTo(next: Kind) {
    if (busy) return;
    change(next);
    fail("");
    sent("");
    toggle(false);
    history.replaceState(
      {},
      "",
      next === "acesso"
        ? "/painel"
        : next === "criar"
          ? "/criar-conta"
          : "/entrar",
    );
  }
  async function google() {
    if (busy) return;
    setBusy("google");
    fail("");
    try {
      const { url } = await endpoint<{ url: string }>("auth/google", {});
      if (new URL(url).origin !== "https://accounts.google.com")
        throw Error("Endereço de login inválido.");
      location.assign(url);
    } catch (err) {
      fail(errorText(err));
      setBusy("");
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password") || "");
    setBusy(kind);
    fail("");
    sent("");
    try {
      const result = await endpoint<{ ok: boolean; action?: string }>(
        "auth/email/" + kind,
        { email, password },
      );
      if (result.action) {
        switchTo("entrar");
        sent(
          result.action === "recuperar"
            ? "Se houver uma conta com senha, você receberá um link de recuperação."
            : "Confira o e-mail e a pasta de spam. Abra o link de confirmação e depois entre com sua senha. Se já tiver conta, use a opção de entrada habitual.",
        );
      } else location.replace("/painel");
    } catch (err) {
      fail(errorText(err));
    } finally {
      setBusy("");
    }
  }
  const chooseGoogle = state.google && (home || signup || login);
  return (
    <div className="access">
      <Update />
      <main className="access-shell">
        <section className="login-photo">
          <img src={herd} alt="Gado Nelore no pasto" fetchPriority="high" />
          <div>
            <Brand href="/" />
            <p>Rebanho, ordenhas e custos da fazenda.</p>
          </div>
        </section>
        <section className="login-panel">
          <div className="login-tools">
            {!home ? (
              <button className="link" onClick={() => switchTo("acesso")}>
                <ArrowLeft size={18} />
                Voltar
              </button>
            ) : (
              <a className="link" href="/">
                <ArrowLeft size={18} />
                Página inicial
              </a>
            )}
            <ThemeButton />
          </div>
          <div className="login-body">
            <h1>{title}</h1>
            <p>{description}</p>
            {problem && (
              <p role="alert" className="warning">
                {problem}
              </p>
            )}
            {feedback && (
              <p role="status" className="success">
                {feedback}
              </p>
            )}
            {state.unavailable && (
              <p className="warning">
                A entrada na conta requer conexão com o serviço. Os registros
                locais continuam disponíveis.
              </p>
            )}
            {chooseGoogle && (
              <Btn className="google wide" onClick={google} disabled={!!busy}>
                <GoogleMark />
                {busy === "google"
                  ? "Abrindo o Google…"
                  : "Continuar com o Google"}
              </Btn>
            )}
            {chooseGoogle && state.email && <div className="or">ou</div>}
            {home && state.email && (
              <>
                <Btn
                  className="primary wide"
                  onClick={() => switchTo("criar")}
                  disabled={!!busy}
                >
                  Criar conta
                </Btn>
                <button
                  className="link center"
                  onClick={() => switchTo("entrar")}
                  disabled={!!busy}
                >
                  <Mail size={18} />
                  Entrar com e-mail
                </button>
              </>
            )}
            {!home && state.email && (
              <form onSubmit={submit} key={kind}>
                <label className="field">
                  <span>E-mail</span>
                  <input
                    type="email"
                    name="email"
                    value={email}
                    onChange={(e) => typeEmail(e.target.value)}
                    autoComplete="username"
                    placeholder="voce@exemplo.com"
                    required
                    maxLength={254}
                    autoCapitalize="none"
                  />
                </label>
                {kind !== "recuperar" && (
                  <>
                    <label className="field">
                      <span>Senha</span>
                      <div className="password">
                        <input
                          name="password"
                          type={visible ? "text" : "password"}
                          autoComplete={
                            signup ? "new-password" : "current-password"
                          }
                          minLength={signup ? 12 : 1}
                          maxLength={128}
                          required
                        />
                        <button
                          type="button"
                          className="icon"
                          onClick={() => toggle(!visible)}
                          aria-label={
                            visible ? "Ocultar senha" : "Mostrar senha"
                          }
                        >
                          {visible ? <EyeOff /> : <Eye />}
                        </button>
                      </div>
                    </label>
                    {signup && (
                      <small>
                        Use de 12 a 128 caracteres. Pode ser uma frase.
                      </small>
                    )}
                  </>
                )}
                {login && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => switchTo("recuperar")}
                  >
                    Esqueci minha senha
                  </button>
                )}
                <Btn type="submit" className="primary wide" disabled={!!busy}>
                  {busy === kind
                    ? "Aguarde…"
                    : login
                      ? "Entrar"
                      : kind === "recuperar"
                        ? "Enviar link de recuperação"
                        : title}
                </Btn>
                <div className="alt-login">
                  {login ? (
                    <>
                      <button
                        type="button"
                        className="link"
                        onClick={() => switchTo("criar")}
                      >
                        Criar conta
                      </button>
                      <button
                        type="button"
                        className="link"
                        onClick={() => switchTo("reenviar")}
                      >
                        Reenviar confirmação
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="link"
                      onClick={() => switchTo("entrar")}
                    >
                      Entrar com e-mail
                    </button>
                  )}
                </div>
              </form>
            )}
            {!state.email && !state.google && (
              <Btn className="wide" onClick={() => location.reload()}>
                Tentar conectar
              </Btn>
            )}
            {(home || state.unavailable) && (
              <div className="more-access">
                <a className="btn wide" href="/painel?demo=1">
                  Explorar fazenda de exemplo <ArrowRight size={18} />
                </a>
                <a className="link center" href="/registros">
                  <HardDrive size={17} />
                  Meus registros neste aparelho
                </a>
              </div>
            )}
            <p className="fine">
              Consulte a <a href="/privacidade">Política de Privacidade</a> e os{" "}
              <a href="/termos">Termos de Uso</a>.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
export function Landing({ user }: { user: User | null }) {
  const [menu, expand] = useState(false);
  const features = [
    {
      icon: Cow,
      name: "Rebanho",
      text: "Encontre cada animal pelo brinco. Consulte pesagens, parentesco e mudanças de lote.",
    },
    {
      icon: Milk,
      name: "Ordenha",
      text: "Registre litros por vaca ou lote. Separe o volume descartado e o consumo da fazenda.",
    },
    {
      icon: HeartPulse,
      name: "Manejo sanitário",
      text: "Registre as aplicações e confira o prazo informado para cada animal antes de vender o leite.",
    },
    {
      icon: Wallet,
      name: "Custo por litro",
      text: "Compare as despesas da produção com os litros do período e confira o cálculo.",
    },
  ];
  return (
    <div className="site">
      <Update />
      <header>
        <div className="site-nav">
          <Brand href="/" />
          <button
            className="icon site-menu"
            aria-expanded={menu}
            aria-label="Abrir menu"
            onClick={() => expand(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
          <nav className={menu ? "expanded" : ""}>
            <a href="#recursos" onClick={() => expand(false)}>
              Recursos
            </a>
            <a href="/painel?demo=1">Ver exemplo</a>
            <a href="/registros">Meus registros</a>
            <ThemeButton />
            <a href="/painel" className="btn primary">
              {user ? "Voltar ao painel" : "Entrar"}
              <ArrowRight size={17} />
            </a>
          </nav>
        </div>
      </header>
      <main className="marketing">
        <section className="hero-site">
          <div className="hero-copy">
            <h1>
              Quanto custa produzir um litro de leite <em>na sua fazenda?</em>
            </h1>
            <p>
              Registre a ordenha, acompanhe o rebanho e veja quanto sobra depois
              dos gastos. Mesmo sem internet, você pode lançar os dados no
              aparelho.
            </p>
            <div className="actions">
              <a
                className="btn primary"
                href={user ? "/painel" : "/criar-conta"}
              >
                {user ? "Abrir painel" : "Criar conta"}
                <ArrowRight size={20} />
              </a>
              <a className="btn" href="/painel?demo=1">
                Explorar exemplo
              </a>
            </div>
          </div>
          <div className="hero-image">
            <img
              src={herd}
              alt="Rebanho de gado Nelore no pasto"
              fetchPriority="high"
            />
          </div>
        </section>
        <section className="site-features" id="recursos">
          <h2>Da ordenha ao fechamento do mês</h2>
          <div>
            {features.map(({ icon: Icon, name, text }) => (
              <article key={name}>
                <Icon size={31} />
                <h3>{name}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="try-panel">
          <img
            src={animal}
            alt="Nelore em Porto Feliz, São Paulo"
            loading="lazy"
          />
          <div>
            <h2>Conheça a rotina de uma fazenda de exemplo</h2>
            <p>
              Abra o painel com registros fictícios. As alterações feitas ali
              somem ao sair do exemplo.
            </p>
            <a className="btn" href="/painel?demo=1">
              Ver o painel <ChevronRight size={19} />
            </a>
          </div>
        </section>
      </main>
      <footer className="site-nav">
        <Brand href="/" />
        <nav>
          <a href="/privacidade">Privacidade</a>
          <a href="/termos">Termos de uso</a>
          <a href="/painel">Acessar painel</a>
        </nav>
      </footer>
    </div>
  );
}
type Ticket = {
  id: string;
  assunto: string;
  descricao: string;
  situacao: string;
  resposta: string | null;
  criado_em: number;
};
export function AccountPanel() {
  const user = useContext(SessionContext);
  const [error, show] = useState(""),
    [tickets, set] = useState<Ticket[]>([]),
    [topic, choose] = useState("suporte"),
    [msg, inform] = useState(""),
    [busy, working] = useState(false);
  const details = () => endpoint<{ tickets: Ticket[] }>("conta");
  useEffect(() => {
    if (user)
      details()
        .then((r) => set(r.tickets))
        .catch((e) => show(errorText(e)));
  }, [user]);
  if (!user)
    return (
      <Panel title="Conta">
        <p className="hint">
          O perfil local fica disponível para qualquer pessoa com acesso a este
          navegador.
        </p>
        <div className="actions">
          <a className="btn primary" href="/painel">
            Entrar na conta
          </a>
          <a className="link" href="/privacidade">
            Privacidade
          </a>
        </div>
      </Panel>
    );
  async function act(fn: () => Promise<void>) {
    working(true);
    show("");
    inform("");
    try {
      await fn();
    } catch (err) {
      show(errorText(err));
    } finally {
      working(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      fields = new FormData(form);
    void act(async () => {
      await endpoint("chamados", {
        category: topic,
        message: fields.get("message"),
        confirm: fields.get("confirm"),
      });
      form.reset();
      choose("suporte");
      inform("Pedido registrado. Acompanhe a resposta nesta tela.");
      set((await details()).tickets);
    });
  }
  return (
    <Panel title="Conta e privacidade">
      <Line
        title={user.email}
        detail={
          user.provedor === "google" ? "Conta do Google" : "E-mail confirmado"
        }
      />
      <div className="actions">
        <Btn disabled={busy} onClick={() => act(() => signOut())}>
          <LogOut size={18} />
          Sair
        </Btn>
        <Btn disabled={busy} onClick={() => act(() => signOut(true))}>
          Sair de todos os aparelhos
        </Btn>
        <Btn
          disabled={busy}
          onClick={() =>
            act(async () => {
              download(
                new Blob([JSON.stringify(await details(), null, 2)], {
                  type: "application/json",
                }),
                "agroleite-conta.json",
              );
            })
          }
        >
          <Download size={18} />
          Exportar conta e pedidos
        </Btn>
      </div>
      <details>
        <summary>Suporte, privacidade e exclusão de conta</summary>
        <form onSubmit={submit} className="stack">
          <label className="field">
            Assunto
            <select value={topic} onChange={(e) => choose(e.target.value)}>
              <option value="suporte">Suporte</option>
              <option value="cadastro">Cadastro</option>
              <option value="privacidade">Privacidade</option>
              <option value="exclusao">Pedir exclusão da conta</option>
            </select>
          </label>
          <label className="field">
            Descreva o pedido sem informar senhas ou dados da produção
            <textarea required name="message" maxLength={1400} />
          </label>
          {topic === "exclusao" && (
            <label className="field">
              O pedido será analisado. Ele não apaga dados do aparelho. Para
              confirmar, digite EXCLUIR
              <input required name="confirm" pattern="EXCLUIR" />
            </label>
          )}
          <Btn type="submit" className="primary" disabled={busy}>
            Enviar pedido
          </Btn>
        </form>
      </details>
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      {msg && (
        <p className="success" role="status">
          {msg}
        </p>
      )}
      {tickets.map((t) => (
        <Line
          key={t.id}
          title={t.descricao}
          detail={t.resposta || "Aguardando resposta"}
          end={t.situacao}
        />
      ))}
      <a className="link" href="/privacidade">
        Política de Privacidade
      </a>
    </Panel>
  );
}
