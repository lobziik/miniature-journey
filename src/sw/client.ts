/**
 * Client-side Service Worker management.
 * Handles SW registration, version polling, and cache invalidation.
 */

import { Workbox } from "workbox-window";
import type { SWClientMessage, VersionInfo } from "./types";

// ==================== STATE ====================

/** Workbox instance for SW communication */
let wb: Workbox | null = null;

/** Current app version (set on first successful fetch) */
let currentVersion: string | null = null;

/** Polling interval in milliseconds (5 minutes) */
const VERSION_POLL_INTERVAL = 5 * 60 * 1000;

// ==================== PUBLIC API ====================

/**
 * Initialize and register the service worker.
 * Sets up update handling, message listeners, and version polling.
 * Safe to call multiple times - will only register once.
 */
export async function initServiceWorker(): Promise<void> {
  if (!("serviceWorker" in navigator)) {
    console.warn("Service Worker not supported");
    return;
  }

  // updateViaCache: "none" bypasses HTTP cache when checking for SW updates
  wb = new Workbox("/sw.js", { updateViaCache: "none" });

  // New version available - could show update UI here
  wb.addEventListener("waiting", () => {
    console.log("New version available");
    // Auto-update: tell SW to skip waiting
    wb?.messageSkipWaiting();
  });

  // New SW controlling page - reload for fresh assets
  wb.addEventListener("controlling", () => {
    console.log("New version active, reloading...");
    window.location.reload();
  });

  // Listen for CACHES_CLEARED message from SW (force refresh scenario)
  // Unregister SW before reload so it reinstalls fresh on next load
  navigator.serviceWorker.addEventListener("message", (event) => {
    const message = event.data as SWClientMessage | null;
    if (message?.type === "CACHES_CLEARED") {
      console.log("Caches cleared by SW, unregistering and reloading...");
      void (async () => {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((reg) => reg.unregister()));
        window.location.reload();
      })();
    }
  });

  // Register the SW
  try {
    await wb.register();
    console.log("Service Worker registered");

    // Start version polling after SW is registered
    startVersionPolling();
  } catch (e) {
    console.error("Service Worker registration failed:", e);
  }
}

/**
 * Clear all caches and reload the page.
 * Used for force refresh scenarios (emergency cache invalidation).
 */
export async function clearAllCachesAndReload(): Promise<void> {
  // Unregister all service workers first
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(registrations.map((reg) => reg.unregister()));

  // Clear all caches
  const cacheNames = await caches.keys();
  await Promise.all(cacheNames.map((name) => caches.delete(name)));

  console.log("All caches cleared, reloading...");

  // Hard reload
  window.location.reload();
}

// ==================== VERSION POLLING ====================

/**
 * Check for version updates and handle force refresh.
 * Fetches /version.json and checks if forceRefresh is true.
 * Fails silently when offline - this is expected behavior.
 */
async function checkForUpdates(): Promise<void> {
  try {
    // cache: "no-store" bypasses HTTP cache
    const response = await fetch("/version.json", { cache: "no-store" });
    if (!response.ok) {
      return; // Server error - skip silently
    }

    const info: VersionInfo = await response.json();

    // First load - store current version
    if (currentVersion === null) {
      currentVersion = info.version;
      console.log(`App version: ${currentVersion}`);
      return;
    }

    // Force refresh requested by server
    if (info.forceRefresh) {
      console.log("Force refresh requested by server");
      await clearAllCachesAndReload();
      return;
    }

    // Version changed - trigger SW update check
    if (info.version !== currentVersion) {
      console.log(`Version changed: ${currentVersion} -> ${info.version}`);
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration) {
        await registration.update();
      }
      currentVersion = info.version;
    }
  } catch {
    // Offline or network error - skip check silently
    // This is expected behavior, not an error
  }
}

/**
 * Start periodic version checking.
 * Checks immediately, then every 5 minutes when page is visible.
 */
function startVersionPolling(): void {
  // Initial check
  void checkForUpdates();

  // Periodic checks
  setInterval(() => {
    if (document.visibilityState === "visible") {
      void checkForUpdates();
    }
  }, VERSION_POLL_INTERVAL);

  // Check when page becomes visible (e.g., user returns to tab)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void checkForUpdates();
    }
  });
}
