// Serve tesseract's worker, WASM core and English data from our own origin so the
// scanner never calls a CDN (CLAUDE.md rule 11). Runs before dev and build; output is gitignored.
import { copyFileSync, mkdirSync } from "node:fs";

const out = "public/tesseract";
mkdirSync(out, { recursive: true });
const files = {
  "node_modules/tesseract.js/dist/worker.min.js": "worker.min.js",
  "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz": "eng.traineddata.gz",
};
// LSTM-only builds: tesseract picks one by the browser's SIMD support.
for (const v of ["", "-simd", "-relaxedsimd"]) {
  files[`node_modules/tesseract.js-core/tesseract-core${v}-lstm.wasm.js`] = `tesseract-core${v}-lstm.wasm.js`;
}
for (const [from, to] of Object.entries(files)) copyFileSync(from, `${out}/${to}`);
