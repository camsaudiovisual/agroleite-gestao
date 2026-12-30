import { useEffect, useState } from "react";
export function Update() {
  const [waiting, set] = useState<ServiceWorker | null>(null);
  const [error, fail] = useState(false);
  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    let registration: ServiceWorkerRegistration | undefined;
    const changed = () => {
      const worker = registration?.installing;
      if (registration?.waiting) set(registration.waiting);
      if (worker)
        worker.addEventListener("statechange", () => {
          if (
            worker.state === "installed" &&
            navigator.serviceWorker.controller
          )
            set(worker);
          if (
            worker.state === "redundant" &&
            !navigator.serviceWorker.controller
          )
            fail(true);
        });
    };
    const check = () => {
      if (document.visibilityState === "visible" && navigator.onLine)
        registration?.update().catch(() => {});
    };
    const timer = setInterval(check, 300000);
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((r) => {
        registration = r;
        changed();
        r.addEventListener("updatefound", changed);
      })
      .catch(() => fail(!navigator.serviceWorker.controller));
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    return () => {
      clearInterval(timer);
      registration?.removeEventListener("updatefound", changed);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, []);
  if (error)
    return (
      <div className="ribbon">
        Abertura offline indisponível neste navegador.
      </div>
    );
  if (!waiting) return null;
  return (
    <div className="ribbon">
      Nova versão disponível
      <button
        type="button"
        onClick={() => {
          if (waiting.state === "activated") {
            location.reload();
            return;
          }
          navigator.serviceWorker.addEventListener(
            "controllerchange",
            () => location.reload(),
            { once: true },
          );
          waiting.postMessage("atualizar");
        }}
      >
        Atualizar agora
      </button>
    </div>
  );
}
