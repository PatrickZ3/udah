import { describe, expect, it } from "vitest";
import { safePath, withParams } from "@/lib/url";

describe("safePath", () => {
  it.each([
    ["/", "/"],
    ["/?dose=abc_123", "/?dose=abc_123"],
    ["/medications/x?dose=1", "/medications/x?dose=1"],
  ])("keeps %j", (input, out) => expect(safePath(input)).toBe(out));

  it.each(["https://evil.test", "//evil.test", "/\\evil.test", "evil", "", null, 42, "javascript:alert(1)"])("rejects %j", (bad) =>
    expect(safePath(bad)).toBeNull(),
  );
});

describe("withParams", () => {
  it("sets and removes params, keeping the rest", () => {
    expect(withParams("/", "", { dose: "a_1" })).toBe("/?dose=a_1");
    expect(withParams("/", "?dose=a_1&status=skipped&x=1", { dose: null, status: null })).toBe("/?x=1");
    expect(withParams("/m/1", "?add=1", { add: null })).toBe("/m/1");
  });
});
