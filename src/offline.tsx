import { useEffect, useRef, useState } from "react";

// Cada aba recarrega por conta própria quando não houver um rascunho em edição.
export function Update({ busy = false }: { busy?: boolean }) {
  const [error, fail] = useState(false);
  const blocked = useRef(busy);
  blocked.current = busy;
  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    const sw = navigator.serviceWorker;
    const dirty = new Set<HTMLFormElement>();
    let registration: ServiceWorkerRegistration | undefined;
    let pending = false,
      disposed = false,
      reloading = false,
      checking = false;
    let timer = 0;
    const apply = () => {
      if (!pending || disposed || reloading) return;
      clearTimeout(timer);
      for (const f of dirty) if (!f.isConnected) dirty.delete(f);
      if (!navigator.onLine || document.visibilityState === "hidden") return;
      if (
        blocked.current ||
        dirty.size ||
        document.querySelector(
          "dialog[open],form[aria-busy=true],form button[type=submit]:disabled",
        ) ||
        document.activeElement?.matches(
          "input,textarea,select,[contenteditable=true]",
        )
      ) {
        timer = window.setTimeout(apply, 900);
        return;
      }
      reloading = true;
      location.reload();
    };
    const compare = () =>
      sw.controller?.postMessage({ type: "agroleite-versao" });
    const version = (e: MessageEvent) => {
      if (e.source !== sw.controller || e.data?.type !== "agroleite-versao")
        return;
      pending = e.data.commit !== import.meta.env.VITE_AGROLEITE_VERSION;
      if (pending) apply();
    };
    const check = async () => {
      if (!navigator.onLine || document.visibilityState === "hidden") return;
      apply();
      compare();
      if (!registration || checking) return;
      checking = true;
      try {
        await registration.update();
      } catch {
        /* Continua na última versão válida. */
      } finally {
        checking = false;
      }
    };
    const touch = (e: Event) => {
      const form = (e.target as Element)?.closest("form");
      if (form) {
        if (e.type === "reset") dirty.delete(form);
        else dirty.add(form);
      }
    };
    const tick = window.setInterval(check, 60000);
    sw.addEventListener("controllerchange", compare);
    sw.addEventListener("message", version);
    sw.register("/sw.js", { updateViaCache: "none" })
      .then((r) => {
        if (disposed) return;
        registration = r;
        const worker = r.installing;
        worker?.addEventListener("statechange", () => {
          if (worker.state === "redundant" && !sw.controller) fail(true);
        });
        compare();
      })
      .catch(() => fail(!sw.controller));
    document.addEventListener("input", touch, true);
    document.addEventListener("reset", touch, true);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    window.addEventListener("online", check);
    return () => {
      disposed = true;
      clearInterval(tick);
      clearTimeout(timer);
      sw.removeEventListener("controllerchange", compare);
      sw.removeEventListener("message", version);
      document.removeEventListener("input", touch, true);
      document.removeEventListener("reset", touch, true);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("online", check);
    };
  }, []);
  return error ? (
    <div className="ribbon">Abertura offline indisponível neste navegador.</div>
  ) : null;
}
