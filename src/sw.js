// O cache só aceita arquivos públicos do build. Registros e respostas da API ficam fora.
const commit = self.__AGROLEITE_COMMIT__;
const files = self.__AGROLEITE_FILES__;
const namePrefix = "agroleite-web-";
const name = namePrefix + self.__AGROLEITE_VERSION__;
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(name);
      await cache.addAll(
        files.map((path) => new Request(path, { cache: "reload" })),
      );
      // Um nó da CDN ainda pode responder com o HTML da publicação anterior.
      const html = await (await cache.match("/painel"))?.text();
      const entry = files.find(
        (path) => path.startsWith("/assets/index-") && path.endsWith(".js"),
      );
      if (!entry || !html?.includes(entry)) {
        await caches.delete(name);
        throw new Error("Aguarde a publicação completa do AgroLeite.");
      }
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith(namePrefix) && k !== name)
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("message", (e) => {
  if (e.data?.type === "agroleite-versao")
    e.source?.postMessage({ type: "agroleite-versao", commit });
});
self.addEventListener("push", (event) => {
  const payload = (() => {
    try {
      return event.data?.json() || {};
    } catch {
      return { body: event.data?.text() || "" };
    }
  })();
  const title = payload.title || "AgroLeite Gestão";
  const body = payload.body || "Você tem um novo lembrete na fazenda.";
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icone-192.png",
      badge: "/favicon-48.png",
      tag: payload.tag || "agroleite-push",
      data: { page: payload.page || "inicio" },
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const page = event.notification.data?.page || "inicio";
  const target = "/painel#" + page;
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((list) => {
        for (const client of list) {
          if (new URL(client.url).origin === self.location.origin) {
            client.navigate(target).catch(() => {});
            return client.focus();
          }
        }
        return self.clients.openWindow(target);
      }),
  );
});
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || request.headers.has("Authorization")) return;
  const { origin, pathname } = new URL(request.url);
  if (origin !== self.location.origin) return;
  const page =
    request.mode === "navigate" &&
    [
      "/",
      "/painel",
      "/painel/",
      "/administracao",
      "/registros",
      "/entrar",
      "/criar-conta",
      "/privacidade",
      "/termos",
      "/index.html",
    ].includes(pathname);
  if (!page && !files.includes(pathname)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(name);
      if (page) {
        // Todas as rotas da PWA usam o mesmo HTML público. Sirva o HTML e os
        // recursos da mesma versão, inclusive durante a publicação no Pages.
        return (await cache.match("/painel")) || fetch(request);
      }
      return (await cache.match(pathname)) || fetch(request);
    })(),
  );
});
