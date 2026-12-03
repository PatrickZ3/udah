import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";

// Load .env.local the same way Next does.
loadEnvConfig(process.cwd());

// Default target is the dev branch. `npm run db:migrate:test` sets DB_TARGET=test.
// Production (Neon main) is only migrated at deploy, never from this config.
const target = process.env.DB_TARGET === "test" ? "DATABASE_URL_TEST" : "DATABASE_URL";
const url = process.env[target];
if (!url) throw new Error(`${target} is not set (see .env.example)`);

// Print which Neon endpoint we're about to touch (the endpoint id, not credentials).
console.log(`drizzle-kit → ${target} @ ${new URL(url).hostname.split(".")[0]}`);

export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url },
  strict: true,
  verbose: true,
});
