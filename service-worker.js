/* Portable Documentation offline cache */
const CACHE_NAME = "portable-docs-v40";
const APP_SHELL = [
  "./",
  "./index.html",
  "./dockIO.html",
  "./styles.css",
  "./styles.css?v=38",
  "./app.js",
  "./app.js?v=37",
  "./markdown-renderer.js?v=37",
  "./preview-worker.js?v=37",
  "./manifest.webmanifest?v=34",
  "./vendor/marked.umd.js",
  "./vendor/dompurify.min.js",
  "./vendor/blockio/index.html?dockio",
  "./vendor/blockio/favicon.svg",
  "./vendor/blockio/assets/index.js",
  "./vendor/blockio/assets/index.css",
  "./vendor/wavereact.js?v=35",
  "./vendor/monaco/vs/loader.js",
  "./icons/favicon.svg",
  "./icons/icon-192.png?v=34",
  "./icons/icon-512.png?v=34",
  "./icons/apple-touch-icon.png?v=34"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok && new URL(request.url).origin === self.location.origin) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => cached);

      // Prefer cache for Monaco chunks once seen; otherwise network-first with fallback.
      if (cached && request.url.includes("/vendor/monaco/")) return cached;
      return cached || network;
    })
  );
});
