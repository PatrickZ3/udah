import { loadEnv } from "vite";
import { assertSafeTestDatabase } from "./db-guard";

// Runs once in the main process before any test file; throwing here aborts the
// whole run. It loads .env.local itself because `test.env` only reaches workers.
export default function setup() {
  assertSafeTestDatabase({ ...loadEnv("test", process.cwd(), ""), ...process.env });
}
