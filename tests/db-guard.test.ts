import { describe, expect, it } from "vitest";
import { assertSafeTestDatabase } from "./db-guard";

const dev = "postgresql://u:p@ep-dev-123-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require";
const test = "postgresql://u:p@ep-test-456-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require";

describe("assertSafeTestDatabase", () => {
  it("returns the test URL when it is a different database", () => {
    expect(assertSafeTestDatabase({ DATABASE_URL: dev, DATABASE_URL_TEST: test })).toBe(test);
  });

  it("refuses when DATABASE_URL_TEST is missing", () => {
    expect(() => assertSafeTestDatabase({ DATABASE_URL: dev })).toThrow(/not set/);
  });

  it("refuses when both point at the same database", () => {
    expect(() => assertSafeTestDatabase({ DATABASE_URL: dev, DATABASE_URL_TEST: dev })).toThrow(/same database/);
  });

  it("refuses the same database reached via pooled vs direct host and other params", () => {
    const direct = "postgresql://other:pw@ep-dev-123.us-east-1.aws.neon.tech/neondb";
    expect(() => assertSafeTestDatabase({ DATABASE_URL: dev, DATABASE_URL_TEST: direct })).toThrow(/same database/);
  });
});
