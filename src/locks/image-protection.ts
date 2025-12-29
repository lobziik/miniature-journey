/**
 * Image protection for mobile PWA.
 * Prevents long-press context menu and drag on images/canvas.
 */

/**
 * Prevent long-press context menu and drag on images.
 * Protects img, picture, figure, and canvas elements.
 * Should be called once during app initialization.
 */
export function protectImages(): void {
  // Prevent context menu on images
  document.addEventListener(
    "contextmenu",
    (e) => {
      const target = e.target as HTMLElement;
      if (target.closest("img, picture, figure, canvas")) {
        e.preventDefault();
      }
    },
    { passive: false },
  );

  // Prevent drag on images
  document.addEventListener("dragstart", (e) => {
    const target = e.target as HTMLElement;
    if (target.closest("img, canvas")) {
      e.preventDefault();
    }
  });

  // Mark all images as non-draggable
  document.querySelectorAll("img").forEach((img) => {
    img.setAttribute("draggable", "false");
  });
}
