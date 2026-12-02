// Checklist rules, on text shaped like real phone screenshots of Indian quick-commerce apps.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
require("../src/engine.js");
const C = require("../src/checklist.js");

const DEALS = `Search for atta, dal, coke and more
Minimum 5% OFF with a co-branded credit card
LOWEST PRICE DEALS
1 kg ADD
₹341 ₹540
Price Drop
Almonds & Honey Corn Flakes
6,063
10 mins 3 left
₹436 ₹599
Air Powder Dry Shampoo
10 mins 2 left
₹399 ₹985
Light Moisturizing Gel
10 mins 4 left
Apply for Eternal SBI Credit Card
Get at least 5% OFF on Blinkit`;

const SNACKS = `People also bought
₹31 ₹40
22% OFF on MRP
Masala Tadka Crisps
₹79 ₹80
Cola Soft Drink
1 left
View cart 2 Items
Apply for Eternal SBI Credit Card
Get at least 5% OFF on Blinkit`;

const BILL = `Bill details
Items total Saved ₹11 ₹130 ₹119
Handling charge ₹10
Delivery charge ₹35
Pay only ₹12 as delivery fee by shopping above ₹199
Grand total ₹164`;

const kinds = (fs) => fs.map((f) => f.pattern);

test("stock counters on product cards are flagged for checking, not as proven", () => {
  const fs = C.textFindings(DEALS).filter((f) => f.pattern === "false_urgency");
  assert.equal(fs.length, 1);
  assert.equal(fs[0].confirmed, false);
  assert.match(fs[0].evidence, /3 left/);
  assert.match(fs[0].evidence, /3 products/);
});

test("delivery times, weights, prices and options are not stock counters", () => {
  const fs = C.textFindings("10 mins\n58 g\n2 options\n₹20 ₹25\n3 days left to return\n2 left to unlock free delivery").filter((f) => f.pattern === "false_urgency");
  assert.equal(fs.length, 0);
});

test("a credit-card promotion with no Ad label is a disguised-advertisement check; a labelled one is not", () => {
  assert.ok(kinds(C.textFindings(DEALS)).includes("disguised_advertisement"));
  assert.ok(!kinds(C.textFindings("Sponsored · Apply for a credit card and save 5%")).includes("disguised_advertisement"));
});

test("the same promotion on two screenshots is nagging; on one it is not", () => {
  const two = C.repeatFindings([{ text: DEALS }, { text: SNACKS }, { text: BILL }]);
  assert.equal(two.length, 1);
  assert.equal(two[0].pattern, "nagging");
  assert.match(two[0].evidence, /2 of 3 screens/);
  assert.equal(C.repeatFindings([{ text: DEALS }]).length, 0);
});

test("a tiny 'Not now' next to a large 'Allow' is interface interference, read from OCR line heights", () => {
  const fs = C.sizeFindings([{ lines: [
    { text: "Turn on notifications", h: 22, y: 380 }, { text: "Allow", h: 24, y: 470 }, { text: "Not now", h: 10, y: 510 },
  ] }]);
  assert.equal(fs.length, 1);
  assert.equal(fs[0].pattern, "interface_interference");
  assert.equal(C.sizeFindings([{ lines: [{ text: "Allow", h: 24, y: 470 }, { text: "Not now", h: 22, y: 510 }] }]).length, 0);
});

test("forced action and double-negative consent are read from text", () => {
  assert.ok(kinds(C.textFindings("Install the app to continue your order")).includes("forced_action"));
  assert.ok(kinds(C.textFindings("Uncheck this box if you do not want to receive offers by SMS")).includes("trick_question"));
  assert.ok(!kinds(C.textFindings("Send me offers by SMS")).includes("trick_question"));
});

test("the checklist always has 13 rows in Annexure order, with a status for each", () => {
  const rows = C.build(C.textFindings(DEALS), { source: "screenshot", billSeen: false });
  assert.equal(rows.length, 13);
  assert.deepEqual(rows.map((r) => r.annexure), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  assert.equal(rows[0].status, "check");
  assert.equal(rows[7].status, "not_read"); // drip pricing needs a bill
  assert.ok(rows.every((r) => r.checked && ["found", "check", "clear", "not_read"].includes(r.status)));
  assert.ok(rows[1].limit, "screenshot rows say what a picture cannot show");
});

test("drip pricing waits for the product page; a confirmed finding marks the row found", () => {
  const noProduct = C.build([], { source: "page", billSeen: true, productSeen: false });
  assert.equal(noProduct[7].status, "not_read");
  const found = C.build([{ pattern: "drip_pricing", confidence: 0.9, confirmed: true, evidence: "Handling fee ₹11 not on the product page", rule: "x" }], { source: "page", billSeen: true, productSeen: true });
  assert.equal(found[7].status, "found");
  assert.equal(found[7].evidence[0].text, "Handling fee ₹11 not on the product page");
});

test("sale clocks are read from screenshots only, and an honest clock with a fixed deadline is not flagged", () => {
  const clock = "Deal ends in 04:59";
  assert.ok(kinds(C.textFindings(clock, { source: "screenshot" })).includes("false_urgency"));
  assert.ok(!kinds(C.textFindings(clock, { source: "page" })).includes("false_urgency"), "the engine reloads live countdowns instead");
  assert.ok(!kinds(C.textFindings("Festive sale ends in 23:10:04 (31 Dec, 23:59 IST)", { source: "screenshot" })).includes("false_urgency"));
});

test("with an ad blocker on, the disguised-advertisement row says it may miss hidden listings", () => {
  const on = C.build([], { source: "page", adBlocker: true }).find((r) => r.pattern === "disguised_advertisement");
  const off = C.build([], { source: "page" }).find((r) => r.pattern === "disguised_advertisement");
  assert.match(on.limit, /ad blocker is on/);
  assert.equal(off.limit, null);
});
