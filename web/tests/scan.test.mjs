// Phone scanner tests: node --test web/tests/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { analyse, parseLines, readings, solveBill, recompute } from "../src/lib/scan/bill-ocr.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OCR = JSON.parse(fs.readFileSync(path.join(HERE, "../../tests/fixtures/phone/ocr.json"), "utf8"));
const screen = (name) => ({ name, text: OCR[name] });
const labels = (xs) => xs.map((x) => x.label);

test("the shared engine is byte-identical to the extension's", () => {
  const a = fs.readFileSync(path.join(HERE, "../src/lib/engine.js"), "utf8");
  const b = fs.readFileSync(path.join(HERE, "../../extension/src/engine.js"), "utf8");
  assert.equal(a, b, "copy extension/src/engine.js to web/src/lib/engine.js");
});

test("readings: misread rupee signs give two candidates, explicit ones give one", () => {
  assert.deepEqual(readings("225"), [225, 25]);
  assert.deepEqual(readings("7170"), [7170, 170]);
  assert.deepEqual(readings("11"), [11]);
  assert.deepEqual(readings("¥305.40"), [305.4]);
  assert.deepEqual(readings("%1,009"), [1009]);
  assert.deepEqual(readings("R145"), [145]);
  assert.deepEqual(readings("FREE"), [0]);
  assert.deepEqual(readings("-₹20"), [-20]);
  assert.deepEqual(readings("205"), [205], "a remainder starting with 0 is not a price");
});

test("ZipKart cart screenshot: the bill is solved so it adds up", () => {
  const r = analyse([screen("zipkart-cart.png")]);
  assert.ok(r.consistent && r.checked);
  assert.equal(r.bill.base, 170); assert.equal(r.bill.total, 255); assert.equal(r.bill.extra, 85);
  assert.deepEqual(labels(r.bill.fees), ["Handling fee", "Small cart fee", "Rain fee"]);
  assert.deepEqual(labels(r.bill.addons), ["ZipPass (1 month)"]);
  assert.ok(r.findings.some((f) => f.pattern === "basket_sneaking" && f.needs_review));
  assert.ok(!r.findings.some((f) => f.pattern === "drip_pricing"), "no product page shown, so no drip accusation");
});

test("ZipKart with the product page too: fees not on the product page are drip pricing", () => {
  const r = analyse([screen("zipkart-product.png"), screen("zipkart-cart.png")]);
  assert.ok(r.productSeen);
  assert.deepEqual(labels(r.undisclosed), ["Handling fee", "Small cart fee", "Rain fee"]);
  assert.ok(r.findings.some((f) => f.pattern === "drip_pricing"));
});

test("ShowTix checkout: decimals, explicit and misread signs, shaming text", () => {
  const r = analyse([screen("showtix-checkout.png")]);
  assert.ok(r.consistent);
  assert.equal(r.bill.base, 250); assert.equal(r.bill.total, 305.4); assert.equal(r.bill.extra, 55.4);
  assert.deepEqual(labels(r.bill.fees), ["Convenience fee", "GST on convenience fee (18%)"]);
  assert.deepEqual(labels(r.bill.addons).sort(), ["SmileFund donation", "Ticket cancellation protection"]);
});

test("FairMart control: adds up, no dark patterns", () => {
  const r = analyse([screen("fairmart-cart.png")]);
  assert.ok(r.consistent);
  assert.equal(r.bill.base, 68); assert.equal(r.bill.total, 93);
  assert.deepEqual(r.findings, []);
});

test("LearnPro payment screen: trial traps found from the text alone", () => {
  const r = analyse([screen("learnpro-payment.png")]);
  const p = new Set(r.findings.map((f) => f.pattern));
  assert.ok(p.has("subscription_trap") && p.has("saas_billing"));
  assert.equal(r.bill.total, 1009);
});

test("a bill that cannot add up is reported, not guessed", () => {
  const lines = parseLines("Item total 170\nHandling fee 11\nTo pay 999");
  const r = solveBill(lines);
  assert.equal(r.consistent, false);
  assert.equal(r.bill.total, 999);
});

test("recompute after the person corrects a line", () => {
  const r = solveBill(parseLines("Item total 170\nHandling fee 11\nTo pay 999"));
  r.lines.find((l) => l.kind === "total").amount = 181;
  assert.ok(recompute(r.lines).consistent);
  const fixedKind = r.lines.map((l) => (l.label === "Handling fee" ? { ...l, kind: "ignore" } : l));
  assert.equal(recompute(fixedKind).consistent, false);
});
