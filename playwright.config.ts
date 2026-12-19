import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

// vite preview serves HTTPS when the dev server's certificates are there
const scheme =
  existsSync(".ssl/cert.pem") && existsSync(".ssl/key.pem") ? "https" : "http";

/** Builds the site and serves it, under `basePath` if given */
const site = (port: number, outDir: string, basePath = "") => ({
  // Vite otherwise refuses a second build or preview of the same project
  command: `pnpm build --outDir ${outDir} --bypass-lock && pnpm preview --outDir ${outDir} --port ${port} --strictPort --bypass-lock`,
  url: `${scheme}://localhost:${port}${basePath}/`,
  env: { BASE_PATH: basePath },
  ignoreHTTPSErrors: true,
});

export default defineConfig({
  testDir: "e2e",
  // Not *.test.ts or *.spec.ts, which Vitest would pick up
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `${scheme}://localhost:4173/`,
    ignoreHTTPSErrors: true,
    locale: "en-US",
    timezoneId: "UTC",
    trace: "retain-on-failure",
  },
  webServer: [
    site(4173, "dist-e2e/root"),
    site(4174, "dist-e2e/subpath", "/futurebeats"),
  ],
});
