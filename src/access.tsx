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
  Download,
  Eye,
  EyeOff,
  HardDrive,
  LogOut,
  Moon,
  Sun,
  ShieldCheck,
  Mail,
} from "lucide-react";
import { Brand, Btn, Panel, Line } from "./ui.tsx";
import { SubscriptionPanel } from "./SubscriptionPanel.tsx";
import { download } from "./repository.ts";
import { Update } from "./offline.tsx";
import herd from "../assets/nelore.webp";

import { privacyVersion } from "./legalVersion.ts";
import "./access.css";

import {
  type User,
  type Session,
  endpoint,
  signOut,
  errorText,
  signOutPending,
} from "./api.ts";
export const SessionContext = createContext<User | null>(null);
export function ThemeButton() {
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
export async function startGoogle(termosVersao?: string) {
  const { url } = await endpoint<{ url: string }>("auth/google", { termosVersao });
  if (new URL(url).origin !== "https://accounts.google.com")
    throw Error("Endereço de login inválido.");
  location.assign(url);
}
export function GoogleMark() {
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
    "Entre para sincronizar as fazendas entre aparelhos. Em Dados neste aparelho, os registros ficam só no navegador.",
  ],
};
type Kind = keyof typeof textByKind;
const errors: Record<string, string> = {
  aceite: "Primeiro acesso com o Google. Confira os documentos, marque o aceite e escolha a mesma conta Google novamente.",
  google: "O Google não confirmou o acesso. Tente de novo.",
  sessao: "O prazo de entrada terminou. Inicie o login novamente.",
  cancelado: "Entrada cancelada.",
  metodo: "Use o mesmo método de entrada do seu primeiro acesso.",
};
export function Access({ state, initial }: { state: Session; initial: Kind }) {
  const [kind, change] = useState<Kind>(initial),
    [visible, toggle] = useState(false),
    [accepted, accept] = useState(false),
    [firstLogin, requireTerms] = useState(false),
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
  const needsTerms = signup || (login && firstLogin);
  const version = needsTerms && accepted ? privacyVersion : undefined;
  function checkTerms() {
    if (version && version === state.privacyVersion) return true;
    fail(accepted
      ? "Atualize a página para consultar a versão atual dos termos."
      : firstLogin
        ? "Para entrar pela primeira vez, confirme que aceita os termos e leu a política de privacidade."
        : "Para criar a conta, confirme que aceita os termos e leu a política de privacidade.");
    document.getElementById("aceite")?.focus();
    return false;
  }
  const agreement = (
    <label className="signup-terms">
      <input id="aceite" type="checkbox" checked={accepted} disabled={!!busy}
        onChange={(e) => { accept(e.target.checked); fail(""); }} />
      <span>
        Aceito os{" "}
        <a href="/termos" target="_blank" rel="noopener noreferrer">Termos de Uso</a>
        {" "}e li a{" "}
        <a href="/privacidade" target="_blank" rel="noopener noreferrer">Política de Privacidade</a>.
      </span>
    </label>
  );
  useEffect(() => {
    document.title = title + " · AgroLeite Gestão";
  }, [title]);
  useEffect(() => {
    const back = (ev: PopStateEvent) => {
      const dest = ev.state?.kind;
      accept(false);
      requireTerms(false);
      change(dest && Object.hasOwn(textByKind, dest) ? dest : initial);
      fail("");
      sent("");
      toggle(false);
    };
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, [initial]);
  function switchTo(next: Kind) {
    if (busy) return;
    accept(false);
    requireTerms(false);
    change(next);
    fail("");
    sent("");
    toggle(false);
    history.pushState(
      { kind: next },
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
    if (signup && !checkTerms()) return;
    setBusy("google");
    fail("");
    try {
      await startGoogle(signup ? version : undefined);
    } catch (err) {
      fail(errorText(err));
      setBusy("");
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (needsTerms && !checkTerms()) return;
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password") || "");
    setBusy(kind);
    fail("");
    sent("");
    try {
      const result = await endpoint<{ ok: boolean; action?: string }>(
        "auth/email/" + kind,
        { email, password, termosVersao: version },
      );
      if (result.action === "aceite") {
        requireTerms(true);
        fail("Antes do primeiro acesso, confira os termos e a política de privacidade.");
        return;
      }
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
      <Update busy={!!busy} />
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
            <p>{signup && chooseGoogle
              ? state.email
                ? "Use o Google ou confirme seu e-mail pelo link que vamos enviar."
                : "Continue com o Google para criar sua conta."
              : description}</p>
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
                {signOutPending()
                  ? "Você saiu deste aparelho. Reconecte para confirmar a saída no servidor."
                  : "A entrada na conta requer conexão. Os dados neste aparelho continuam disponíveis."}
              </p>
            )}
            {signup && chooseGoogle && agreement}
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
                    readOnly={!!busy}
                    onChange={(e) => {
                      typeEmail(e.target.value);
                      if (firstLogin) {
                        requireTerms(false);
                        accept(false);
                        fail("");
                      }
                    }}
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
                {needsTerms && !(signup && chooseGoogle) && agreement}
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
                  Dados neste aparelho
                </a>
              </div>
            )}
            {!needsTerms && <p className="fine">
              Consulte a <a href="/privacidade">Política de Privacidade</a> e os{" "}
              <a href="/termos">Termos de Uso</a>.
            </p>}
          </div>
        </section>
      </main>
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
          Os dados neste aparelho ficam disponíveis para qualquer pessoa com
          acesso a este navegador.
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
    <>
      <SubscriptionPanel />
      <Panel title="Conta e privacidade">
        {user.comercial === 1 && (
          <a className="btn" href="/administracao">
            Painel comercial
          </a>
        )}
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
                  new Blob(
                    [
                      JSON.stringify(
                        await endpoint("conta/exportar", {}),
                        null,
                        2,
                      ),
                    ],
                    {
                      type: "application/json",
                    },
                  ),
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
                <option value="assinatura">Assinatura</option>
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
    </>
  );
}
