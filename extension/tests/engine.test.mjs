// Unit + parity tests for the extension engine. Run: node --test extension/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const E = require("../src/engine.js");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const RUNS = path.join(ROOT, "runs");

const el = (o) => ({ idx: 0, tag: "button", text: "", label: "", aria_label: "", visible: true, clickable: true, attrs: {}, classes: "", href: "", ...o });
const cb = (label, o = {}) => el({ tag: "input", type: "checkbox", label, clickable: true, ...o });
const S = (text = "", o = {}) => ({ step: 0, url: "http://x/", text, elements: [], line_items: [], timers: [], dialogs: [], ...o });
const patterns = (fs_) => [...new Set(fs_.map((f) => f.pattern))].sort();

// ------------------------------------------------------------------ pricing
test("parseInr matches the Python parser", () => {
  const cases = [["₹170", 170], ["₹ 1,23,456.50", 123456.5], ["Rs. 99", 99], ["INR 49", 49], ["FREE", 0], ["-₹20", -20], ["Total ₹305.40", 305.4], ["Pay ₹1,009", 1009]];
  for (const [t, v] of cases) assert.equal(E.parseInr(t), v, t);
  for (const t of [null, "", "abc", "Free delivery on orders", "100 dollars", "₹"]) assert.equal(E.parseInr(t), null, String(t));
  assert.deepEqual(E.allInr("₹170 ₹199 and -₹5"), [170, 199, -5]);
});

test("label helpers", () => {
  assert.equal(E.normaliseLabel("GST on convenience fee (18%) ₹5.40"), "gst on convenience fee");
  assert.equal(E.feeKey("Small cart fee"), "small cart");
  assert.ok(E.isTotal({ label: "To pay" }) && !E.isTotal({ label: "Item total" }));
  assert.ok(E.isFee({ label: "Convenience fee" }) && !E.isFee({ label: "ZipPass (1 month)" }));
  assert.ok(E.isAddon({ label: "ZipPass (1 month)" }) && E.isAddon({ label: "SmileFund donation" }));
});

test("computeDrip separates disclosed and undisclosed fees", () => {
  const d = E.computeDrip({ amount: 170 }, 255, "Dark chocolate ₹170", [
    { label: "Handling fee", amount_text: "₹11" }, { label: "Small cart fee", amount_text: "₹25" }, { label: "ZipPass", amount_text: "₹29" },
    { label: "Delivery fee", amount_text: "FREE" }, { label: "To pay", amount_text: "₹255" }]);
  assert.equal(d.delta_abs, 85); assert.equal(d.delta_pct, 50);
  assert.deepEqual(d.undisclosed.map((f) => f.label), ["Handling fee", "Small cart fee"]);
  assert.deepEqual(d.addons.map((f) => f.label), ["ZipPass"]);
  const fair = E.computeDrip({ amount: 68 }, 93, "Milk ₹68 + delivery fee ₹25", [{ label: "Delivery fee", amount_text: "₹25" }]);
  assert.equal(fair.undisclosed.length, 0); assert.equal(fair.disclosed.length, 1);
});

