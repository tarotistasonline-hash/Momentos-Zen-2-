/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";
import { registerRoute } from "workbox-routing";
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from "workbox-strategies";
import { ExpirationPlugin } from "workbox-expiration";
import { CacheableResponsePlugin } from "workbox-cacheable-response";
import { handleOfflineApiRequest } from "./utils/offlineReadings";

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

const READINGS_CACHE = "zen-readings-cache-v1";
const SHELL_CACHE = "zen-app-shell-v2";
const ASSETS_CACHE = "zen-static-assets-v2";
const MEDIA_CACHE = "zen-media-assets-v2";

const DETERMINISTIC_READING_ROUTES = new Set([
  "/api/articles/expand",
  "/api/astrology",
  "/api/zodiac-profile",
  "/api/numerology",
  "/api/tree-of-life",
]);

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

// Activate immediately so offline support takes effect on first load
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(["/", "/index.html"]).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  const validCaches = new Set([READINGS_CACHE, SHELL_CACHE, ASSETS_CACHE, MEDIA_CACHE, "google-fonts-cache", "gstatic-fonts-cache"]);
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => !key.startsWith("workbox-precache") && !validCaches.has(key))
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

// Cache Google Fonts stylesheets & font files
registerRoute(
  ({ url }) => url.origin === "https://fonts.googleapis.com",
  new CacheFirst({
    cacheName: "google-fonts-cache",
    plugins: [
      new ExpirationPlugin({ maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

registerRoute(
  ({ url }) => url.origin === "https://fonts.gstatic.com",
  new CacheFirst({
    cacheName: "gstatic-fonts-cache",
    plugins: [
      new ExpirationPlugin({ maxEntries: 16, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

// Cache navigation requests (App Shell) with offline fallback to cached / or /index.html
registerRoute(
  ({ request }) => request.mode === "navigate",
  async ({ request }) => {
    const cache = await caches.open(SHELL_CACHE);
    try {
      const networkResponse = await fetch(request);
      if (networkResponse && networkResponse.ok) {
        cache.put("/", networkResponse.clone()).catch(() => {});
      }
      return networkResponse;
    } catch {
      const precached = await caches.match("/index.html", { ignoreSearch: true });
      if (precached) return precached;
      const shell = (await cache.match("/")) || (await cache.match("/index.html"));
      if (shell) return shell;
      return new Response("Offline", { status: 503, statusText: "Offline" });
    }
  }
);

// Use NetworkFirst for scripts, styles, and manifests so updates appear immediately when online
registerRoute(
  ({ request, url }) =>
    url.origin === self.location.origin &&
    !url.pathname.startsWith("/api/") &&
    ["script", "style", "manifest"].includes(request.destination),
  new NetworkFirst({
    cacheName: ASSETS_CACHE,
    networkTimeoutSeconds: 4,
    plugins: [
      new ExpirationPlugin({ maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 30 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

// Cache fonts, images, and audio with StaleWhileRevalidate for fast playback and offline support
registerRoute(
  ({ request, url }) =>
    url.origin === self.location.origin &&
    !url.pathname.startsWith("/api/") &&
    ["font", "image", "audio"].includes(request.destination),
  new StaleWhileRevalidate({
    cacheName: MEDIA_CACHE,
    plugins: [
      new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 30 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

function buildReadingCacheKey(pathname: string, body: any): string {
  const normalized = JSON.stringify(body || {});
  return `${self.location.origin}/_zen_reading_cache${pathname}?q=${encodeURIComponent(normalized)}`;
}

// Intercept API calls (POST & GET) to cache live readings and provide full offline reading texts
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    url.origin !== self.location.origin ||
    !url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/api/visits")
  ) {
    return;
  }

  event.respondWith(
    (async () => {
      let body: any = {};
      if (event.request.method === "POST") {
        try {
          body = await event.request.clone().json();
        } catch {
          body = {};
        }
      }

      const isDeterministic = DETERMINISTIC_READING_ROUTES.has(url.pathname);
      const cacheKey = isDeterministic ? buildReadingCacheKey(url.pathname, body) : null;

      try {
        const networkResponse = await fetch(event.request.clone());
        if (networkResponse && networkResponse.ok && cacheKey) {
          const readingsCache = await caches.open(READINGS_CACHE);
          readingsCache.put(cacheKey, networkResponse.clone()).catch(() => {});
        }
        return networkResponse;
      } catch {
        // Offline: try cached live reading first for deterministic routes
        if (cacheKey) {
          const readingsCache = await caches.open(READINGS_CACHE);
          const cachedReading = await readingsCache.match(cacheKey);
          if (cachedReading) {
            return cachedReading;
          }
        }

        // Generate localized offline reading payload
        const offlinePayload = handleOfflineApiRequest(url.pathname, body);
        if (offlinePayload) {
          return new Response(
            JSON.stringify({ ...offlinePayload, isOfflineSW: true }),
            {
              status: 200,
              headers: {
                "Content-Type": "application/json",
                "X-Zen-Offline-SW": "true",
              },
            }
          );
        }

        return new Response(
          JSON.stringify({ error: true, offline: true, message: "Sin conexión a internet." }),
          { status: 503, headers: { "Content-Type": "application/json" } }
        );
      }
    })()
  );
});
