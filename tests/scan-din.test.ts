import { describe, expect, it } from "vitest";
import { findDin, readLines } from "@/lib/scan/din";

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

describe("readLines", () => {
  const box = { x0: 0, y0: 0, x1: 1, y1: 1 };
  it("marks number lines and picks the DIN over an Rx number", () => {
    const r = readLines([
      { text: "Rx 44173025", bbox: box },
      { text: "ATORVASTATIN 20 MG", bbox: box },
      { text: "DIN 02295288", bbox: box },
      { text: "  ", bbox: box },
    ]);
    expect(r.lines.map((l) => l.din)).toEqual(["44173025", null, "02295288"]);
    expect(r.best).toBe("02295288");
  });
  it("finds the DIN when the label and digits are on separate lines", () => {
    expect(readLines([{ text: "DIN", bbox: box }, { text: "02295288", bbox: box }]).best).toBe("02295288");
  });
  it("has no guess when two numbers are equally likely", () => {
    const r = readLines([{ text: "44173025", bbox: box }, { text: "02295288", bbox: box }]);
    expect(r.best).toBeNull();
    expect(r.lines.every((l) => l.din)).toBe(true);
  });
});
