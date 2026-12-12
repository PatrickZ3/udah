import { describe, expect, it } from "vitest";
import { findDin, lineCrop, looksLikeDinLine, readLines, zoomLines } from "@/lib/scan/din";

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

describe("looksLikeDinLine", () => {
  it("keeps DIN labels and number lines, skips plain text", () => {
    expect(looksLikeDinLine("DIN 0227")).toBe(true);
    expect(looksLikeDinLine("DlN")).toBe(true);
    expect(looksLikeDinLine("02304252")).toBe(true);
    expect(looksLikeDinLine("Itchy, runny nose")).toBe(false);
    expect(looksLikeDinLine("25 mg")).toBe(false);
    expect(looksLikeDinLine("DINNER")).toBe(false);
  });
});

describe("zoomLines", () => {
  it("puts the DIN line first so number-heavy boxes can't push it past the limit", () => {
    const lines = ["LOT 20261201", "EXP 2028-06", "Tel 416-555-1234", "Plain text", "DlN 02295288"].map((text) => ({ text }));
    expect(zoomLines(lines, 2).map((l) => l.text)).toEqual(["DlN 02295288", "LOT 20261201"]);
  });
});

describe("lineCrop", () => {
  it("pads the line, extends right, and enlarges small print up to 4x", () => {
    expect(lineCrop({ x0: 100, y0: 200, x1: 200, y1: 210 }, 1000, 1000)).toEqual({ x: 90, y: 195, w: 170, h: 20, scale: 4 });
  });
  it("stays inside the photo and never shrinks big print", () => {
    expect(lineCrop({ x0: 5, y0: 5, x1: 950, y1: 105 }, 1000, 1000)).toEqual({ x: 0, y: 0, w: 1000, h: 155, scale: 1 });
  });
});
