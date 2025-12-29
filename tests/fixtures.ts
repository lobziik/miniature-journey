/**
 * Test fixtures and utilities for Service Worker E2E tests
 */

import { test as base, type Page } from "@playwright/test";

/**
 * Wait for Service Worker to be ready, activated, and controlling the page.
 */
export async function waitForSW(page: Page): Promise<void> {
  // Wait for SW to be ready and controller to be set
  await page.waitForFunction(
    async () => {
      const reg = await navigator.serviceWorker.ready;
      // Ensure SW is activated
      if (!reg.active || reg.active.state !== "activated") {
        return false;
      }
      // Ensure controller is set (happens after clients.claim())
      return navigator.serviceWorker.controller !== null;
    },
    { timeout: 5000 },
  );
  // Brief wait for context to stabilize after claim
  await page.waitForTimeout(50);
}

/**
 * Get all cache names in the browser
 */
export async function getCacheNames(page: Page): Promise<string[]> {
  return page.evaluate(() => caches.keys());
}

/**
 * Get all cached URLs from a specific cache
 */
export async function getCachedUrls(page: Page, cacheName: string): Promise<string[]> {
  return page.evaluate(async (name) => {
    const cache = await caches.open(name);
    const requests = await cache.keys();
    return requests.map((r) => new URL(r.url).pathname);
  }, cacheName);
}

/**
 * Get precache name (finds cache containing 'precache')
 */
export async function getPrecacheName(page: Page): Promise<string | undefined> {
  const names = await getCacheNames(page);
  return names.find((n) => n.includes("precache"));
}

/**
 * Get all URLs from the precache
 */
export async function getPrecachedUrls(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const keys = await caches.keys();
    const precacheName = keys.find((k) => k.includes("precache"));
    if (!precacheName) {
      return [];
    }
    const cache = await caches.open(precacheName);
    const requests = await cache.keys();
    return requests.map((r) => new URL(r.url).pathname);
  });
}

/**
 * Extended test with SW-ready fixture
 */
export const test = base.extend<{ swReady: true }>({
  swReady: async ({ page }, use) => {
    await page.goto("/");
    await waitForSW(page);
    await use(true);
  },
});

export { expect } from "@playwright/test";

// ==================== PRECACHE MANIFEST HELPERS ====================

/** Precache entry from SW manifest */
export interface PrecacheEntry {
  url: string;
  revision: string;
}

/**
 * Extract precache manifest from bundled SW source code.
 * Parses the precache entries array injected by the build script.
 * Works with minified output where variable names are removed.
 * @param swSource - The bundled SW JavaScript source code
 * @returns Array of precache entries with url and revision
 * @throws Error if precache entries cannot be found in the source
 */
export function extractPrecacheManifest(swSource: string): PrecacheEntry[] {
  // Match the precache array in minified IIFE output
  // Format: [{url:"/",revision:"..."},{url:"...",revision:"..."}]
  // The array contains objects with url and revision properties
  // Revision can be hex (md5) or alphanumeric (bun hash)
  const match = swSource.match(
    /\[\{url:"[^"]*",revision:"[a-z0-9]{8}"\}(?:,\{url:"[^"]*",revision:"[a-z0-9]{8}"\})*\]/,
  );
  if (!match?.[0]) {
    throw new Error("Could not find precache entries array in SW source");
  }

  // Convert minified JS object notation to JSON
  // {url:"...",revision:"..."} -> {"url":"...","revision":"..."}
  const jsonStr = match[0].replace(/(\w+):/g, '"$1":');

  return JSON.parse(jsonStr) as PrecacheEntry[];
}

/** Changed entry showing old and new revision */
export interface ChangedEntry {
  url: string;
  oldRevision: string | null;
  newRevision: string;
}

/**
 * Find entries that changed between two precache manifests.
 * Useful for testing that only specific files were invalidated.
 * @param oldManifest - Previous precache manifest
 * @param newManifest - New precache manifest
 * @returns Array of entries where revision changed (or entry is new)
 */
export function findChangedEntries(
  oldManifest: PrecacheEntry[],
  newManifest: PrecacheEntry[],
): ChangedEntry[] {
  const oldMap = new Map(oldManifest.map((e) => [e.url, e.revision]));

  return newManifest
    .filter((entry) => oldMap.get(entry.url) !== entry.revision)
    .map((entry) => ({
      url: entry.url,
      oldRevision: oldMap.get(entry.url) ?? null,
      newRevision: entry.revision,
    }));
}
