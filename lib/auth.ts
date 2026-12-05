import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { serverEnv } from "@/lib/env";
import { isValidTimeZone } from "@/lib/validation/timezone";

// Better Auth runs inside our app as a library: it owns the user/session/
// account/verification tables (via the Drizzle adapter) and serves its HTTP
// endpoints from app/api/auth/[...all]. Our own code calls `auth.api.*`
// directly on the server instead of going through HTTP.

function assertTimeZone(tz: unknown) {
  // The API endpoints are public, so a direct POST could skip our form's
  // validation; checking here covers every path that writes a user.
  if (tz !== undefined && (typeof tz !== "string" || !isValidTimeZone(tz))) {
    throw new APIError("BAD_REQUEST", { message: "Unknown timezone" });
  }
}

const env = serverEnv();

export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  // Only this deployment's own URL (Vercel gives every deployment one); see lib/env.ts.
  trustedOrigins: env.TRUSTED_ORIGINS,
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false, // no email sending in this project
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  user: {
    additionalFields: {
      timezone: { type: "string", required: true, input: true },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (u) => assertTimeZone(u.timezone),
        // Every user has exactly one settings row; its column defaults are the app defaults.
        after: async (u) => {
          await db.insert(schema.userSettings).values({ userId: u.id }).onConflictDoNothing();
        },
      },
      update: { before: async (u) => assertTimeZone(u.timezone) },
    },
  },
  // Must stay last: lets Server Actions set the session cookie via next/headers.
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
