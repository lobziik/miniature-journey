/**
 * Service Worker for PWA Template
 * Using Workbox for caching strategies
 *
 * Features:
 * - Precaching with revision hashes (auto cache invalidation)
 * - Cache-first for app shell
 * - Offline fallback
 * - Auto cleanup of old caches
 */

import { ExpirationPlugin } from "workbox-expiration";
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute, setCatchHandler } from "workbox-routing";
import { CacheFirst, NetworkFirst, NetworkOnly } from "workbox-strategies";
import type { SWMessage } from "./types";

declare const self: ServiceWorkerGlobalScope;

// ==================== PRECACHING ====================

// {{PRECACHE_MANIFEST}}
// Will be replaced by build script with:
// const PRECACHE_ENTRIES = [{ url: '/', revision: '...' }, ...];

declare const PRECACHE_ENTRIES: Array<{ url: string; revision: string }>;

// Precache all static assets with revision-based invalidation
// Workbox automatically handles install/activate lifecycle
precacheAndRoute(PRECACHE_ENTRIES);

// Clean up old precaches from previous versions
cleanupOutdatedCaches();

// ==================== RUNTIME CACHING ====================

// Cache-first for images (with expiration)
registerRoute(
  ({ request }) => request.destination === "image",
  new CacheFirst({
    cacheName: "images",
    plugins: [
      new ExpirationPlugin({
        maxEntries: 50,
        maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
      }),
    ],
  }),
);

// Cache-first for fonts
registerRoute(
  ({ request }) => request.destination === "font",
  new CacheFirst({
    cacheName: "fonts",
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 365 * 24 * 60 * 60, // 1 year
      }),
    ],
  }),
);

// Cache-first for audio
registerRoute(
  ({ request }) => request.destination === "audio",
  new CacheFirst({
    cacheName: "audio",
    plugins: [
      new ExpirationPlugin({
        maxEntries: 50,
        maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
      }),
    ],
  }),
);

// ==================== VERSION FILE (NEVER CACHED) ====================

// version.json must always hit network for remote cache invalidation to work.
// Never cache it - offline users will simply skip version checks.
registerRoute(({ url }) => url.pathname === "/version.json", new NetworkOnly());

// ==================== NAVIGATION (SPA FALLBACK) ====================

// Handle all navigation requests with network-first, falling back to cached index.html
const navigationHandler = new NetworkFirst({
  cacheName: "navigations",
  networkTimeoutSeconds: 3,
});

registerRoute(
  new NavigationRoute(async (params) => {
    try {
      return await navigationHandler.handle(params);
    } catch {
      // Network failed - return cached index.html for SPA routing
      const fallback = await matchPrecache("/index.html");
      if (fallback) {
        return fallback;
      }
      return Response.error();
    }
  }),
);

// ==================== CATCH HANDLER (OTHER FAILURES) ====================

// Fallback for any other failed requests
setCatchHandler(async ({ request }) => {
  if (request.destination === "document") {
    const cachedResponse = await matchPrecache("/index.html");
    if (cachedResponse) {
      return cachedResponse;
    }
  }
  return Response.error();
});

// ==================== MESSAGE HANDLING ====================

self.addEventListener("message", (event) => {
  const message = event.data as SWMessage | null;
  if (!message?.type) {
    return;
  }

  switch (message.type) {
    case "SKIP_WAITING":
      void self.skipWaiting();
      break;

    case "FORCE_CLEAR_CACHES":
      event.waitUntil(
        (async () => {
          // Clear all caches
          const cacheNames = await caches.keys();
          await Promise.all(cacheNames.map((name) => caches.delete(name)));
          console.log("[SW] All caches cleared");

          // Notify all window clients to reload
          const clients = await self.clients.matchAll({ type: "window" });
          for (const client of clients) {
            client.postMessage({ type: "CACHES_CLEARED" });
          }
        })(),
      );
      break;
  }
});

// ==================== ACTIVATION ====================

// Claim clients immediately on activation
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
