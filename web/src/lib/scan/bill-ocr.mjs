/* Read a checkout bill out of OCR text from phone screenshots.
 *
 * OCR on phone screenshots reads labels well but often misreads the rupee sign: "₹25" comes back
 * as "225", "725", "325", "¥25" or "25". A bill has to add up (items + fees + add-ons - discounts =
 * total), so every ambiguous amount gets both readings and we keep the combination that adds up.
 * If no combination adds up we say so and let the person correct the numbers; we never guess quietly.
 */
import E from "../engine.js";

const LOOKALIKE_DIGITS = new Set(["7", "2", "3", "4", "8", "9"]);
const AMOUNT_AT_END = /^(.*?[A-Za-z].*?)[\s:.\-–=]*([-−–]?\s*(?:(?:₹|rs\.?|inr|¥|%|#)\s*|(?:x|z|r)(?=\d))?\d[\d,]*(?:\.\d{1,2})?|free)\s*$/i;
const DISCOUNT_RE = /\b(discount|savings?|coupon|offer|cashback|promo)\b/i;
const MAX_AMBIGUOUS = 14;

/** Normalise OCR quirks that never change meaning. */
export function cleanLine(raw) {
  return raw.replace(/¥/g, "₹").replace(/[|]/g, "I").replace(/\s+/g, " ").trim();
}

/** All plausible rupee readings of one OCR amount token. */
export function readings(token) {
  const t = token.replace(/\s+/g, "");
  if (/^free$/i.test(t)) return [0];
  const neg = /^[-−–]/.test(t);
  const body = t.replace(/^[-−–]/, "");
  const sign = (v) => (neg ? -v : v);
  const explicit = /^(₹|rs\.?|inr|¥|%|#|(?:x|z|r)(?=\d))/i.exec(body);
  const digits = body.replace(/^(₹|rs\.?|inr|¥|%|#|(?:x|z|r)(?=\d))/i, "").replace(/,/g, "");
  const value = parseFloat(digits);
  if (Number.isNaN(value)) return [];
  if (explicit) return [sign(value)];
  const out = [sign(value)];
  if (digits.length >= 2 && LOOKALIKE_DIGITS.has(digits[0])) {
    const rest = digits.slice(1);
    if (/^(0\.|[1-9])/.test(rest)) out.push(sign(parseFloat(rest)));
  }
  return out;
}

/** OCR text -> candidate bill lines, in screen order. Amounts in brackets (button labels) are ignored. */
export function parseLines(text) {
  const out = [];
  const rawLines = text.split(/\n+/).map(cleanLine).filter(Boolean);
  rawLines.forEach((line, row) => {
    if (line.length > 80 || /\(\s*[₹%]?\s*\d[\d,.]*\s*\)\s*$/.test(line)) return;
    const m = AMOUNT_AT_END.exec(line);
    if (!m) return;
    const label = m[1].replace(/[\s:.\-–=]+$/, "").trim();
    const options = readings(m[2]);
    if (!label || !options.length || /^\d/.test(label)) return;
    out.push({ label, token: m[2].trim(), options, kind: kindOf(label, options[0]), row });
  });
  return out;
}

/** The bill is the run of priced lines that ends at the total (one non-priced line, like a heading, may sit inside it).
 *  Prices elsewhere on the screen (product cards, a checkbox label, "x 1") are not bill lines. */
export function billBlock(lines) {
  let end = -1;
  lines.forEach((l, i) => { if (l.kind === "total") end = i; });
  if (end < 0) return [];
  let start = end;
  while (start > 0 && lines[start].row - lines[start - 1].row <= 2) start--;
  return lines.slice(start, end + 1);
}

export function kindOf(label, amount) {
  const it = { label };
  if (E.isTotal(it)) return "total";
  if (/^\s*pay\b/i.test(label)) return "pay";
  if (E.isFee(it)) return "fee";
  if (E.isAddon(it)) return "addon";
  if (amount < 0 || DISCOUNT_RE.test(label)) return "discount";
  return "item";
}

const toItem = (l, amount) => ({
  label: l.label,
  amount_text: amount === 0 && /free/i.test(l.token) ? "FREE" : (amount < 0 ? "-₹" : "₹") + Math.abs(amount),
  amount: l.kind === "discount" ? -Math.abs(amount) : amount,
});

/** Choose one reading per line so the bill adds up. Returns {lines, bill, consistent, checked}. */
export function solveBill(lines) {
  const usable = lines.filter((l) => l.kind !== "pay");
  const ambiguous = usable.map((l, i) => (l.options.length > 1 ? i : -1)).filter((i) => i >= 0);
  const pick = (mask) => usable.map((l, i) => {
    const k = ambiguous.indexOf(i);
    const amount = k >= 0 && (mask >> k) & 1 ? l.options[1] : l.options[0];
    return { ...l, amount };
  });
  const evaluate = (chosen) => E.billBreakdown(chosen.map((l) => toItem(l, l.amount)));
  let best = null;
  if (ambiguous.length <= MAX_AMBIGUOUS) {
    for (let mask = 0; mask < 1 << ambiguous.length; mask++) {
      const chosen = pick(mask);
      const bill = evaluate(chosen);
      if (!bill || !bill.consistent) continue;
      const size = chosen.reduce((s, l) => s + Math.abs(l.amount), 0); // misreads only ever add digits
      if (!best || size < best.size) best = { chosen, bill, size };
    }
  }
  if (best) return { lines: best.chosen, bill: best.bill, consistent: true, checked: true };
  // Nothing adds up: show the most likely reading (a lookalike prefix stripped only when the remainder is a usual price).
  const chosen = usable.map((l) => ({ ...l, amount: l.options.length > 1 && l.options[0] >= 1000 && l.options[1] < 1000 ? l.options[1] : l.options[0] }));
  return { lines: chosen, bill: evaluate(chosen), consistent: false, checked: false };
}

const SUBTOTAL_RE = /^\s*(item total|items total|item subtotal|items subtotal|sub ?total|cart value|cart total|bag total|item price|items price|order value|mrp total)\b/i;
const r2 = (n) => Math.round(n * 100) / 100;

/** Recompute after the person edits an amount or a line's kind. The person's kinds win over label guesses. */
export function recompute(lines) {
  const use = lines.filter((l) => l.kind !== "ignore" && l.kind !== "pay");
  const totals = use.filter((l) => l.kind === "total");
  if (!totals.length) return null;
  const total = totals[totals.length - 1];
  const items = use.filter((l) => l.kind === "item");
  const subtotal = [...items].reverse().find((l) => SUBTOTAL_RE.test(l.label));
  const pick = (k) => use.filter((l) => l.kind === k).map((l) => ({ label: l.label, amount_text: "₹" + Math.abs(l.amount), amount: Math.abs(l.amount) }));
  const fees = pick("fee"), addons = pick("addon");
  const discount = r2(use.filter((l) => l.kind === "discount").reduce((s, l) => s + Math.abs(l.amount), 0));
  const base = subtotal ? subtotal.amount : items.length ? r2(items.reduce((s, l) => s + l.amount, 0)) : null;
  const sum = (xs) => xs.reduce((s, f) => s + f.amount, 0);
  const expected = base == null ? null : r2(base + sum(fees) + sum(addons) - discount);
  return {
    base, base_label: subtotal ? subtotal.label : `${items.length} items`, total: total.amount, total_label: total.label, total_selector: "",
    fees, addons, discount, extra: base == null ? null : r2(total.amount - base), consistent: expected != null && Math.abs(expected - total.amount) < 0.01,
  };
}

/** Full analysis of one or more screenshots' OCR text. */
export function analyse(screens) {
  const billScreens = screens.filter((s) => parseLines(s.text).some((l) => l.kind === "total"));
  const productScreens = screens.filter((s) => !billScreens.includes(s));
  const seen = new Set();
  const lines = [];
  for (const s of billScreens) {
    for (const l of billBlock(parseLines(s.text))) {
      const key = l.label.toLowerCase() + "|" + l.token;
      if (!seen.has(key)) { seen.add(key); lines.push(l); }
    }
  }
  const solved = lines.length ? solveBill(lines) : { lines: [], bill: null, consistent: false, checked: false };
  const productText = productScreens.map((s) => s.text).join("\n");
  const allText = screens.map((s) => s.text).join("\n");

  // text-level CCPA checks; boxes, colours and button sizes cannot be read from a picture
  const pseudo = {
    step: 0, url: "screenshot", text: allText, line_items: [], timers: [], dialogs: [],
    elements: allText.split(/\n+/).map(cleanLine).filter((t) => t && t.length < 80)
      .map((t, i) => ({ idx: i, tag: "button", text: t, label: "", aria_label: "", visible: true, clickable: true, attrs: {}, classes: "", href: "" })),
  };
  const findings = E.runScreen(pseudo).filter((f) => ["false_urgency", "confirm_shaming", "forced_action", "subscription_trap", "bait_and_switch", "saas_billing", "rogue_malware"].includes(f.pattern));
  const { undisclosed, disclosed, finding } = E.billFinding(pseudo, solved.bill, productText);
  if (finding) findings.push(finding);
  for (const a of solved.bill ? solved.bill.addons : []) {
    findings.push({ pattern: "basket_sneaking", confidence: 0.6, needs_review: true, confirmed: false, rule: "scan.addon_in_bill",
      evidence: `'${a.label}' (₹${a.amount}) is in the bill. If you did not choose it, it was added for you.` });
  }
  return {
    ...solved, findings, undisclosed, disclosed, productSeen: productScreens.length > 0,
    screens: screens.map((s) => ({ name: s.name, isBill: billScreens.includes(s) })),
  };
}
