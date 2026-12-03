import { describe, expect, it, vi } from "vitest";

// lib/access imports the auth instance (and so the DB client); assertOwner is
// pure, so stub those modules out instead of needing a database here.
vi.mock("@/lib/auth", () => ({ auth: {} }));
vi.mock("next/headers", () => ({ headers: vi.fn() }));

const { assertOwner, NotFoundError } = await import("@/lib/access");
const { isValidTimeZone } = await import("@/lib/validation/timezone");

describe("assertOwner", () => {
  it("passes when the row belongs to the user", () => {
    expect(() => assertOwner({ userId: "a" }, "a")).not.toThrow();
  });

  it("reports another user's row as not found", () => {
    expect(() => assertOwner({ userId: "b" }, "a")).toThrow(NotFoundError);
  });

  it("reports a missing row as not found", () => {
    expect(() => assertOwner(null, "a")).toThrow(NotFoundError);
    expect(() => assertOwner(undefined, "a")).toThrow(NotFoundError);
  });
});

describe("isValidTimeZone", () => {
  it("accepts IANA zones", () => {
    expect(isValidTimeZone("America/Toronto")).toBe(true);
    expect(isValidTimeZone("Asia/Jakarta")).toBe(true);
  });

  it("rejects junk", () => {
    expect(isValidTimeZone("Mars/Olympus_Mons")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
  });
});
