/**
 * Precaching Tests
 *
 * Tests that app shell assets are properly cached.
 */

import { expect, test } from "@playwright/test";
import { getCacheNames, getPrecachedUrls, waitForSW } from "./fixtures";

test.describe("Precaching", () => {
  test("app shell is cached", async ({ page }) => {
    await page.goto("/");
    await waitForSW(page);

    const cachedUrls = await getPrecachedUrls(page);

    // Should contain index.html
    expect(cachedUrls).toContain("/index.html");

    // Should contain hashed JS file (Bun uses alphanumeric hashes)
    const hasMainJs = cachedUrls.some((u) => /\/main\.[a-z0-9]+\.js/.test(u));
    expect(hasMainJs).toBe(true);

    // Should contain hashed CSS file
    const hasStylesCss = cachedUrls.some((u) => /\/styles\.[a-z0-9]+\.css/.test(u));
    expect(hasStylesCss).toBe(true);

    // Should contain manifest
    expect(cachedUrls).toContain("/manifest.webmanifest");
  });

  test("precache exists", async ({ page }) => {
    await page.goto("/");
    await waitForSW(page);

    const cacheNames = await getCacheNames(page);
    const precaches = cacheNames.filter((n) => n.includes("precache"));

    // Should have exactly one precache (cleanupOutdatedCaches removes old ones)
    expect(precaches).toHaveLength(1);
  });

  test("root URL is cached", async ({ page }) => {
    await page.goto("/");
    await waitForSW(page);

    const cachedUrls = await getPrecachedUrls(page);

    // Root should be cached
    expect(cachedUrls).toContain("/");
  });

  test("icons are cached", async ({ page }) => {
    await page.goto("/");
    await waitForSW(page);

    const cachedUrls = await getPrecachedUrls(page);

    // Should have icon files in precache directory
    const hasIcons = cachedUrls.some((u) => u.startsWith("/precache/icons/"));
    expect(hasIcons).toBe(true);
  });

  test("demo image is cached", async ({ page }) => {
    await page.goto("/");
    await waitForSW(page);

    const cachedUrls = await getPrecachedUrls(page);

    // Should have hello.png in precache
    const hasHelloImage = cachedUrls.some((u) => u.includes("hello.png"));
    expect(hasHelloImage).toBe(true);
  });
});
