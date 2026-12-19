import react from "@vitejs/plugin-react";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// Local certificates, see README.md. Without them the dev server uses plain HTTP
const cert = file("./.ssl/cert.pem");
const key = file("./.ssl/key.pem");
const https =
  existsSync(cert) && existsSync(key)
    ? { cert: readFileSync(cert), key: readFileSync(key) }
    : undefined;

// Set when the site lives under a path, e.g. natee.biz/futurebeats
const basePath = (process.env.BASE_PATH || "").replace(/\/$/, "");

export default defineConfig({
  base: `${basePath}/`,
  plugins: [react()],
  resolve: { alias: { "@": file("./src") } },
  server: { port: 3000, strictPort: true, https },
});
