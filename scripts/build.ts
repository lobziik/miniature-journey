/**
 * Build script for PWA using Bun's native bundler
 * - Bundles TypeScript with content hashing
 * - Generates service worker with Workbox precache manifest
 * - Copies static assets
 */

import { copyFile, mkdir, readdir, rm } from "node:fs/promises";
import { basename, join } from "node:path";

const SRC_DIR = "src";
const PUBLIC_DIR = "public";
const DIST_DIR = "dist";

/**
 * Generate short MD5 hash from content.
 * @param content - String or binary content to hash
 * @returns 8-character hex hash
 */
function contentHash(content: string | Uint8Array): string {
  const hasher = new Bun.CryptoHasher("md5");
  hasher.update(content);
  return hasher.digest("hex").slice(0, 8);
}

/**
 * Calculate content hash for a file.
 * @param filePath - Path to the file
 * @returns 8-character hex hash of file content
 */
async function getFileContentHash(filePath: string): Promise<string> {
  const file = Bun.file(filePath);
  const content = await file.arrayBuffer();
  return contentHash(new Uint8Array(content));
}

/**
 * Recursively collect all file paths in a directory.
 * @param dir - Directory to scan
 * @param baseDir - Base directory for computing relative paths
 * @returns Array of paths relative to baseDir (e.g., "/precache/icons/icon.png")
 */
async function collectFilesRecursive(dir: string, baseDir: string): Promise<string[]> {
  const files: string[] = [];
  let entries: import("node:fs").Dirent[];

  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return files; // Directory doesn't exist
  }

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFilesRecursive(fullPath, baseDir)));
    } else {
      const relativePath = fullPath.slice(baseDir.length).replace(/\\/g, "/");
      files.push(relativePath);
    }
  }

  return files;
}

async function clean(): Promise<void> {
  await rm(DIST_DIR, { recursive: true, force: true });
  await mkdir(DIST_DIR, { recursive: true });
}

async function copyPublicFiles(): Promise<void> {
  const copyRecursive = async (src: string, dest: string): Promise<void> => {
    let entries: import("node:fs").Dirent[];
    try {
      entries = await readdir(src, { withFileTypes: true });
    } catch {
      // Directory doesn't exist - skip silently
      return;
    }

    await mkdir(dest, { recursive: true });

    for (const entry of entries) {
      const srcPath = join(src, entry.name);
      const destPath = join(dest, entry.name);

      if (entry.isDirectory()) {
        await copyRecursive(srcPath, destPath);
      } else {
        await copyFile(srcPath, destPath);
      }
    }
  };

  await copyRecursive(PUBLIC_DIR, DIST_DIR);
}

interface BuildResult {
  /** Map of original filename to hashed filename (e.g., "main.js" -> "main.abc123.js") */
  files: Map<string, string>;
}

async function bundleTypeScript(): Promise<BuildResult> {
  const files = new Map<string, string>();

  // Bundle main app with Bun.build()
  const result = await Bun.build({
    entrypoints: [`${SRC_DIR}/main.ts`],
    outdir: DIST_DIR,
    minify: true,
    sourcemap: "none",
    target: "browser",
    format: "esm",
    naming: "[name].[hash].[ext]",
  });

  if (!result.success) {
    console.error("Build failed:");
    for (const log of result.logs) {
      console.error(log);
    }
    process.exit(1);
  }

  // Collect hashed filenames
  for (const output of result.outputs) {
    const hashedName = basename(output.path);
    // Extract original name (main.abc123.js -> main.js)
    // Bun uses alphanumeric hashes, not just hex
    const match = hashedName.match(/^(.+)\.([a-z0-9]+)\.(\w+)$/);
    if (match) {
      const originalName = `${match[1]}.${match[3]}`;
      files.set(originalName, hashedName);
    }
  }

  // Copy CSS with hash
  try {
    const cssFile = Bun.file(`${SRC_DIR}/styles.css`);
    const cssContent = await cssFile.text();
    const hash = contentHash(cssContent);
    const hashedName = `styles.${hash}.css`;
    await Bun.write(join(DIST_DIR, hashedName), cssContent);
    files.set("styles.css", hashedName);
  } catch {
    // No CSS
  }

  return { files };
}

