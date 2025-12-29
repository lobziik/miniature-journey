/**
 * Cache Invalidation Tests
 *
 * Tests that caches are properly invalidated when assets change.
 */

import { execSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import {
  extractPrecacheManifest,
  findChangedEntries,
  getCacheNames,
  getPrecachedUrls,
  waitForSW,
} from "./fixtures";

test.describe("Cache Invalidation", () => {
  /**
   * Verify cleanupOutdatedCaches() works - only ONE precache exists
   */
  test("only one precache exists (old caches cleaned)", async ({ page }) => {
    await page.goto("/");
    await waitForSW(page);

    const cacheNames = await getCacheNames(page);
    const precaches = cacheNames.filter((n) => n.includes("precache"));

    // cleanupOutdatedCaches() should remove old versions
    expect(precaches).toHaveLength(1);
  });

  /**
   * Verify JS/CSS changes create new cached assets with different hashes
   */
  test("JS changes create new cache entries", async ({ browser }) => {
    // 1. Get current cache state
    const context1 = await browser.newContext();
    const page1 = await context1.newPage();
    await page1.goto("/");
    await waitForSW(page1);
    const oldUrls = await getPrecachedUrls(page1);
    const oldMainJs = oldUrls.find((u) => /\/main\.[a-z0-9]+\.js/.test(u));
    await context1.close();

    // 2. Modify source and rebuild (add actual code, not comments which get minified out)
    const mainTsPath = "src/main.ts";
    const original = await readFile(mainTsPath, "utf-8");
    const testId = crypto.randomUUID();
    await writeFile(mainTsPath, `${original}\nconsole.log("build-test-${testId}");`);

    try {
      execSync("bun run build", { stdio: "inherit" });

      // 3. Fresh context to get new SW
      const context2 = await browser.newContext();
      const page2 = await context2.newPage();
      await page2.goto("/");
      await waitForSW(page2);
      const newUrls = await getPrecachedUrls(page2);
      const newMainJs = newUrls.find((u) => /\/main\.[a-z0-9]+\.js/.test(u));
      await context2.close();

      // 4. Verify hash changed
      expect(oldMainJs).toBeDefined();
      expect(newMainJs).toBeDefined();
      expect(newMainJs).not.toBe(oldMainJs);
    } finally {
      // 5. Restore original
      await writeFile(mainTsPath, original);
      execSync("bun run build", { stdio: "inherit" });
    }
  });

  /**
   * Verify icon changes are copied to dist and would be served fresh
   *
   * With per-file hashing, each icon gets its own content hash.
   * No need to modify CSS - changing icon alone triggers SW update.
   */
  test("icon changes are reflected in build output", async ({ browser }) => {
    const iconPath = "public/precache/icons/icon-32.png";
    const distIconPath = "dist/precache/icons/icon-32.png";

    // 1. Get current state
    const originalIcon = await readFile(iconPath);
    const oldDistIcon = await readFile(distIconPath);

    // 2. Modify icon (append a byte to change content)
    const modifiedIcon = Buffer.concat([originalIcon, Buffer.from([0x00])]);
    await writeFile(iconPath, modifiedIcon);

    try {
      execSync("bun run build", { stdio: "inherit" });

      // 3. Verify dist icon was updated
      const newDistIcon = await readFile(distIconPath);
      expect(newDistIcon.length).toBe(modifiedIcon.length);
      expect(newDistIcon.length).not.toBe(oldDistIcon.length);

      // 4. Fresh context should get new SW and serve updated icon
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto("/");
      await waitForSW(page);

      // Verify icon is in cache
      const cachedUrls = await getPrecachedUrls(page);
      const hasIcon = cachedUrls.some((u) => u.includes("icon-32"));
      expect(hasIcon).toBe(true);
      await context.close();
    } finally {
      // 5. Restore original
      await writeFile(iconPath, originalIcon);
      execSync("bun run build", { stdio: "inherit" });
    }
  });

  /**
   * Verify browser detects SW changes and new assets are served
   */
  test("SW updates when content changes", async ({ browser }) => {
    // 1. Get current CSS hash from cache
    const context1 = await browser.newContext();
    const page1 = await context1.newPage();
    await page1.goto("/");
    await waitForSW(page1);
    const oldUrls = await getPrecachedUrls(page1);
    const oldCss = oldUrls.find((u) => /\/styles\.[a-z0-9]+\.css/.test(u));
    await context1.close();

    // 2. Modify CSS to trigger new SW
    const cssPath = "src/styles.css";
    const originalCss = await readFile(cssPath, "utf-8");
    const testId = crypto.randomUUID();
    await writeFile(cssPath, `${originalCss}\n/* test: ${testId} */`);

    try {
      execSync("bun run build", { stdio: "inherit" });

      // 3. Fresh context - should get new SW with new CSS
      const context2 = await browser.newContext();
      const page2 = await context2.newPage();
      await page2.goto("/");
      await waitForSW(page2);

      const newUrls = await getPrecachedUrls(page2);
      const newCss = newUrls.find((u) => /\/styles\.[a-z0-9]+\.css/.test(u));
      await context2.close();

      // 4. CSS hash should be different
      expect(oldCss).toBeDefined();
      expect(newCss).toBeDefined();
      expect(newCss).not.toBe(oldCss);

      // 5. Verify only one precache exists (old cleaned up)
      const context3 = await browser.newContext();
      const page3 = await context3.newPage();
      await page3.goto("/");
      await waitForSW(page3);

      const cacheNames = await getCacheNames(page3);
      const precaches = cacheNames.filter((n) => n.includes("precache"));
      expect(precaches).toHaveLength(1);
      await context3.close();
    } finally {
      await writeFile(cssPath, originalCss);
      execSync("bun run build", { stdio: "inherit" });
    }
  });

  /**
   * Verify HTML changes are reflected in build output
   *
   * With per-file hashing, HTML gets its own content hash.
   * No need to modify CSS - changing HTML alone triggers SW update.
   */
  test("HTML changes are reflected in build output", async ({ browser }) => {
    const htmlPath = "src/index.html";

    // 1. Get current state
    const originalHtml = await readFile(htmlPath, "utf-8");

    // 2. Modify HTML
    const testId = crypto.randomUUID();
    const modifiedHtml = originalHtml.replace(
      "</head>",
      `<meta name="test-id" content="${testId}">\n</head>`,
    );
    await writeFile(htmlPath, modifiedHtml);

    try {
      execSync("bun run build", { stdio: "inherit" });

      // 3. Fresh context should get new HTML
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto("/");
      await waitForSW(page);

      // Verify new meta tag is present
      const hasNewMeta = await page.locator(`meta[name="test-id"][content="${testId}"]`).count();
      expect(hasNewMeta).toBe(1);
      await context.close();
    } finally {
      // 4. Restore original
      await writeFile(htmlPath, originalHtml);
      execSync("bun run build", { stdio: "inherit" });
    }
  });

  /**
   * Verify manifest changes are reflected in build output
   *
   * Note: With per-file hashing, manifest gets its own content hash.
   * No need to modify CSS - changing manifest alone triggers SW update.
   */
  test("manifest changes are reflected in build output", async ({ browser }) => {
    const manifestPath = "public/manifest.webmanifest";

    // 1. Get current state
    const originalManifest = await readFile(manifestPath, "utf-8");

    // 2. Modify manifest
    const testId = crypto.randomUUID();
    const manifestJson = JSON.parse(originalManifest);
    manifestJson.description = `Test manifest ${testId}`;
    await writeFile(manifestPath, JSON.stringify(manifestJson, null, 2));

    try {
      execSync("bun run build", { stdio: "inherit" });

      // 3. Fresh context - fetch manifest and verify
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto("/");
      await waitForSW(page);

      // Fetch manifest from cache/network
      const manifestResponse = await page.evaluate(async () => {
        const res = await fetch("/manifest.webmanifest");
        return res.json();
      });

      expect(manifestResponse.description).toBe(`Test manifest ${testId}`);
      await context.close();
    } finally {
      // 4. Restore original
      await writeFile(manifestPath, originalManifest);
      execSync("bun run build", { stdio: "inherit" });
    }
  });

  // ==================== PER-FILE HASHING TESTS ====================

  /**
   * Verify each precached asset has its own unique revision.
   * With per-file hashing, each file's revision is its content hash.
   */
  test("each precached asset has per-file revision", async () => {
    // Read the built SW source
    const swSource = await readFile("dist/sw.js", "utf-8");
    const manifest = extractPrecacheManifest(swSource);

    // Should have multiple entries
    expect(manifest.length).toBeGreaterThan(3);

    // All revisions should be 8-char alphanumeric hashes (hex or bun hash)
    for (const entry of manifest) {
      expect(entry.revision).toMatch(/^[a-z0-9]{8}$/);
    }

    // Different files should (generally) have different revisions
    // Note: It's theoretically possible for two files to have the same hash,
    // but practically this shouldn't happen in our test assets
    const revisions = manifest.map((e) => e.revision);
    const uniqueRevisions = new Set(revisions);
    // At least half should be unique (conservative check)
    expect(uniqueRevisions.size).toBeGreaterThan(manifest.length / 2);
  });

  /**
   * Verify changing one icon only updates that icon's revision.
   * Other assets should remain unchanged.
   */
  test("single asset change only updates that asset revision", async () => {
    const iconPath = "public/precache/icons/icon-32.png";

    // 1. Get current precache manifest
    const originalSW = await readFile("dist/sw.js", "utf-8");
    const originalManifest = extractPrecacheManifest(originalSW);

    // 2. Modify only the icon (append a null byte)
    const originalIcon = await readFile(iconPath);
    const modifiedIcon = Buffer.concat([originalIcon, Buffer.from([0x00])]);
    await writeFile(iconPath, modifiedIcon);

    try {
      execSync("bun run build", { stdio: "inherit" });

      // 3. Get new manifest
      const newSW = await readFile("dist/sw.js", "utf-8");
      const newManifest = extractPrecacheManifest(newSW);

      // 4. Find what changed
      const changedEntries = findChangedEntries(originalManifest, newManifest);

      // Only the icon should have changed
      expect(changedEntries).toHaveLength(1);
      expect(changedEntries[0]?.url).toContain("icon-32");
    } finally {
      // 5. Restore original
      await writeFile(iconPath, originalIcon);
      execSync("bun run build", { stdio: "inherit" });
    }
  });

  // ==================== VERSION.JSON TESTS ====================

  /**
   * Verify version.json is NOT in precache.
   * It should never be cached by the service worker.
   */
  test("version.json is not in precache", async ({ page }) => {
    await page.goto("/");
    await waitForSW(page);

    const cachedUrls = await getPrecachedUrls(page);
    expect(cachedUrls).not.toContain("/version.json");
  });

  /**
   * Verify version.json is not runtime cached after being fetched.
   * The NetworkOnly strategy should prevent caching.
   */
  test("version.json is not runtime cached", async ({ page }) => {
    await page.goto("/");
    await waitForSW(page);

    // Fetch version.json to potentially trigger caching
    await page.evaluate(() => fetch("/version.json"));

    // Check ALL caches for version.json
    const allCachedUrls = await page.evaluate(async () => {
      const urls: string[] = [];
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        const requests = await cache.keys();
        urls.push(...requests.map((r) => new URL(r.url).pathname));
      }
      return urls;
    });

    expect(allCachedUrls).not.toContain("/version.json");
  });

  /**
   * Verify version.json exists and has correct structure.
   */
  test("version.json is generated with correct structure", async () => {
    const versionJson = await readFile("dist/version.json", "utf-8");
    const version = JSON.parse(versionJson);

    // Should have version string (ISO timestamp)
    expect(typeof version.version).toBe("string");
    expect(version.version).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    // Should have forceRefresh boolean (default false)
    expect(version.forceRefresh).toBe(false);
  });

  /**
   * Verify FORCE_CLEAR_CACHES message clears caches and triggers reload.
   * The main.ts code auto-reloads when it receives CACHES_CLEARED from SW.
   */
  test("FORCE_CLEAR_CACHES message clears all caches", async ({ page }) => {
    await page.goto("/");
    await waitForSW(page);

    // Verify caches exist before clearing
    const cachesBefore = await getCacheNames(page);
    expect(cachesBefore.length).toBeGreaterThan(0);

    // Send FORCE_CLEAR_CACHES message to SW
    // This will trigger: SW clears caches -> sends CACHES_CLEARED -> main.ts reloads page
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      reg.active?.postMessage({ type: "FORCE_CLEAR_CACHES" });
    });

    // Wait for the automatic reload triggered by CACHES_CLEARED message
    await page.waitForURL("/");

    // After reload, SW should have reinstalled with fresh caches
    await waitForSW(page);

    // Verify we have exactly one precache (fresh install)
    const cachesAfter = await getCacheNames(page);
    const precachesAfter = cachesAfter.filter((n) => n.includes("precache"));
    expect(precachesAfter).toHaveLength(1);
  });
});
