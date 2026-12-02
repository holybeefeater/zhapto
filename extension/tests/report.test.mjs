// Self-audit report: aggregation across screens, price check, and what the HTML must always say.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
require("../src/engine.js");
const C = require("../src/checklist.js");
const R = require("../popup/report.js");

const f = (pattern, confirmed, evidence) => ({ pattern, confidence: confirmed ? 0.9 : 0.5, confirmed, needs_review: !confirmed, evidence, rule: "t" });
const steps = [
  { n: 1, at: "2026-12-02T06:00:00Z", url: "https://www.zeptonow.com/pn/x", title: "Product", product: { price: 170, url: "https://www.zeptonow.com/pn/x" },
    checklist: C.build([f("false_urgency", false, "Stock counter: '2 left'")], { source: "page", billSeen: false }), bill: null, findings: [] },
  { n: 2, at: "2026-12-02T06:01:00Z", url: "https://www.zeptonow.com/cart", title: "Cart",
    checklist: C.build([f("drip_pricing", true, "Handling fee ₹11 not on the product page"), f("basket_sneaking", true, "Pass ₹29 ticked for you")], { source: "page", billSeen: true, productSeen: true }),
    bill: { base: 170, total: 210, extra: 40, consistent: true, fees: [{ label: "Handling fee", amount: 11 }], addons: [{ label: "Pass", amount: 29 }], undisclosed: [{ label: "Handling fee", amount: 11 }], product_seen: true },
    findings: [], shot: { data: "data:image/jpeg;base64,AA==", sha256: "ab".repeat(32), bytes: 1 } },
  { n: 3, at: "2026-12-02T06:02:00Z", url: "https://www.zeptonow.com/payment", title: "Payment",
    checklist: C.build([], { source: "page", billSeen: true, productSeen: true }), bill: { base: null, total: 210, fees: [], addons: [], undisclosed: [] }, findings: [] },
];

test("the strongest status per pattern wins across screens, with the step it came from", () => {
  const rows = R.aggregate(steps);
  assert.equal(rows.length, 13);
  const by = Object.fromEntries(rows.map((r) => [r.pattern, r]));
  assert.equal(by.drip_pricing.status, "found");
  assert.equal(by.drip_pricing.evidence[0].step, 2);
  assert.equal(by.false_urgency.status, "check");
  assert.equal(by.rogue_malware.status, "clear");
});

test("the price check uses the last full bill, not a payment page that shows only the total", () => {
  const p = R.priceCheck(steps);
  assert.equal(p.step, 2);
  assert.equal(p.product_price, 170);
  assert.equal(p.to_pay, 210);
  assert.deepEqual(p.not_on_product_page, [{ label: "Handling fee", amount: 11 }]);
});

test("the report says what it is, warns about personal data and escapes page text", () => {
  const evil = { site: "zeptonow.com", started_at: steps[0].at, steps: [{ ...steps[1], title: "<script>alert(1)</script>" }] };
  const { html, json } = R.build(evil, { version: "1.0.4" });
  assert.match(html, /not a legal finding and not a signed audit certificate/);
  assert.match(html, /crop them before you share/);
  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.equal(json.steps[0].screenshot.sha256, "ab".repeat(32));
  assert.equal(json.tool, "Zhapto extension 1.0.4");
});
