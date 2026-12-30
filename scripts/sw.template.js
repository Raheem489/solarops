// Filled in by build-sw.mjs. Each build has its own cache, so versions never mix.
const CACHE_NAME = __CACHE_NAME__;
const PRECACHE = __PRECACHE__;
const NAVIGATION_DATA_TIMEOUT_MS = 3000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" })))),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith("solarops-") && name !== CACHE_NAME)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.headers.has("RSC")) {
    // Next.js navigation data. Failing quickly on a weak signal makes Next.js fall back to a
    // full page load, which is answered from the cache below.
    event.respondWith(
      fetch(request, { signal: AbortSignal.timeout(NAVIGATION_DATA_TIMEOUT_MS) }),
    );
    return;
  }

  // Pages read their record id from the query string in the browser, so one copy serves all ids.
  event.respondWith(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.match(url.pathname, { ignoreVary: true }))
      .then((cached) => cached ?? fetch(request)),
  );
});
