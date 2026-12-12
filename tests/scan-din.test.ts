import { describe, expect, it } from "vitest";
import { findDin } from "@/lib/scan/din";

describe("findDin", () => {
  it("reads the number after DIN", () => {
    expect(findDin("ATORVASTATIN 20MG\nDIN: 02230713\nRx 1234567")).toBe("02230713");
    expect(findDin("DIN 0223 0713")).toBe("02230713");
  });
  it("fixes OCR look-alikes in the label and the digits", () => {
    expect(findDin("DlN O223O7l3")).toBe("02230713");
    expect(findDin("D1N #02Z3O7I3")).toBe("02230713");
  });
  it("falls back to a single 8-digit number", () => {
    expect(findDin("Take 1 tablet daily\n02230713\nRefills: 2")).toBe("02230713");
  });
  it("gives up when unsure", () => {
    expect(findDin("Rx 12345678 store 87654321")).toBeNull();
    expect(findDin("Call 416-555-1234")).toBeNull();
    expect(findDin("")).toBeNull();
    expect(findDin("DIN 0223")).toBeNull();
  });
});
