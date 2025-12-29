/**
 * Offline Mode Tests
 *
 * Tests that the app works correctly when offline.
 */

import { expect, test } from "@playwright/test";
import { waitForSW } from "./fixtures";

test.describe("Offline Mode", () => {
  test("page loads offline", async ({ page, context }) => {
    // Load page online first
    await page.goto("/");
    await waitForSW(page);

    // Go offline
    await context.setOffline(true);

    // Reload - should work from cache
    await page.reload();

    // Page should have loaded (check for app container)
    await expect(page.locator("#app")).toBeVisible();
  });

  test("CSS loads offline", async ({ page, context }) => {
    await page.goto("/");
    await waitForSW(page);

    await context.setOffline(true);
    await page.reload();

    // Check that body has styles applied (background color from styles.css)
    const bgColor = await page.evaluate(() => {
      return getComputedStyle(document.body).backgroundColor;
    });

    // Should have the dark background from styles.css (#1a1a2e)
    expect(bgColor).not.toBe("rgba(0, 0, 0, 0)");
    expect(bgColor).not.toBe("transparent");
  });

  test("JS executes offline without errors", async ({ page, context }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/");
    await waitForSW(page);

    await context.setOffline(true);
    await page.reload();

    // Wait for JS to initialize
    await page.waitForTimeout(500);

    // No JS errors should have occurred
    expect(errors).toHaveLength(0);

    // Dismiss splash screen to reveal main content
    await page.locator("#splash").click();

    // Cached image should be visible (loaded from precache while offline)
    await expect(page.locator("#cached-image")).toBeVisible();
  });

  test("splash screen is visible offline", async ({ page, context }) => {
    await page.goto("/");
    await waitForSW(page);

    await context.setOffline(true);
    await page.reload();

    // Splash screen should be visible
    await expect(page.locator("#splash")).toBeVisible();
  });

  test("navigation fallback returns app shell", async ({ page, context }) => {
    await page.goto("/");
    await waitForSW(page);

    await context.setOffline(true);

    // Use client-side navigation (goes through SW, unlike page.goto which fails at browser level)
    await page.evaluate(() => {
      window.location.href = "/nonexistent-page";
    });

    // Wait for navigation to complete (may fail or succeed via SW fallback)
    await page.waitForLoadState("domcontentloaded").catch(() => {
      // Navigation might fail at network level, but SW should provide fallback
    });

    // Should still show the app (fallback to index.html from SW)
    await expect(page.locator("#app")).toBeVisible();
  });
});
