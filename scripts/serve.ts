/**
 * Simple static file server using Bun.serve()
 */

const DIST_DIR = "./dist";
const PORT = 3000;

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
};

function getMimeType(path: string): string {
  const ext = path.slice(path.lastIndexOf("."));
  return MIME_TYPES[ext] ?? "application/octet-stream";
}

const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    let path = url.pathname;

    // Serve index.html for root
    if (path === "/") {
      path = "/index.html";
    }

    const filePath = `${DIST_DIR}${path}`;

    try {
      const file = Bun.file(filePath);
      const exists = await file.exists();

      if (!exists) {
        // Try index.html for SPA routing
        const indexFile = Bun.file(`${DIST_DIR}/index.html`);
        if (await indexFile.exists()) {
          return new Response(indexFile, {
            headers: { "Content-Type": "text/html" },
          });
        }
        return new Response("Not Found", { status: 404 });
      }

      return new Response(file, {
        headers: {
          "Content-Type": getMimeType(path),
          // No caching in dev
          "Cache-Control": "no-cache, no-store, must-revalidate",
        },
      });
    } catch (e) {
      console.error(`Error serving ${path}:`, e);
      return new Response("Internal Server Error", { status: 500 });
    }
  },
});

console.log(`🚀 Server running at http://localhost:${server.port}`);
console.log("   Press Ctrl+C to stop");
