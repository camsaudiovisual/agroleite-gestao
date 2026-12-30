import { useState, useRef, useEffect } from "react";
import {
  CloudCheck,
  CloudOff,
  RefreshCw,
  HardDrive,
  Download,
  Undo2,
  AlertTriangle,
} from "lucide-react";
import {
  type User,
  ApiError,
  endpoint,
  errorText,
  matchesAccount,
} from "./api.ts";
import {
  rememberUser,
  actorName,
  synchronize,
  resolveConflict,
  type Snapshot,
} from "./sync.ts";
import { backup, download, storeData, loadData } from "./repository.ts";
import { type Data } from "./domain.ts";
import { titles } from "./actions.ts";
import { Btn, Sheet } from "./ui.tsx";

export function useCloud(
  user: User | null,
  data: Data,
  set: (data: Data) => void,
  saving: { current: boolean },
  paused: boolean,
) {
  const [busy, working] = useState(false),
    [problem, fail] = useState(""),
    [last, checked] = useState("");
  const state = useRef(data),
    running = useRef(false),
    waiting = useRef(false);
  state.current = data;
  const scope = "conta:" + user?.id;
  const onHold = useRef(paused);
  onHold.current = paused;
  const backoff = useRef(1500);
  const timer = useRef<number | undefined>(undefined);
  function plan(delay: number) {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void sync(), delay);
  }
  async function replace(next: Data) {
    if (saving.current || state.current.revision !== next.revision)
      throw Error("Os dados mudaram. Atualize o painel e tente novamente.");
    if (!user || !matchesAccount(user.id))
      throw new ApiError("A conta mudou em outra aba.", 409);
    saving.current = true;
    try {
      await storeData(next, scope);
      state.current = next;
      set(next);
      localStorage.setItem("agroleite-revisao", scope + ":" + next.revision);
    } finally {
      saving.current = false;
    }
  }
  async function sync() {
    if (
      !user ||
      !navigator.onLine ||
      onHold.current ||
      document.visibilityState === "hidden"
    )
      return;
    if (!matchesAccount(user.id)) {
      location.replace("/painel");
      return;
    }
    if (running.current || saving.current) {
      waiting.current = true;
      return;
    }
    running.current = true;
    working(true);
    const source = state.current;
    try {
      const next = await synchronize(source);
      if (onHold.current || state.current !== source || saving.current) {
        waiting.current = true;
        return;
      }
      if (next !== source) await replace(next);
      fail("");
      checked(new Date().toISOString());
      backoff.current = 1500;
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.status === 401 || err.message.includes("outra aba"))
      ) {
        location.replace("/painel");
        return;
      }
      fail(errorText(err));
      if (err instanceof Error && err.message.includes("outra aba")) {
        const latest = await loadData(scope);
        if (latest.revision > state.current.revision) set(latest);
      }
      backoff.current = Math.min(60000, backoff.current * 2);
    } finally {
      working(false);
      running.current = false;
      plan(
        waiting.current
          ? 300
          : backoff.current > 1500
            ? backoff.current
            : 60000,
      );
      waiting.current = false;
    }
  }
  const pending = data.cloud?.pending.length || 0;
  useEffect(() => {
    if (!user || paused) return;
    const wake = () => plan(130);
    const event = async (e: StorageEvent) => {
      if (
        e.key === "agroleite-revisao" &&
        e.newValue?.startsWith(scope + ":") &&
        !saving.current
      ) {
        const next = await loadData(scope);
        if (next.revision > state.current.revision) set(next);
        wake();
      }
    };
    window.addEventListener("online", wake);
    window.addEventListener("focus", wake);
    window.addEventListener("storage", event);
    document.addEventListener("visibilitychange", wake);
    wake();
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("online", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("storage", event);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [user, pending, paused]);
  const conflicts = Object.keys(data.cloud?.conflicts || {}).length;
  const local =
    !user || !data.cloud || data.cloud.privateIds.includes(data.active);
  const label = local
    ? "Dados neste aparelho"
    : conflicts
      ? "Revisar sincronização"
      : pending
        ? pending + (pending === 1 ? " envio pendente" : " envios pendentes")
        : !navigator.onLine
          ? "Sem internet"
          : problem
            ? "Falha ao sincronizar"
            : busy
              ? "Sincronizando…"
              : last || data.cloud?.lastSync
                ? "Tudo sincronizado"
                : "Aguardando conexão";
  const Icon = local
    ? HardDrive
    : problem || conflicts || !navigator.onLine
      ? CloudOff
      : busy || pending
        ? RefreshCw
        : CloudCheck;
  return {
    label,
    Icon,
    conflicts,
    local,
    problem,
    busy,
    pending,
    sync,
    replace,
    last: last || data.cloud?.lastSync,
  };
}
type CloudState = ReturnType<typeof useCloud>;
export function StorageSheet({
  data,
  user,
  sync,
  example,
}: {
  data: Data;
  user: User | null;
  sync: CloudState;
  example: boolean;
}) {
  const cloud = data.cloud;
  const [trusted, setTrusted] = useState(
    !!localStorage.getItem("agroleite-offline"),
  );
  const [problem, fail] = useState(""),
    [review, select] = useState<{
      id: string;
      snapshot: Snapshot | null;
    } | null>(null);
  const [working, setWorking] = useState(false);
  async function action(run: () => Promise<void>) {
    if (working) return;
    setWorking(true);
    fail("");
    try {
      await run();
    } catch (err) {
      fail(errorText(err));
    } finally {
      setWorking(false);
    }
  }
  function resolve(reapply: boolean) {
    if (!review || !user) return;
    void action(async () => {
      const next = resolveConflict(
        data,
        review.id,
        review.snapshot,
        reapply,
        actorName(user),
      );
      await sync.replace(next);
      select(null);
      await sync.sync();
    });
  }
  return (
    <Sheet title={user && !example ? "Sincronização" : "Armazenamento"}>
      {user && cloud && !example ? (
        <div className="stack sync-panel">
          <div>
            <strong className="with-icon">
              <sync.Icon size={20} />
              {sync.label}
            </strong>
            {navigator.onLine && (
              <p className="hint">
                {sync.local
                  ? "Esta fazenda é da versão anterior e permanece só neste aparelho."
                  : "Cada lançamento fica salvo no aparelho até a confirmação da nuvem."}
              </p>
            )}
            {sync.last && (
              <p className="hint">
                Última verificação em{" "}
                {new Date(sync.last).toLocaleString("pt-BR")}
              </p>
            )}
            {sync.problem && <p className="warning">{sync.problem}</p>}
          </div>
          {navigator.onLine ? (
            <Btn
              disabled={sync.busy || working}
              className="primary wide"
              onClick={() => void sync.sync()}
            >
              <RefreshCw size={18} />
              Sincronizar agora
            </Btn>
          ) : (
            <p className="warning" role="status">
              {sync.pending
                ? "Sem internet. Os lançamentos serão enviados ao reconectar."
                : "Sem internet. Não há envios pendentes neste aparelho."}
            </p>
          )}
          {cloud.pending.some((c) => cloud.access[c.farmId]?.readonly) && (
            <p className="warning">
              Há lançamentos salvos neste aparelho em fazendas no modo de
              consulta. O envio será retomado após a regularização da
              assinatura.
            </p>
          )}
          {Object.entries(cloud.conflicts).map(([id, text]) => {
            const changes = cloud.pending.filter((c) => c.farmId === id);
            const snapshot = review?.id === id ? review.snapshot : null;
            return (
              <section key={id} className="sync-conflict">
                <strong className="with-icon">
                  <AlertTriangle size={18} />
                  {data.farms.find((f) => f.id === id)?.name}
                </strong>
                <p>{text}</p>
                <p className="hint">Neste aparelho</p>
                <ul>
                  {changes.map((c) => (
                    <li key={c.key}>
                      {titles[c.kind]} ·{" "}
                      {c.fields
                        .filter(([k]) =>
                          [
                            "tag",
                            "date",
                            "name",
                            "title",
                            "liters",
                            "time",
                            "description",
                            "value",
                            "medicine",
                            "qty",
                          ].includes(k),
                        )
                        .map(([, v]) => v)
                        .filter(Boolean)
                        .join(" · ")}
                    </li>
                  ))}
                </ul>
                {review?.id === id ? (
                  <>
                    {snapshot && (
                      <>
                        <strong>
                          Na nuvem · versão {snapshot.access.version}
                        </strong>
                        <ul>
                          {snapshot.farm.audit
                            .slice(-5)
                            .reverse()
                            .map((row) => (
                              <li key={row.id}>
                                {row.text} · {row.by} ·{" "}
                                {new Date(row.at).toLocaleString("pt-BR")}
                              </li>
                            ))}
                        </ul>
                      </>
                    )}
                    <p className="hint">
                      Reaplicar confere as regras de novo. Arquivar guarda estes
                      envios só no aparelho e restaura a versão da nuvem.
                    </p>
                    <div className="actions">
                      <Btn
                        disabled={working}
                        className="primary"
                        onClick={() => resolve(true)}
                      >
                        Reaplicar meus lançamentos
                      </Btn>
                      <Btn disabled={working} onClick={() => resolve(false)}>
                        <Undo2 size={17} />
                        Arquivar e restaurar
                      </Btn>
                    </div>
                  </>
                ) : (
                  <Btn
                    disabled={working || sync.busy}
                    onClick={() =>
                      action(async () => {
                        const snapshot =
                          changes[0]?.kind === "fazenda"
                            ? null
                            : await endpoint<Snapshot>("fazendas/" + id);
                        select({ id, snapshot });
                      })
                    }
                  >
                    Conferir versões
                  </Btn>
                )}
              </section>
            );
          })}
          {problem && (
            <p role="alert" className="warning">
              {problem}
            </p>
          )}
          {!!cloud.detached?.length && (
            <Btn
              onClick={() =>
                download(
                  new Blob([JSON.stringify(cloud.detached, null, 2)], {
                    type: "application/json",
                  }),
                  "agroleite-arquivados.json",
                )
              }
            >
              <Download size={17} />
              Baixar envios arquivados ({cloud.detached.length})
            </Btn>
          )}
          <label className="checkline">
            <input
              type="checkbox"
              checked={trusted}
              onChange={(e) => {
                rememberUser(user, e.target.checked);
                setTrusted(e.target.checked);
              }}
            />
            Permitir reabrir sem internet neste aparelho pessoal
          </label>
          <p className="hint">
            Até {new Date(user.expira_em * 1000).toLocaleString("pt-BR")}. Em
            aparelho compartilhado, mantenha essa opção desligada e saia da
            conta ao terminar.
          </p>
          <a className="link" href="#perfil">
            Meu perfil e acesso
          </a>
        </div>
      ) : (
        <p>
          {example
            ? "Este exemplo é temporário. As alterações somem ao sair."
            : "Os registros ficam neste navegador. Não há sincronização entre aparelhos. Faça uma cópia antes de limpar os dados."}
        </p>
      )}
      <Btn onClick={() => backup(data)}>
        <Download size={18} />
        Exportar dados
      </Btn>
    </Sheet>
  );
}