async function generateHTML(files: Map<string, string>): Promise<void> {
  const htmlFile = Bun.file(`${SRC_DIR}/index.html`);
  let html = await htmlFile.text();

  // Replace placeholders with hashed filenames
  for (const [original, hashed] of files) {
    html = html.replaceAll(`{{${original}}}`, hashed);
  }

  await Bun.write(join(DIST_DIR, "index.html"), html);
}

async function generateServiceWorker(files: Map<string, string>): Promise<void> {
  // Build precache manifest in Workbox format
  // Each file gets its own content hash as revision (per-file hashing)
  const precacheEntries: Array<{ url: string; revision: string }> = [];

  // Root URL uses index.html content hash
  const indexHtmlHash = await getFileContentHash(join(DIST_DIR, "index.html"));
  precacheEntries.push({ url: "/", revision: indexHtmlHash });
  precacheEntries.push({ url: "/index.html", revision: indexHtmlHash });

  // Hashed JS/CSS files - extract hash from filename
  for (const hashedName of files.values()) {
    // Bun uses alphanumeric hashes (8 chars)
    const match = hashedName.match(/\.([a-z0-9]{8})\./);
    if (!match?.[1]) {
      throw new Error(`Could not extract hash from filename: ${hashedName}`);
    }
    precacheEntries.push({ url: `/${hashedName}`, revision: match[1] });
  }

  // Manifest gets its own content hash
  const manifestHash = await getFileContentHash(join(DIST_DIR, "manifest.webmanifest"));
  precacheEntries.push({ url: "/manifest.webmanifest", revision: manifestHash });

  // Precache all assets from precache/ directory (icons, sounds, sprites, etc.)
  // Each asset gets its own content hash
  const precacheAssets = await collectFilesRecursive(join(DIST_DIR, "precache"), DIST_DIR);

  for (const assetPath of precacheAssets) {
    const assetHash = await getFileContentHash(join(DIST_DIR, assetPath));
    precacheEntries.push({ url: assetPath, revision: assetHash });
  }

  // Read SW template
  const swFile = Bun.file(`${SRC_DIR}/sw/sw.ts`);
  let swContent = await swFile.text();

  // Inject precache manifest
  const manifestCode = `
// AUTO-GENERATED - DO NOT EDIT
const PRECACHE_ENTRIES: Array<{ url: string; revision: string }> = ${JSON.stringify(precacheEntries, null, 2)};
// END AUTO-GENERATED
`;

  swContent = swContent.replace("// {{PRECACHE_MANIFEST}}", manifestCode);

  // Write modified SW to temp file, then bundle
  const tempSwPath = join(DIST_DIR, "_sw.temp.ts");
  await Bun.write(tempSwPath, swContent);

  const swResult = await Bun.build({
    entrypoints: [tempSwPath],
    minify: true,
    target: "browser",
    format: "iife",
  });

  // Clean up temp file
  await rm(tempSwPath, { force: true });

  if (!swResult.success || !swResult.outputs[0]) {
    console.error("SW build failed:");
    for (const log of swResult.logs) {
      console.error(log);
    }
    process.exit(1);
  }

  await Bun.write(join(DIST_DIR, "sw.js"), swResult.outputs[0]);
}

/**
 * Generate version.json for remote cache invalidation.
 * Written directly to dist/ (not public/) to avoid precaching.
 * Contains:
 * - version: ISO timestamp of build
 * - forceRefresh: false (set to true manually to force cache clear)
 */
async function generateVersionFile(): Promise<void> {
  const versionData = {
    version: new Date().toISOString(),
    forceRefresh: false,
  };
  await Bun.write(join(DIST_DIR, "version.json"), JSON.stringify(versionData, null, 2));
}

async function main(): Promise<void> {
  console.log("🧹 Cleaning...");
  await clean();

  console.log("📁 Copying public files...");
  await copyPublicFiles();

  console.log("📦 Bundling TypeScript...");
  const { files } = await bundleTypeScript();

  console.log("📄 Generating HTML...");
  await generateHTML(files);

  console.log("⚙️  Generating Service Worker...");
  await generateServiceWorker(files);

  console.log("📋 Generating version.json...");
  await generateVersionFile();

  console.log("\n✅ Build complete!");
  console.log("   Files:");
  for (const [original, hashed] of files) {
    console.log(`   - ${original} → ${hashed}`);
  }
}

main().catch(console.error);
