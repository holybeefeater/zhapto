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
  // dark-mode screens: the ₹ glyph swallows the 1 after it ("₹130" -> "#30", "₹119" -> "FN19")
  assert.deepEqual(readings("#30"), [30, 130]);
  assert.deepEqual(readings("FN19"), [19, 119]);
  assert.deepEqual(readings("T7255"), [7255, 255, 17255], "noise letter before a misread ₹ keeps the lookalike reading");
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

test("the shared checklist is byte-identical to the extension's", () => {
  const a = fs.readFileSync(path.join(HERE, "../src/lib/checklist.js"), "utf8");
  const b = fs.readFileSync(path.join(HERE, "../../extension/src/checklist.js"), "utf8");
  assert.equal(a, b, "copy extension/src/checklist.js to web/src/lib/checklist.js");
});

test("every scan returns all 13 CCPA rows, separately from the price check", () => {
  const deals = "LOWEST PRICE DEALS\n₹341 ₹540\nCorn Flakes\n10 mins 3 left\nApply for a co-branded Credit Card\nGet 5% OFF";
  const snacks = "People also bought\nCola 1 left\nApply for a co-branded Credit Card\nGet 5% OFF";
  const bill = "Bill details\nItems total ₹119\nHandling charge ₹10\nDelivery charge ₹35\nGrand total ₹164";
  const a = analyse([{ name: "a", text: deals }, { name: "b", text: snacks }, { name: "c", text: bill }]);
  assert.equal(a.checklist.length, 13);
  const row = (k) => a.checklist.find((r) => r.pattern === k);
  assert.equal(row("false_urgency").status, "check");
  assert.equal(row("nagging").status, "check");
  assert.equal(row("disguised_advertisement").status, "check");
  assert.equal(row("drip_pricing").status, "check", "from pictures, fees missing on another screen are a check, not proof");
  assert.equal(a.bill.total, 164);
  assert.equal(a.bill.extra, 45);
  const none = analyse([{ name: "a", text: deals }]);
  assert.equal(none.bill, null);
  assert.equal(none.checklist.length, 13, "the checks run even when there is no bill");
});

test("a dark-mode bill with swallowed digits and a promo note still adds up", () => {
  const a = analyse([{ name: "b", text: "Bill details\nB Items total Saved #1 #30 FN19\n@ Handling charge 10\n& Delivery charge 35\nPay only 12 as delivery fee by shopping above ¥199\nGrand total ¥164" }]);
  assert.equal(a.consistent, true);
  assert.deepEqual(a.lines.map((l) => `${l.label}=${l.amount}`), ["Items total=119", "Handling charge=10", "Delivery charge=35", "Grand total=164"]);
});

test("two different orders in two screenshots are read as two bills, never added together", () => {
  const a = analyse([
    { name: "order-1", text: "Bill details\nItem Total 101\nDelivery Fee 235\nHandling Fee 215\nTo Pay 151" },
    { name: "order-2", text: "Bill details\nItem Total 180\nHandling Fee 5\nTo Pay 185" },
  ]);
  assert.equal(a.bills.length, 2);
  assert.deepEqual(a.bills.map((b) => [b.consistent, b.bill.base, b.bill.extra, b.bill.total]), [[true, 101, 50, 151], [true, 180, 5, 185]]);
  assert.deepEqual(a.bills[0].lines.map((l) => l.amount), [101, 35, 15, 151], "'235' and '215' are ₹35 and ₹15 with the ₹ read as 2");
});

test("two screenshots of the same order are merged into one bill", () => {
  const a = analyse([
    { name: "top", text: "Bill details\nItem total ₹170\nHandling fee ₹11\nSmall cart fee ₹25\nTo pay ₹206" },
    { name: "again", text: "Item total ₹170\nHandling fee ₹11\nSmall cart fee ₹25\nTo pay ₹206" },
  ]);
  assert.equal(a.bills.length, 1);
  assert.equal(a.bills[0].names.length, 2);
  assert.equal(a.consistent, true);
});
