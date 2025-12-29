/**
 * Device protections module for mobile PWA.
 *
 * Provides:
 * - Back gesture prevention (edge swipes)
 * - Image protection (context menu, drag)
 * - Wake lock (prevent screen off)
 *
 * Note: Orientation lock is NOT included in this template.
 * If you need orientation lock, copy orientation.ts from the
 * Spring Synth project and add the export here.
 */

export { preventBackGesture } from "./back-gesture";
export { protectImages } from "./image-protection";
export { requestWakeLock, setupWakeLockReacquisition } from "./wake-lock";

import { preventBackGesture } from "./back-gesture";
import { protectImages } from "./image-protection";
import { setupWakeLockReacquisition } from "./wake-lock";

/**
 * Initialize all protections that don't require user gesture.
 * Call this once during app initialization.
 *
 * Note: requestWakeLock() requires user gesture,
 * so it should be called from a user interaction handler (e.g., splash dismiss).
 */
export function initProtections(): void {
  preventBackGesture();
  protectImages();
  setupWakeLockReacquisition();
}
