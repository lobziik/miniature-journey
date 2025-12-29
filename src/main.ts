/**
 * PWA Template - Main Entry Point
 *
 * Handles:
 * - Service Worker registration (via ./sw module)
 * - Device protections (via ./locks module)
 * - Splash screen dismissal
 * - Cache status display
 */

import { initProtections, requestWakeLock } from "./locks";
import { initServiceWorker } from "./sw";

// ==================== TYPES ====================

interface AppState {
  splashDismissed: boolean;
}

// ==================== STATE ====================

const state: AppState = {
  splashDismissed: false,
};

// ==================== HAPTIC FEEDBACK ====================

/**
 * Trigger haptic feedback if available.
 * @param pattern - Vibration pattern in milliseconds
 */
export function haptic(pattern: number | number[] = 10): void {
  if ("vibrate" in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Vibration API not supported or blocked
    }
  }
}

/** Common haptic patterns */
export const HAPTIC = {
  tap: 10,
  success: [10, 50, 10],
  error: [50, 30, 50, 30, 50],
} as const;

// ==================== CACHE STATUS ====================

/**
 * Check and display cache status for the demo image.
 * Demonstrates that Service Worker caching is working.
 */
async function updateCacheStatus(): Promise<void> {
  const statusEl = document.getElementById("status");
  if (!statusEl) {
    return;
  }

  try {
    const cacheNames = await caches.keys();
    const precacheName = cacheNames.find((n) => n.includes("precache"));

    if (precacheName) {
      const cache = await caches.open(precacheName);
      const keys = await cache.keys();
      const imageInCache = keys.some((req) => req.url.includes("hello.png"));

      if (imageInCache) {
        statusEl.textContent = "Image loaded from cache (offline ready)";
        statusEl.style.color = "#4ade80";
      } else {
        statusEl.textContent = "Image not yet cached";
        statusEl.style.color = "#fbbf24";
      }
    } else {
      statusEl.textContent = "Cache not initialized yet";
      statusEl.style.color = "#fbbf24";
    }
  } catch (e) {
    console.error("Cache status check failed:", e);
    statusEl.textContent = "Could not check cache status";
    statusEl.style.color = "#f87171";
  }
}

// ==================== SPLASH SCREEN ====================

/**
 * Setup splash screen tap-to-dismiss behavior.
 * Requests wake lock on user interaction.
 */
function setupSplash(): void {
  const splash = document.getElementById("splash");
  const mainContent = document.getElementById("main-content");

  if (!splash) {
    return;
  }

  const dismiss = async (): Promise<void> => {
    if (state.splashDismissed) {
      return;
    }
    state.splashDismissed = true;

    // Request wake lock (requires user gesture)
    await requestWakeLock();

    // Haptic feedback
    haptic(HAPTIC.tap);

    // Hide splash
    splash.classList.add("hidden");

    // Show main content
    mainContent?.classList.remove("hidden");

    // Check cache status after showing content
    await updateCacheStatus();

    // Remove listeners
    splash.removeEventListener("click", dismiss);
    splash.removeEventListener("touchstart", dismiss);
  };

  splash.addEventListener("click", dismiss);
  splash.addEventListener("touchstart", dismiss, { passive: true });
}

// ==================== INIT ====================

/**
 * Initialize the PWA.
 */
function init(): void {
  console.log("PWA Template initializing...");

  // Register service worker (fire-and-forget, errors logged internally)
  void initServiceWorker();

  // Setup protections (back gesture, image protection, wake lock reacquisition)
  initProtections();

  // Setup UI
  setupSplash();

  console.log("Initialization complete");
}

// Run on DOM ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
