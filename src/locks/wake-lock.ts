/**
 * Wake lock management for mobile PWA.
 * Prevents screen from turning off during use.
 */

// ==================== STATE ====================

/** Current wake lock sentinel, or null if not held */
let wakeLock: WakeLockSentinel | null = null;

// ==================== PUBLIC API ====================

/**
 * Request wake lock to prevent screen from turning off.
 * Requires user gesture to work on most browsers.
 * Fails silently if not supported.
 */
export async function requestWakeLock(): Promise<void> {
  if (!("wakeLock" in navigator)) {
    console.warn("Wake Lock API not supported");
    return;
  }

  try {
    wakeLock = await navigator.wakeLock.request("screen");
    console.log("Wake lock acquired");

    wakeLock.addEventListener("release", () => {
      console.log("Wake lock released");
      wakeLock = null;
    });
  } catch (e) {
    console.warn("Wake lock request failed:", e);
  }
}

/**
 * Setup automatic wake lock reacquisition when returning to tab.
 * Wake locks are released when page becomes hidden.
 * Should be called once during app initialization.
 */
export function setupWakeLockReacquisition(): void {
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState === "visible" && !wakeLock) {
      await requestWakeLock();
    }
  });
}
