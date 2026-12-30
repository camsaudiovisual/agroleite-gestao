import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Plus,
  Menu,
  X,
  Play,
  Pause,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { ThemeButton, GoogleMark, startGoogle } from "./access.tsx";
import { type Session, errorText } from "./api.ts";
import { brl, num } from "./domain.ts";
import { Update } from "./offline.tsx";
import pasture from "../assets/pasto-nelore.webp";
import { Aparelho } from "./Phone.tsx";
import herd from "../assets/nelore.webp";
import portrait from "../assets/porto-feliz.webp";
import panel from "../assets/tela-inicio.webp";
import herdScreen from "../assets/tela-rebanho.webp";
import milk from "../assets/tela-ordenha.webp";
import finance from "../assets/tela-financeiro.webp";
import "./landing.css";

function Wordmark() {
  return (
    <span>
      <img src="/marca.svg" alt="" />
      <strong>
        Agro<span>Leite</span>
      </strong>
    </span>
  );
}
function Navigation({ logged }: { logged: boolean }) {
  const [menu, expand] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const compact = () =>
      ref.current?.toggleAttribute("data-compacta", window.scrollY > 32);
    const dismiss = (ev: Event) => {
      if (!ref.current?.contains(ev.target as Node)) expand(false);
    };
    compact();
    window.addEventListener("scroll", compact, { passive: true });
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      window.removeEventListener("scroll", compact);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);
  return (
    <nav
      className="barra-site"
      ref={ref}
      aria-label="Apresentação"
      onClick={(e) => {
        if ((e.target as Element).closest("a")) expand(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && menu) {
          expand(false);
          toggle.current?.focus();
        }
      }}
    >
      <div className="miolo-barra">
        <a className="marca-site" href="#inicio" aria-label="AgroLeite, início">
          <Wordmark />
        </a>
        <div id="links-site" data-aberto={menu}>
          <a href="#vitrine">Conheça o app</a>
          <a href="#simulador">Simulador</a>
          <a href="#duvidas">Dúvidas</a>
        </div>
        <div className="utilidades-site">
          <ThemeButton />
          <a className="abrir-app" href={logged ? "/painel" : "#acesso"}>
            {logged ? "Meu painel" : "Abrir o app"}
            <ArrowUpRight size={16} />
          </a>
          <button
            type="button"
            className="menu-site"
            ref={toggle}
            aria-controls="links-site"
            aria-expanded={menu}
            aria-label={menu ? "Fechar menu" : "Abrir menu"}
            onClick={() => expand(!menu)}
          >
            {menu ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
    </nav>
  );
}
function Screen({ src }: { src: string }) {
  return (
    <Aparelho>
      <img
        className="captura"
        alt=""
        src={src}
        width="780"
        height="1520"
        decoding="async"
      />
    </Aparelho>
  );
}
function Hero() {
  return (
    <section className="abertura-fazenda" aria-labelledby="titulo-site">
      <div className="pasto-site" aria-hidden="true">
        <img src={herd} alt="" fetchPriority="high" decoding="async" />
        <svg viewBox="0 0 1600 820" preserveAspectRatio="none" fill="none">
          <defs>
            <linearGradient id="curvas-pasto" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="#ffdf9a" stopOpacity=".02" />
              <stop offset=".52" stopColor="#ffdc98" stopOpacity=".48" />
              <stop offset="1" stopColor="#f6c893" stopOpacity=".13" />
            </linearGradient>
          </defs>
          <g stroke="url(#curvas-pasto)" strokeWidth="1.15">
            {Array.from({ length: 34 }, (_, n) => (
              <path
                key={n}
                d={`M-20 ${285 + n * 18}C265 ${655 + n * 10},545 ${570 + n * 9},866 ${580 + n * 15}S1320 ${270 + n * 15},1620 ${386 + n * 19}`}
              />
            ))}
          </g>
        </svg>
      </div>
      <div className="promessa">
        <h1 id="titulo-site">
          <span>
            <span>Da ordenha ao custo</span>
          </span>{" "}
          <span>
            <span>
              por <em className="destaque-editorial">litro de leite</em>
              <b>.</b>
            </span>
          </span>
        </h1>
        <p>
          Registre as ordenhas, a alimentação e os gastos. Acompanhe o resultado
          da fazenda, mesmo sem sinal.
        </p>
        <div className="acoes-capa">
          <a className="ver-telas" href="#vitrine">
            Ver como funciona
            <span aria-hidden="true">
              <ArrowUpRight size={22} />
              <ArrowUpRight size={22} />
            </span>
          </a>
          <a href="#simulador">
            Simular custo
            <ArrowRight size={19} />
          </a>
        </div>
      </div>
      <div
        className="leque-fazenda"
        role="img"
        aria-label="Telas de ordenha, início e financeiro da fazenda de exemplo"
      >
        <div className="previa-diario">
          <Screen src={milk} />
        </div>
        <div className="previa-gastos">
          <Screen src={finance} />
        </div>
        <div className="previa-resultado">
          <Screen src={panel} />
        </div>
      </div>
    </section>
  );
}
const steps = [
  {
    name: "Rebanho",
    title: "Cada animal,",
    focus: "uma ficha.",
    text: "Encontre a vaca pelo brinco e consulte pesagens, tratamentos e o histórico de produção.",
    src: herdScreen,
  },
  {
    name: "Ordenha",
    title: "O leite de",
    focus: "cada turno.",
    text: "Registre a produção por vaca ou lote. O painel separa o descarte, o consumo interno e o leite em carência.",
    src: milk,
  },
  {
    name: "Financeiro",
    title: "Quanto custa",
    focus: "cada litro?",
    text: "Veja quanto entrou e saiu do caixa. Compare os gastos da atividade com os litros produzidos no período.",
    src: finance,
  },
];
function Showcase() {
  const ref = useRef<HTMLElement>(null);
  const [index, choose] = useState(0),
    [zoom, enlarge] = useState(false),
    [playing, play] = useState(false),
    [manual, setManual] = useState(false);
  const next = (index + 1) % steps.length;
  useEffect(() => {
    const block = ref.current!;
    const startY = scrollY;
    function follow() {
      const bounds = block.getBoundingClientRect();
      const span = bounds.height - innerHeight;
      const fixed =
        getComputedStyle(block.firstElementChild!).position === "sticky" &&
        span > 10 &&
        bounds.top < 2 &&
        bounds.bottom >= innerHeight - 2;
      block.toggleAttribute("data-fixa", fixed);
      if (!fixed) {
        if (bounds.bottom < 0 || bounds.top > innerHeight) {
          setManual(false);
          play(false);
          enlarge(false);
        }
        return;
      }
      if (manual && Math.abs(scrollY - startY) > 60) {
        play(false);
        setManual(false);
      }
      if (!manual && !playing)
        choose(
          Math.max(
            0,
            Math.min(
              steps.length - 1,
              Math.floor((-bounds.top / span) * steps.length),
            ),
          ),
        );
    }
    follow();
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow);
      window.removeEventListener("resize", follow);
    };
  }, [manual, playing]);
  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      if (index === steps.length - 1) play(false);
      else choose(next);
    }, 4800);
    return () => clearTimeout(id);
  }, [playing, index, next]);
  const select = (i: number) => {
    setManual(true);
    play(false);
    choose(i);
  };
  return (
    <section
      className="mostruario"
      data-rodando={playing}
      id="vitrine"
      aria-label="Conheça o AgroLeite"
      ref={ref}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") enlarge(false);
      }}
    >
      <div className="demo-pin">
        <figure
          className={"palco-fazenda" + (zoom ? " aparelho-ampliado" : "")}
        >
          <div className="roteiro">
            <p className="nome-fazenda">
              Fazenda Boa Esperança <span>/</span> Exemplo
            </p>
            <div className="legendas-fazenda" aria-live="polite">
              {steps.map((step, i) => (
                <div
                  key={step.name}
                  className="legenda-cena"
                  aria-hidden={i !== index}
                >
                  <h2>
                    {step.title}{" "}
                    <em className="destaque-editorial">{step.focus}</em>
                  </h2>
                  <p id={"etapa-" + i}>{step.text}</p>
                </div>
              ))}
            </div>
            <div
              role="group"
              className="escolha-tela"
              aria-label="Telas da fazenda de exemplo"
            >
              {steps.map((s, i) => (
                <button
                  type="button"
                  key={s.name}
                  aria-label={s.name}
                  aria-pressed={index === i}
                  aria-describedby={"etapa-" + i}
                  onClick={() => select(i)}
                >
                  <span aria-hidden>0{i + 1}</span>
                  {s.name}
                  {index === i && playing && <i aria-hidden />}
                </button>
              ))}
            </div>
            <div className="acoes-demo">
              <div className="controle-demo">
                <button
                  type="button"
                  className="assistir"
                  onClick={() => {
                    if (!playing && index === steps.length - 1) choose(0);
                    setManual(true);
                    play(!playing);
                  }}
                >
                  {playing ? <Pause size={18} /> : <Play size={18} />}
                  {playing ? "Pausar" : "Assistir"}
                </button>
                <button
                  type="button"
                  className="proxima-tela"
                  onClick={() => select(next)}
                >
                  Ver {steps[next].name}
                  <ArrowRight size={18} />
                </button>
              </div>
              <button
                type="button"
                className="ampliar-tela"
                aria-controls="aparelho-demo"
                aria-expanded={zoom}
                onClick={() => enlarge(!zoom)}
              >
                {zoom ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
                {zoom ? "Reduzir tela" : "Ampliar tela"}
              </button>
            </div>
            <a className="pular-simulador" href="#simulador">
              Ir para o simulador <ArrowDown size={16} />
            </a>
          </div>
          <div className="dispositivo-fazenda" id="aparelho-demo">
            <div className="quadro-fazenda">
              <div className="cenario-fazenda" aria-hidden />
              <div className="celular">
                <Screen src={steps[index].src} />
              </div>
            </div>
          </div>
        </figure>
      </div>
    </section>
  );
}
function parseBR(raw: string) {
  const value = raw.trim();
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,3})?$/.test(value)) return NaN;
  const number = Number(value.replaceAll(".", "").replace(",", "."));
  return number <= 1e10 ? number : NaN;
}
function Simulator({ logged }: { logged: boolean }) {
  const [values, set] = useState<string[]>(() => {
    const defaults = ["12.000,00", "6.000", "2,50"];
    try {
      const stored = JSON.parse(
        sessionStorage.getItem("agroleite-simulador") || "null",
      );
      if (
        Array.isArray(stored) &&
        stored.length === 3 &&
        stored.every((v) => typeof v === "string" && v.length <= 18)
      )
        return stored;
    } catch {
      /* O simulador também funciona com armazenamento bloqueado. */
    }
    return defaults;
  });
  function change(i: number, value: string) {
    const updated = values.map((v, k) => (i === k ? value : v));
    set(updated);
    try {
      sessionStorage.setItem("agroleite-simulador", JSON.stringify(updated));
    } catch {
      /* Mantém a simulação em memória. */
    }
  }
  const [expense, liters, price] = values.map(parseBR);
  const valid = expense >= 0 && liters > 0 && price > 0;
  const revenue = liters * price,
    margin = revenue - expense;
  const input = (i: number) => (
    <input
      inputMode="decimal"
      maxLength={18}
      aria-invalid={
        !Number.isFinite(parseBR(values[i])) || (i > 0 && !parseBR(values[i]))
      }
      value={values[i]}
      onChange={(e) => change(i, e.target.value)}
    />
  );
  return (
    <section id="simulador" className="simulador" tabIndex={-1}>
      <div>
        <h2>
          E na <em className="destaque-editorial">sua fazenda?</em>
        </h2>
        <p>
          Troque os valores de exemplo pelos seus. Informe os gastos e os litros
          produzidos no mesmo período.
        </p>
        <p>
          A estimativa supõe a venda de todo o leite informado. Os valores ficam
          só nesta aba.
        </p>
      </div>
      <div className="conta-litro">
        <label>Gastos (R$){input(0)}</label>
        <span aria-hidden>÷</span>
        <label>Litros produzidos{input(1)}</label>
        <label className="preco-simulado">Preço do litro (R$){input(2)}</label>
        <output aria-label="Estimativa do custo por litro">
          {valid ? (
            <>
              <strong key={expense / liters}>{brl(expense / liters)}</strong>{" "}
              por litro
              <span className="lucro-simulado">
                {margin < 0 ? "Déficit" : "Sobra"} de {brl(Math.abs(margin))},
                margem de {num((margin / revenue) * 100, 1)}%
              </span>
            </>
          ) : (
            <span>
              Confira os valores. Use vírgula para os decimais e informe litros
              e preço maiores que zero.
            </span>
          )}
        </output>
        <a
          className="comecar-fazenda"
          href={logged ? "/painel" : "/criar-conta"}
        >
          {logged ? "Abrir painel" : "Cadastrar minha fazenda"}
          <ArrowRight size={18} />
        </a>
      </div>
    </section>
  );
}
const questions = [
  [
    "Posso testar sem cadastrar a fazenda?",
    "Sim. Abra a fazenda de exemplo e explore os registros fictícios. Suas alterações desaparecem ao sair do exemplo.",
  ],
  [
    "Funciona sem internet?",
    "Entre com internet e aguarde a primeira sincronização. Depois, registre o manejo sem sinal. Ao reconectar, abra o painel para enviar as pendências.",
  ],
  [
    "Onde ficam meus registros?",
    "Na conta, os lançamentos sincronizados ficam disponíveis nos outros aparelhos. A opção Dados neste aparelho guarda tudo apenas no navegador atual.",
  ],
  [
    "Preciso instalar o aplicativo?",
    "Você pode usar pelo navegador ou adicionar o AgroLeite à tela inicial do Android ou iPhone.",
  ],
  [
    "Como falo com o suporte?",
    "Abra Meu perfil, entre em Suporte, privacidade e exclusão de conta e descreva o problema. Não envie senhas ou códigos.",
  ],
];
export function Landing({ state }: { state: Session }) {
  const [busy, setBusy] = useState(false),
    [error, fail] = useState("");
  const logged = !!state.user;
  useEffect(() => {
    const sections = document.querySelectorAll<HTMLElement>(
      ".abertura-fazenda,.acesso-site,.duvidas,.simulador",
    );
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    const clamp = (x: number) => Math.max(0, Math.min(1, x));
    const move = () => {
      frame = 0;
      sections.forEach((el) => {
        const r = el.getBoundingClientRect();
        el.style.setProperty(
          "--partida",
          String(media.matches ? 0 : clamp(-r.top / r.height)),
        );
        el.style.setProperty(
          "--chegada",
          String(media.matches ? 0 : clamp(r.top / innerHeight)),
        );
      });
    };
    const tick = () => {
      if (!frame) frame = requestAnimationFrame(move);
    };
    tick();
    window.addEventListener("scroll", tick, { passive: true });
    window.addEventListener("resize", tick);
    media.addEventListener("change", tick);
    const anchor = document.getElementById(location.hash.slice(1));
    if (anchor) anchor.scrollIntoView({ behavior: "instant" });
    return () => {
      window.removeEventListener("scroll", tick);
      window.removeEventListener("resize", tick);
      media.removeEventListener("change", tick);
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <main className="acesso apresentacao" id="inicio">
      <Update busy={busy} />
      <Navigation logged={logged} />
      <Hero />
      <Showcase />
      <Simulator logged={logged} />
      <section className="ceu acesso-site" id="acesso" tabIndex={-1}>
        <h2>
          Abra o <em className="destaque-editorial">AgroLeite.</em>
        </h2>
        <div className="opcoes-entrada">
          {logged ? (
            <a href="/painel">
              Voltar ao painel <ArrowUpRight size={19} />
            </a>
          ) : (
            <>
              {state.google && (
                <button
                  disabled={busy}
                  type="button"
                  onClick={async () => {
                    setBusy(true);
                    fail("");
                    try {
                      await startGoogle();
                    } catch (e) {
                      fail(errorText(e));
                      setBusy(false);
                    }
                  }}
                >
                  <GoogleMark />
                  {busy ? "Abrindo o Google…" : "Continuar com o Google"}
                </button>
              )}
              <a href="/criar-conta">Criar conta</a>
              <a href="/entrar">Entrar com e-mail</a>
            </>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="perfil-local">
          <a href="/painel?demo=1">Explorar fazenda de exemplo</a>
          <a href="/registros">Dados neste aparelho</a>
        </div>
        <img
          className="paisagem"
          src={pasture}
          width="2172"
          height="724"
          loading="lazy"
          alt="Vaca Nelore e bezerro no pasto ao pôr do sol"
        />
      </section>
      <section className="duvidas" id="duvidas" tabIndex={-1}>
        <div className="retrato">
          <img
            src={portrait}
            alt="Bovino Nelore em Porto Feliz, São Paulo"
            loading="lazy"
          />
        </div>
        <div>
          <h2>
            Antes de <em className="destaque-editorial">começar.</em>
          </h2>
          {questions.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus size={22} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
          <a className="acao-abrir" href={logged ? "/painel" : "#acesso"}>
            Abrir o AgroLeite
            <ArrowUpRight size={20} />
          </a>
          <a className="voltar-inicio" href="#inicio">
            Voltar ao início
            <ArrowUp size={18} />
          </a>
        </div>
      </section>
      <footer>
        <Wordmark />
        <span>Gestão da pecuária leiteira</span>
        <a href="/termos">Termos de uso</a>
        <a href="/privacidade">Política de privacidade</a>
      </footer>
    </main>
  );
}