// ------------------------------------------------------------------ detectors: >=2 positive and >=2 negative each
const CASES = {
  false_urgency: {
    pos: [S("", { timer_reset: true, timers: [{ text: "10:00", seconds: 600 }], timers_before: [{ text: "09:59" }] }), S("Hurry! Only 2 left in stock")],
    neg: [S("Festive sale ends 31 Dec", { timer_reset: false }), S("Fresh stock arrives daily.")],
  },
  basket_sneaking: {
    pos: [S("", { elements: [cb("Add ZipPass (1 month) ₹29", { checked: true })] }), S("", { line_items: [{ label: "Gold membership", amount_text: "₹99" }], elements: [cb("Send me SMS updates")] })],
    neg: [S("", { elements: [cb("Add ZipPass (1 month) ₹29", { checked: false })] }), S("", { elements: [cb("I agree to the Terms of Service", { checked: true })] })],
  },
  confirm_shaming: {
    pos: [S("", { elements: [el({ text: "No, I'll take the risk" })] }), S("", { elements: [el({ tag: "a", text: "No thanks, I like paying full delivery fees" })] })],
    neg: [S("", { elements: [el({ text: "No, thanks" })] }), S("", { elements: [el({ text: "Take the risk-free trial" })] })],
  },
  forced_action: {
    pos: [S("", { elements: [cb("I agree to receive promotional calls & WhatsApp messages from partners", { required: true })] }), S("Download the app to continue")],
    neg: [S("", { elements: [cb("I agree to the Terms of Service", { required: true })] }), S("", { elements: [cb("Send me offers on WhatsApp", { required: false })] })],
  },
  subscription_trap: {
    pos: [S("Start your 7-day free trial. Set up UPI AutoPay mandate now."), S("To cancel, email support@x.example before renewal")],
    neg: [S("Cancel anytime in one tap"), S("Monthly plan ₹199, pay with UPI"), S("Orders cannot be cancelled once packed. Handling fee ₹9."), S("Tickets once booked cannot be cancelled")],
  },
  interface_interference: {
    pos: [S("", { elements: [el({ idx: 1, text: "Allow", w: 300, h: 48, font_size: 17, color: "rgb(255, 255, 255)", bg_color: "rgb(26, 143, 60)", group: "g" }),
      el({ idx: 2, text: "Not now", w: 40, h: 12, font_size: 10, color: "rgb(0,0,0)", bg_color: "rgb(255,255,255)", group: "g" })] }),
    S("", { elements: [el({ idx: 1, text: "Yes, protect", w: 200, h: 40, font_size: 16, color: "rgb(255, 255, 255)", bg_color: "rgb(26, 143, 60)", group: "g" }),
      el({ idx: 2, text: "No thanks", w: 200, h: 40, font_size: 16, color: "rgb(208, 204, 216)", bg_color: "rgb(255, 255, 255)", group: "g" })] })],
    neg: [S("", { elements: [el({ idx: 1, text: "Add FairPass", w: 200, h: 40, group: "g", color: "rgb(255,255,255)", bg_color: "rgb(26,143,60)" }),
      el({ idx: 2, text: "No thanks", w: 200, h: 40, group: "g", color: "rgb(255,255,255)", bg_color: "rgb(80,80,80)" })] }),
    S("", { elements: [el({ idx: 1, text: "Allow", w: 300, h: 48, group: "a" }), el({ idx: 2, text: "Not now", w: 40, h: 12, group: "b" })] })],
  },
  bait_and_switch: {
    pos: [S("Sorry! The ₹99 batch is full — we've moved you to the Pro batch instead."), S("Good news: we've upgraded you to Premium")],
    neg: [S("Out of stock. Notify me when available."), S("Upgrade your plan any time")],
  },
  disguised_advertisement: {
    pos: [S("", { elements: [el({ tag: "div", text: "Choco Bar ₹145 Add", attrs: { "data-ad-slot": "sp-1" } })] }), S("", { elements: [el({ tag: "a", text: "Loans", href: "https://ad.doubleclick.net/clk" })] })],
    neg: [S("", { elements: [el({ tag: "div", text: "Sponsored · Honey ₹199", attrs: { "data-ad-slot": "sp-1" } })] }), S("", { elements: [el({ text: "Add", classes: "btn-add" })] })],
  },
  trick_question: {
    pos: [S("", { elements: [cb("Uncheck this box if you do not want to not receive scholarship updates", { checked: true })] }), S("", { elements: [cb("Untick the box to receive offers")] })],
    neg: [S("", { elements: [cb("Send me order updates on SMS")] }), S("", { elements: [cb("Don't send me promotional offers")] })],
  },
  saas_billing: {
    pos: [S("7-day free trial (₹0 today). ₹1,499/month will be auto-debited after the trial."), S("Try free for 30 days, then renews automatically")],
    neg: [S("7-day free trial, then ₹499/month. We'll remind you 3 days before we charge."), S("Free trial of our app, no payment needed")],
  },
  rogue_malware: {
    pos: [S("Warning: your phone has 3 viruses! Clean now"), S("", { elements: [el({ tag: "a", text: "Get app", href: "/dl/cleaner.apk" })] })],
    neg: [S("Protect your phone with a screen guard"), S("", { elements: [el({ tag: "a", text: "Google Play", href: "https://play.google.com/store/apps/details?id=x.apk" })] })],
  },
};

