// Tests truncate tables, so pointing them at the dev or production database
// would wipe real data. Comparing host + database name (not the raw string)
// catches the same database reached with different query params or a
// pooled vs. direct connection string.
function databaseIdentity(url: string): string {
  const u = new URL(url);
  const host = u.hostname.replace("-pooler.", ".");
  return `${host}${u.pathname}`;
}

export function assertSafeTestDatabase(env: Record<string, string | undefined>): string {
  const testUrl = env.DATABASE_URL_TEST;
  if (!testUrl) {
    throw new Error("DATABASE_URL_TEST is not set. Tests refuse to run without a dedicated test database.");
  }
  if (env.DATABASE_URL && databaseIdentity(testUrl) === databaseIdentity(env.DATABASE_URL)) {
    throw new Error("DATABASE_URL_TEST points at the same database as DATABASE_URL. Tests refuse to run.");
  }
  return testUrl;
}
