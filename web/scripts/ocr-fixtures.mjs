// Record OCR text for the phone fixtures so the bill tests run without OCR: node scripts/ocr-fixtures.mjs
import { createWorker } from "tesseract.js";
import fs from "node:fs";
import path from "node:path";
const dir = path.resolve("../tests/fixtures/phone");
const w = await createWorker("eng", 1, { langPath: path.resolve("node_modules/@tesseract.js-data/eng/4.0.0_best_int"), gzip: true, cacheMethod: "none" });
const out = {};
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".png")).sort()) out[f] = (await w.recognize(path.join(dir, f))).data.text;
await w.terminate();
fs.writeFileSync(path.join(dir, "ocr.json"), JSON.stringify(out, null, 1));
console.log(Object.keys(out));
