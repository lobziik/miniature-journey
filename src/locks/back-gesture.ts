/**
 * Back gesture prevention for mobile PWA.
 * Prevents swipe-back navigation gestures on screen edges.
 */

/** Pixels from screen edge that trigger back gesture */
const EDGE_THRESHOLD = 30;

/**
 * Prevent swipe-back gestures on edge of screen.
 * Allows interactive elements (buttons, links, inputs) to work normally.
 * Should be called once during app initialization.
 */
export function preventBackGesture(): void {
  document.addEventListener(
    "touchstart",
    (e) => {
      const touch = e.touches[0];
      if (!touch) {
        return;
      }

      const x = touch.clientX;
      const screenWidth = window.innerWidth;

      // If touch started in edge zone
      if (x < EDGE_THRESHOLD || x > screenWidth - EDGE_THRESHOLD) {
        // Don't block interactive elements
        const target = e.target as HTMLElement;
        if (target.closest("button, a, input, [data-interactive]")) {
          return;
        }
        e.preventDefault();
      }
    },
    { passive: false },
  );
}
