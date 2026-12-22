const CACHE_NAME = "cuzdanim-v5";
const ASSETS = [
  "./",
  "./onboarding.js",
  "./i18n.js",
  "./icon-180.png",
  "./index.html",
  "./style.css",
  "./db.js",
  "./notifications.js",
  "./accounts.js",
  "./store.js",
  "./rates.js",
  "./app.js",
  "./manifest.json",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((c) => c.addAll(ASSETS).catch(() => {}))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) =>
        Promise.all(
          ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname !== self.location.hostname) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const cp = res.clone();
          caches
            .open(CACHE_NAME)
            .then((c) => c.put(req, cp))
            .catch(() => {});
          return res;
        })
        .catch(() => caches.match(req)),
    );
    return;
  }
  e.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const cp = res.clone();
            caches
              .open(CACHE_NAME)
              .then((c) => c.put(req, cp))
              .catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match("./index.html"));
    }),
  );
});

self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});
