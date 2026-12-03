import { z } from "zod";

// Server-side env, checked once at first use so a missing var fails loudly at
// startup instead of as a confusing error deep inside a request.
// Vars join this schema in the step that first needs them (see docs/v1-plan.md),
// so the app keeps booting while later steps' secrets don't exist yet.
const serverEnvSchema = z.object({
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32, "use `openssl rand -base64 32`"),
  BETTER_AUTH_URL: z.url(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  if (!cached) {
    const result = serverEnvSchema.safeParse(process.env);
    if (!result.success) {
      // Only names, never values: this message can end up in logs.
      const missing = result.error.issues.map((i) => i.path.join(".")).join(", ");
      throw new Error(`Invalid or missing env vars: ${missing}. See .env.example.`);
    }
    cached = result.data;
  }
  return cached;
}
