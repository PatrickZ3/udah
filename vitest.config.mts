import path from "node:path";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname) },
  },
  test: {
    // Vite only exposes VITE_* vars by default; "" loads everything from .env.local
    // so the DB guard can see DATABASE_URL / DATABASE_URL_TEST.
    env: loadEnv(mode, process.cwd(), ""),
    environment: "node", // component tests opt in with `// @vitest-environment jsdom`
    globalSetup: ["./tests/global-setup.ts"],
    setupFiles: ["./tests/setup.ts"],
    // DB tests truncate shared tables, so test files must not run concurrently.
    fileParallelism: false,
    include: ["**/*.test.{ts,tsx}"],
    exclude: ["node_modules", ".next", "e2e"],
  },
}));
