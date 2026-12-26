const CACHE_NAME = "kyoto-english-v20261226d";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css?v=20261226d",
  "./app.js?v=20261226d",
  "./data.js?v=20261226d",
  "./icon.png?v=20261226d",
  "./icon-dark.png?v=20261226d",
  "./icon-192.png?v=20261226d",
  "./manifest.json?v=20261226d",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network-first so phones always grab the latest GitHub Pages update immediately
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok && event.request.url.startsWith(self.location.origin)) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
