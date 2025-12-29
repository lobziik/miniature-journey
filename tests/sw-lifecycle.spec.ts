/**
 * Service Worker Lifecycle Tests
 *
 * Tests SW registration, activation, and persistence across reloads.
 */

import { expect, test } from "@playwright/test";
import { waitForSW } from "./fixtures";

test.describe("Service Worker Lifecycle", () => {
  test("SW registers successfully", async ({ page }) => {
    await page.goto("/");
    await waitForSW(page);

    const swState = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      return reg.active?.state;
    });

    expect(swState).toBe("activated");
  });

  test("SW controls page after activation", async ({ page }) => {
    await page.goto("/");
    await waitForSW(page);

    const hasController = await page.evaluate(() => {
      return navigator.serviceWorker.controller !== null;
    });

    expect(hasController).toBe(true);
  });

  test("SW persists across reloads", async ({ page }) => {
    await page.goto("/");
    await waitForSW(page);

    // Reload the page
    await page.reload();

    // Controller should exist immediately after reload
    const hasController = await page.evaluate(() => {
      return navigator.serviceWorker.controller !== null;
    });

    expect(hasController).toBe(true);
  });

  test("SW is in activated state after reload", async ({ page }) => {
    await page.goto("/");
    await waitForSW(page);

    await page.reload();

    const swState = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      return reg.active?.state;
    });

    expect(swState).toBe("activated");
  });
});
