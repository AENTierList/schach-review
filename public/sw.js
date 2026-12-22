/* ChessCheck Service Worker: Offline-Modus, schnelle Starts, Benachrichtigungen. */
const VERSION = "v22";
const STATIC = `static-${VERSION}`;
const PAGES = `pages-${VERSION}`;
const DATA = `data-${VERSION}`;
const KEEP = [STATIC, PAGES, DATA];

const PRECACHE = [
  "/",
  "/training",
  "/profile",
  "/review",
  "/friends",
  "/settings",
  "/site.webmanifest",
  "/logo.png",
  "/android-chrome-192x192.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((c) => Promise.allSettled(PRECACHE.map((u) => c.add(u))))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (!KEEP.includes(key)) await caches.delete(key);
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

const isStatic = (url) =>
  url.origin === self.location.origin &&
  /^\/(_next\/static|piece|sounds|icons|engines|puzzles)\//.test(url.pathname);

const isAsset = (url) =>
  url.origin === self.location.origin &&
  /\.(png|ico|svg|webmanifest|woff2?)$/.test(url.pathname);

const isData = (url) =>
  (url.origin === self.location.origin &&
    /^\/api\/(me|stats|analyses|friends|puzzles)/.test(url.pathname)) ||
  url.hostname === "api.chess.com" ||
  (url.hostname === "lichess.org" && url.pathname.startsWith("/api/"));

const cacheFirst = async (request, cacheName) => {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok && res.type !== "opaque") cache.put(request, res.clone());
  return res;
};

const networkFirst = async (request, cacheName, key = request, timeoutMs = 0) => {
  const cache = await caches.open(cacheName);
  try {
    const res = await (timeoutMs
      ? Promise.race([
          fetch(request),
          new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), timeoutMs)),
        ])
      : fetch(request));
    if (res.ok) cache.put(key, res.clone());
    return res;
  } catch (error) {
    const hit = await cache.match(key, { ignoreSearch: true });
    if (hit) return hit;
    throw error;
  }
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Range-Anfragen (Audio) nicht anfassen
  if (request.headers.has("range")) return;

  if (request.mode === "navigate" && url.origin === self.location.origin) {
    const key = url.origin + (url.pathname.replace(/\/+$/, "") || "/");
    event.respondWith(
      networkFirst(request, PAGES, key, 5000).catch(async () => {
        const cache = await caches.open(PAGES);
        return (await cache.match(url.origin + "/")) || Response.error();
      })
    );
    return;
  }
  if (isStatic(url) || isAsset(url)) {
    event.respondWith(cacheFirst(request, STATIC));
    return;
  }
  if (isData(url)) {
    event.respondWith(networkFirst(request, DATA));
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of all) {
        if ("focus" in client) {
          await client.focus();
          if ("navigate" in client) return client.navigate(url);
          return;
        }
      }
      return self.clients.openWindow(url);
    })()
  );
});
