// O cache só aceita arquivos públicos do build. Registros e respostas da API ficam fora.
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
  if (e.data === "atualizar") self.skipWaiting();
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
        try {
          const response = await fetch(request);
          if (response.ok) return response;
        } catch {}
        return (await cache.match("/painel")) || Response.error();
      }
      return (await cache.match(pathname)) || fetch(request);
    })(),
  );
});
