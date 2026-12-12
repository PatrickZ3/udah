import { PSM, type Worker } from "tesseract.js";
import { findDin, lineCrop, looksLikeDinLine, readLines, type ReadLine } from "@/lib/scan/din";

// Pass 1 runs on a copy at most this long; small DINs are re-read from the full-size photo.
const OVERVIEW_MAX = 2000;
const MAX_ZOOMED_LINES = 6;

/**
 * Two reads, both in the browser (decision Z). Pass 1 finds scattered text on the
 * overview (drawn into `view`, which the page shows frozen). Pass 2 cuts each line that
 * says "DIN" or holds digits out of the full-size photo, enlarges it, turns it into
 * high-contrast grey, and reads it as one line of only "DIN" and digits: small print on
 * coloured packaging is what pass 1 alone misses. Returns lines with a number, in `view` pixels.
 */
export async function readDin(
  worker: Worker,
  source: CanvasImageSource,
  width: number,
  height: number,
  view: HTMLCanvasElement,
): Promise<{ lines: ReadLine[]; best: string | null }> {
  const s = Math.min(1, OVERVIEW_MAX / Math.max(width, height));
  view.width = Math.round(width * s);
  view.height = Math.round(height * s);
  view.getContext("2d")!.drawImage(source, 0, 0, view.width, view.height);

  await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, tessedit_char_whitelist: "" });
  const { data } = await worker.recognize(view, {}, { text: true, blocks: true });
  const found = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).filter((l) => looksLikeDinLine(l.text));

  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE, tessedit_char_whitelist: "DIN0123456789 " });
  const zoom = document.createElement("canvas");
  const lines: { text: string; bbox: ReadLine["bbox"] }[] = [];
  for (const line of found.slice(0, MAX_ZOOMED_LINES)) {
    const full = { x0: line.bbox.x0 / s, y0: line.bbox.y0 / s, x1: line.bbox.x1 / s, y1: line.bbox.y1 / s };
    const c = lineCrop(full, width, height);
    zoom.width = Math.round(c.w * c.scale);
    zoom.height = Math.round(c.h * c.scale);
    const ctx = zoom.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(source, c.x, c.y, c.w, c.h, 0, 0, zoom.width, zoom.height);
    highContrast(ctx, zoom.width, zoom.height);
    const zoomed = (await worker.recognize(zoom)).data.text;
    // Keep whichever read found a number; the zoomed one first.
    lines.push({ text: findDin(zoomed) ? zoomed : line.text, bbox: line.bbox });
  }
  zoom.width = 0; // discard the cut-out

  const read = readLines(lines);
  return { lines: read.lines.filter((l) => l.din), best: read.best };
}

/** Grey, stretched to full contrast, and inverted when the text is light on a dark background. */
function highContrast(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const hist = new Uint32Array(256);
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    d[i] = g;
    hist[g]++;
    sum += g;
  }
  // 2nd and 98th percentiles, so a glint or a dark speck doesn't flatten the stretch.
  const n = d.length / 4;
  let lo = 0;
  let hi = 255;
  for (let acc = 0; lo < 255 && (acc += hist[lo]) < n * 0.02; lo++);
  for (let acc = 0; hi > 0 && (acc += hist[hi]) < n * 0.02; hi--);
  const range = Math.max(1, hi - lo);
  // Mostly-dark crop = coloured box with white text; tesseract wants dark on light.
  const invert = sum / n < 128;
  for (let i = 0; i < d.length; i += 4) {
    let v = Math.min(255, Math.max(0, ((d[i] - lo) * 255) / range));
    if (invert) v = 255 - v;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
}