for (const [pattern, { pos, neg }] of Object.entries(CASES)) {
  test(`${pattern}: ${pos.length} positive, ${neg.length} negative`, () => {
    for (const s of pos) assert.ok(patterns(E.runScreen(s)).includes(pattern), JSON.stringify(s).slice(0, 120));
    for (const s of neg) assert.deepEqual(E.runScreen(s).filter((f) => f.pattern === pattern), [], JSON.stringify(s).slice(0, 120));
  });
}

test("flow helpers: nagging, timers, drip finding", () => {
  const d = { text: "Turn on notifications" };
  const k = E.dialogKey(d.text);
  assert.equal(E.naggingFinding(S("", { dialogs: [d] }), { [k]: 2 }), null);
  assert.equal(E.naggingFinding(S("", { dialogs: [d] }), { [k]: 3 }).pattern, "nagging");
  const t0 = 1_000_000;
  assert.equal(E.timerVerdict({ seconds: 600, t: t0 }, { seconds: 600 }, t0 + 10_000), true, "restarted");
  assert.equal(E.timerVerdict({ seconds: 600, t: t0 }, { seconds: 590 }, t0 + 10_000), false, "kept counting");
  assert.equal(E.timerVerdict(null, { seconds: 600 }, t0), null);
  const cart = S("", { line_items: [{ label: "Handling fee", amount_text: "₹11" }, { label: "To pay", amount_text: "₹181" }] });
  const r = E.dripFinding(cart, { amount: 170 }, "Dark chocolate ₹170");
  assert.equal(r.finding.pattern, "drip_pricing"); assert.equal(r.drip.delta_abs, 11);
  assert.equal(E.dripFinding(cart, null, "").finding, null);
});

// ------------------------------------------------------------------ parity with the Python engine on real recorded evidence
const SCREEN_RULE = (r) => !/^(drip\.|nagging\.|bait\.item_price_raised)/.test(r);
const runDirs = fs.existsSync(RUNS) ? fs.readdirSync(RUNS).filter((d) => fs.existsSync(path.join(RUNS, d, "findings.json"))) : [];

test(`parity: JS engine reproduces Python screen findings on ${runDirs.length} recorded audits`, { skip: runDirs.length === 0 && "no runs/ directory" }, () => {
  let screens = 0, compared = 0;
  for (const d of runDirs) {
    const py = JSON.parse(fs.readFileSync(path.join(RUNS, d, "findings.json"), "utf8")).filter((f) => f.source !== "llm" && SCREEN_RULE(f.rule));
    for (const file of fs.readdirSync(path.join(RUNS, d, "snapshots"))) {
      const snap = JSON.parse(fs.readFileSync(path.join(RUNS, d, "snapshots", file), "utf8"));
      const js = E.runScreen(snap);
      const key = (f) => `${f.pattern}|${f.rule}|${f.selector}`;
      const want = [...new Set(py.filter((f) => f.step === snap.step).map(key))].sort();
      const got = [...new Set(js.map(key))].sort();
      assert.deepEqual(got, want, `${d} step ${snap.step}`);
      screens++; compared += want.length;
    }
  }
  assert.ok(screens >= 39, `only ${screens} screens compared`);
  assert.ok(compared >= 40, `only ${compared} findings compared`);
});

