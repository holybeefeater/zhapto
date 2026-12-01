// Copy the on-device OCR reader into public/ocr so it is served from our own domain (runs before dev/build).
import fs from "node:fs";
import path from "node:path";
const out = path.resolve("public/ocr");
const nm = path.resolve("node_modules");
fs.mkdirSync(path.join(out, "core"), { recursive: true });
fs.mkdirSync(path.join(out, "lang"), { recursive: true });
fs.copyFileSync(path.join(nm, "tesseract.js/dist/worker.min.js"), path.join(out, "worker.min.js"));
for (const f of fs.readdirSync(path.join(nm, "tesseract.js-core"))) {
  if (/^tesseract-core.*lstm\.wasm\.js$/.test(f)) fs.copyFileSync(path.join(nm, "tesseract.js-core", f), path.join(out, "core", f));
}
fs.copyFileSync(path.join(nm, "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"), path.join(out, "lang", "eng.traineddata.gz"));
console.log("OCR assets:", fs.readdirSync(path.join(out, "core")).length, "core files");
