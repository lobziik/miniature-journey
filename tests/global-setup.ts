/**
 * Global setup for Playwright tests
 * Builds the project before running any tests
 */

import { execSync } from "node:child_process";

/**
 * Build project before tests run
 */
export default async function globalSetup(): Promise<void> {
  console.log("Building project before tests...");
  execSync("bun run build", { stdio: "inherit" });
  console.log("Build complete.");
}