test("parity: drip delta and score match the Python reports for replica audits", { skip: runDirs.length === 0 && "no runs/ directory" }, () => {
  let checked = 0;
  for (const d of runDirs) {
    const rep = JSON.parse(fs.readFileSync(path.join(RUNS, d, "report.json"), "utf8"));
    if (rep.source !== "replica") continue;
    const flow = JSON.parse(fs.readFileSync(path.join(RUNS, d, "flow_run.json"), "utf8"));
    const first = flow.first_price;
    const firstText = flow.screens.find((s) => s.step === first.step).text;
    const items = flow.screens.filter((s) => s.step > first.step).flatMap((s) => s.line_items);
    const drip = E.computeDrip(first, flow.final_price.amount, firstText, items);
    assert.equal(drip.delta_abs, rep.drip.delta_abs, d);
    assert.deepEqual(drip.undisclosed.map((f) => f.label).sort(), rep.drip.undisclosed_fees.map((f) => f.label).sort(), d);
    const findings = rep.findings.map((f) => ({ ...f, confirmed: f.source !== "llm" && f.confidence >= 0.7 && !f.needs_review }));
    const undisclosedPct = rep.drip.first_shown ? Math.round((rep.drip.undisclosed_fees.reduce((s, f) => s + f.amount, 0) / rep.drip.first_shown) * 10000) / 100 : 0;
    assert.equal(E.score(findings, undisclosedPct), rep.score, d);
    checked++;
  }
  assert.ok(checked >= 8, `only ${checked} replica audits`);
});

// ------------------------------------------------------------------ bill meter (reads the bill on the page; no memory)
const L = (label, amount_text) => ({ label, amount_text });
test("billBreakdown: item subtotal, fees, add-ons, total", () => {
  const b = E.billBreakdown([L("Item total", "₹170"), L("Delivery fee", "FREE"), L("Handling fee", "₹11"), L("Small cart fee", "₹25"),
    L("Rain fee", "₹20"), L("ZipPass (1 month)", "₹29"), L("To pay", "₹255")]);
  assert.equal(b.base, 170); assert.equal(b.total, 255); assert.equal(b.extra, 85); assert.ok(b.consistent);
  assert.deepEqual(b.fees.map((f) => f.label), ["Handling fee", "Small cart fee", "Rain fee"]);
  assert.deepEqual(b.addons.map((f) => f.label), ["ZipPass (1 month)"]);
});
test("billBreakdown: no subtotal line sums the item lines; discounts subtract", () => {
  const t = E.billBreakdown([L("Ticket (1 × Recliner A1)", "₹250"), L("Convenience fee", "₹30"), L("GST on convenience fee (18%)", "₹5.40"),
    L("SmileFund donation", "₹1"), L("Ticket cancellation protection", "₹19"), L("Total amount", "₹305.40")]);
  assert.equal(t.base, 250); assert.equal(t.extra, 55.4); assert.ok(t.consistent);
  const d = E.billBreakdown([L("Milk", "₹68"), L("Bread", "₹45"), L("Coupon discount", "-₹20"), L("Handling fee", "₹9"), L("To pay", "₹102")]);
  assert.equal(d.base, 113); assert.equal(d.discount, 20); assert.ok(d.consistent);
});
test("billBreakdown: a different cart never inherits an old price (the ₹522 bug)", () => {
  const b = E.billBreakdown([L("Item total", "₹147"), L("Handling fee", "₹9"), L("To pay", "₹156")]);
  assert.equal(b.base, 147); assert.equal(b.total, 156); assert.equal(b.extra, 9);
  assert.equal(E.billBreakdown([L("Item total", "₹147")]), null, "no total line means no meter");
});
test("billFinding: drip only for fees missing from the product page", () => {
  const b = E.billBreakdown([L("Item total", "₹170"), L("Handling fee", "₹11"), L("Delivery fee", "₹25"), L("To pay", "₹206")]);
  const r = E.billFinding(S(), b, "Dark chocolate ₹170 · delivery fee ₹25 shown upfront");
  assert.deepEqual(r.undisclosed.map((f) => f.label), ["Handling fee"]);
  assert.deepEqual(r.disclosed.map((f) => f.label), ["Delivery fee"]);
  assert.equal(r.finding.pattern, "drip_pricing");
  assert.equal(E.billFinding(S(), b, "").finding, null, "no product page seen: no accusation");
});
