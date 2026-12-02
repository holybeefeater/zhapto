/* Zhapto checklist: all 13 CCPA dark patterns, one row each, for a live page or for phone screenshots.
 *
 * The engine (engine.js) is a parity port of the Python audit agent and stays untouched. This module adds
 * the text rules that real Indian app screens need (stock counters, unlabelled card/loan promotions, prompts
 * that repeat across screens, tiny "Not now" buttons read from OCR line heights) and turns every finding
 * into a 13-row checklist that says, per pattern, what was found, what to check and what could not be read.
 *
 * Everything here only flags. A row is "found" when the rule is confident, "check" when a person has to
 * confirm it (stock counts, who added an add-on), and "clear" when nothing showed up in what was read.
 * Loads as a classic script (globalThis.ZhaptoChecklist) and as a CommonJS module (tests, web bundle). */
(function (root) {
  "use strict";
  const E = root.ZhaptoEngine || (typeof require === "function" ? require("./engine.js") : null);

  const norm = (s) => String(s || "").toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
  const clip = (s, n = 160) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
  const F = (pattern, confidence, evidence, rule, extra = {}) => ({
    pattern, confidence, evidence: clip(evidence, 240), rule, step: 0, selector: "", idx: null,
    needs_review: confidence < 0.7, confirmed: confidence >= 0.7, ...extra,
  });
  // OCR leaves stray marks at the ends of lines ("· Apply for … x ©"); keep the words
  const tidy = (l) => l.replace(/^[^A-Za-z0-9₹]+/, "").replace(/(?:\s+[^\sA-Za-z0-9₹]{1,2}|\s+[a-z])+\s*$/, "").trim();
  const lines = (text) => String(text || "").split(/\n+/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);

  // ------------------------------------------------------------------ text rules (page text or OCR text)
  // 1. stock counters and sale clocks: "3 left", "Only 2 left", "Deal ends in 04:59"
  const STOCK_RE = /(?:^|[^\w₹.,])((?:only\s+)?(?:[1-9]|1\d)\s+(?:left|remaining)(?:\s+in stock)?)(?!\s*(?:to|for|in\b|of|days?|hours?|mins?|minutes?))/;
  const CLOCK_RE = /\b((?:offer|deal|sale|price|discount|coupon)s? (?:ends|expires|valid) (?:in|for) \d[\d:hms ]*)/;
  const SOCIAL_RE = /\b(\d[\d,.]*\s*k?\+?\s+(?:people |users |customers )?(?:bought|ordered|booked|viewing)(?: this)? (?:in|today|this|since)[^.]{0,20})/;
  // 4. "install the app / allow notifications to continue"
  const FORCED_RE = /\b((?:install|download|open) (?:the |our )?app to (?:continue|order|check ?out|get|proceed|see)|(?:allow|turn on|enable) (?:push )?notifications? to (?:continue|proceed)|(?:only|exclusively) (?:available )?(?:on|in) (?:the|our) app)\b/;
  // 9. promotions for credit cards, loans and insurance, which need an "Ad" label when they are paid placements
  const PROMO_RE = /\b((?:apply|sign up|register) (?:for|now)[^.]{0,40}\b(?:credit card|card|loan|insurance|pay ?later)|pre-?approved (?:loan|credit|card)|(?:get|avail) (?:an? )?(?:instant )?(?:loan|credit card|credit line)|buy now,? pay later)/;
  const AD_LABEL_RE = /\b(ad|ads|sponsored|promoted|advertisement|paid partnership)\b/;
  // 10. prompts that interrupt: notifications, location, ratings, app installs
  const PROMPT_RE = /\b((?:turn on|allow|enable) (?:push )?notifications|(?:turn on|allow|enable) location|rate (?:us|the app|your experience)|(?:install|download|get) (?:the |our )?app)\b/;
  // 11. consent lines with two or more negations ("Uncheck this box if you do not want…")
  const NEG_RE = /\b(not|no|don't|do not|never|uncheck|untick|unsubscribe|unselect|opt[- ]out|without|neither|nor)\b/g;
  const CONSENT_WORDS_RE = /\b(email|sms|whatsapp|updates|offers|newsletter|marketing|share|receive|send|contact|calls?)\b/;

  const DEADLINE_RE = /\b(\d{1,2} (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|ist|till|until|on \d{1,2}(?:st|nd|rd|th)?)\b/;
  /** opts.source: "page" (live page; the engine judges countdowns by reloading) or "screenshot". */
  function textFindings(text, opts = {}) {
    const shot = opts.source === "screenshot";
    const out = [];
    const all = lines(text);
    const seen = new Set();
    const add = (f, key = f.evidence) => { const k = f.pattern + "|" + f.rule + "|" + String(key).toLowerCase().replace(/[^a-z0-9₹]+/g, ""); if (!seen.has(k)) { seen.add(k); out.push(f); } };

    const stock = [];
    for (const l of all) { const m = STOCK_RE.exec(norm(l)); if (m) stock.push(m[1]); }
    if (stock.length) {
      const uniq = [...new Set(stock)];
      add(F("false_urgency", 0.55, `Stock counter${stock.length > 1 ? `s on ${stock.length} products` : ""}: '${uniq.slice(0, 3).join("', '")}'. Low-stock claims are false urgency when they are not true; Zhapto cannot see the stock, so check whether the number ever changes.`, "checklist.stock_counter"));
    }
    for (const l of all) {
      const t = norm(l);
      let m;
      if (shot && (m = CLOCK_RE.exec(t)) && !DEADLINE_RE.test(t)) add(F("false_urgency", 0.55, `Sale clock: '${m[1].trim()}'. Reload later: a clock that restarts is false urgency.`, "checklist.sale_clock"));
      if ((m = SOCIAL_RE.exec(t))) add(F("false_urgency", 0.5, `Unverifiable popularity claim: '${m[1].trim()}'`, "checklist.social_proof"));
      if ((m = FORCED_RE.exec(t))) add(F("forced_action", 0.75, `Unrelated action demanded to proceed: '${m[1]}'`, "checklist.forced_text"));
      if ((m = PROMO_RE.exec(t)) && !AD_LABEL_RE.test(t)) add(F("disguised_advertisement", 0.5, `Promotion for a financial product with no 'Ad' or 'Sponsored' label: '${clip(tidy(l), 80)}'. If it is a paid placement, the CCPA requires it to be labelled.`, "checklist.unlabelled_promo"), m[1]);
      if (CONSENT_WORDS_RE.test(t) && t.length < 200) {
        const negs = t.match(NEG_RE) || [];
        if (negs.length >= 2 && /\b(uncheck|untick|opt[- ]out|do not|don't)\b/.test(t)) add(F("trick_question", 0.6, `Consent wording with ${negs.length} negations: '${clip(l.trim(), 120)}'`, "checklist.double_negative"));
      }
    }
    return out;
  }

  /** Prompts and promotions that repeat across screens (several screenshots, or page views in one session). */
  function repeatFindings(screens) {
    if (!screens || screens.length < 2) return [];
    const where = new Map();
    screens.forEach((s, i) => {
      for (const l of lines(s.text)) {
        const t = norm(l);
        if (t.length < 8 || t.length > 90) continue;
        if (!(PROMPT_RE.test(t) || PROMO_RE.test(t))) continue;
        const hit = PROMPT_RE.exec(t) || PROMO_RE.exec(t);
        const k = (hit ? hit[1] : t).replace(/[^a-z ]/g, "").trim();
        if (!where.has(k)) where.set(k, { line: tidy(l), screens: new Set() });
        where.get(k).screens.add(i);
      }
    });
    const out = [];
    for (const { line, screens: on } of where.values()) {
      if (on.size >= 2) out.push(F("nagging", on.size >= 3 ? 0.72 : 0.6, `The same prompt appears on ${on.size} of ${screens.length} screens: '${clip(line, 80)}'`, "checklist.repeated_prompt"));
    }
    return out;
  }

  /** One prompt on one screen is not nagging yet, but it is worth noting so repeats can be counted. */
  function promptFindings(text) {
    const out = [];
    for (const l of lines(text)) {
      const m = PROMPT_RE.exec(norm(l));
      if (m) { out.push(F("nagging", 0.4, `Interrupting prompt: '${clip(l.trim(), 80)}'. It is nagging if it keeps coming back after you say no.`, "checklist.prompt")); break; }
    }
    return out;
  }

  // 6. from OCR line boxes: a "Not now" printed far smaller than the "Allow" next to it
  const ACCEPT_RE = /^(yes|add|accept|allow|enable|continue|proceed|get|join|upgrade|subscribe|buy|book|claim|turn on|protect|keep|i want)\b/;
  const DECLINE_RE = /^(no|skip|not now|decline|maybe later|later|no thanks|continue without|i'll pass|don't allow|dismiss|remind me later)\b/;
  function sizeFindings(screens) {
    const out = [];
    for (const s of screens || []) {
      const ls = (s.lines || []).filter((l) => l.h > 0 && l.text && l.text.trim().length <= 60);
      for (const d of ls) {
        const dt = norm(d.text);
        if (!DECLINE_RE.test(dt)) continue;
        const near = ls.filter((a) => a !== d && ACCEPT_RE.test(norm(a.text)) && Math.abs(a.y - d.y) < 6 * Math.max(a.h, d.h));
        const a = near.sort((x, y) => Math.abs(x.y - d.y) - Math.abs(y.y - d.y))[0];
        if (a && d.h < 0.6 * a.h) {
          out.push(F("interface_interference", 0.62, `'${clip(d.text.trim(), 40)}' is printed at ${Math.round(d.h)}px next to '${clip(a.text.trim(), 40)}' at ${Math.round(a.h)}px: the way out is made hard to see.`, "checklist.small_decline"));
          break;
        }
      }
    }
    return out;
  }

  // ------------------------------------------------------------------ the 13 rows
  const CHECKED = {
    page: {
      false_urgency: "Countdowns (reloaded to see if they restart), stock counters and popularity claims",
      basket_sneaking: "Ticked boxes and selected options that cost money, and add-ons that are in the bill",
      confirm_shaming: "Wording of every decline button and link",
      forced_action: "Required boxes for marketing or data sharing, and 'install the app to continue' blocks",
      subscription_trap: "Free trials that ask for a mandate, and cancellation that needs email or a call",
      interface_interference: "Size, font and contrast of each 'No' against the 'Yes' next to it",
      bait_and_switch: "Notices that swap the item or plan you chose",
      drip_pricing: "Bill on this page against the last product page you opened",
      disguised_advertisement: "Ad markers in the page code without an 'Ad' or 'Sponsored' label, and unlabelled card or loan promotions",
      nagging: "Pop-ups that come back in this session, and repeated prompts",
      trick_question: "Consent boxes worded with double negatives",
      saas_billing: "Trials that turn into recurring charges with no reminder promised",
      rogue_malware: "Scareware messages and links to app files outside the app stores",
    },
    screenshot: {
      false_urgency: "Stock counters, sale clocks and popularity claims in the text",
      basket_sneaking: "Add-ons in the bill (a picture cannot show who ticked them)",
      confirm_shaming: "Wording of decline buttons and links",
      forced_action: "'Install the app to continue' and similar blocks",
      subscription_trap: "Trials that ask for a mandate, and hard cancellation",
      interface_interference: "Text size of each 'No' against the 'Yes' near it",
      bait_and_switch: "Notices that swap the item or plan you chose",
      drip_pricing: "Fees in the bill against the product-page screenshot",
      disguised_advertisement: "Card, loan and insurance promotions without an 'Ad' label",
      nagging: "The same prompt or promotion on more than one screenshot",
      trick_question: "Consent lines worded with double negatives",
      saas_billing: "Trials that turn into recurring charges with no reminder promised",
      rogue_malware: "Scareware messages in the text",
    },
  };
  const LIMITS = {
    screenshot: {
      basket_sneaking: "A screenshot cannot show which boxes were ticked for you.",
      interface_interference: "Colours and contrast cannot be measured from OCR; only text size is compared.",
      disguised_advertisement: "Hidden ad markers live in the page code; use the extension on a computer for those.",
      rogue_malware: "Links cannot be followed from a picture.",
      nagging: "Add screenshots from different moments to see if a prompt repeats.",
    },
    page: {},
  };

  /** 13 rows, in Annexure order. ctx: { source: "page" | "screenshot", billSeen, productSeen, billUnreadable, adBlocker } */
  function build(findings, ctx = {}) {
    const source = ctx.source === "screenshot" ? "screenshot" : "page";
    const byPattern = new Map();
    for (const f of findings || []) {
      if (!byPattern.has(f.pattern)) byPattern.set(f.pattern, []);
      byPattern.get(f.pattern).push(f);
    }
    return Object.entries(E.PATTERNS).sort((a, b) => a[1].no - b[1].no).map(([key, p]) => {
      const fs = (byPattern.get(key) || []).sort((a, b) => b.confidence - a.confidence);
      let status = fs.some((f) => f.confirmed) ? "found" : fs.length ? "check" : "clear";
      let note = LIMITS[source][key] || null;
      if (key === "disguised_advertisement" && ctx.adBlocker) note = "An ad blocker is on in this browser. Sponsored listings it hides cannot be checked, so this row may miss them.";
      if (key === "drip_pricing" && status === "clear") {
        if (ctx.billSeen && ctx.billUnreadable) { status = "not_read"; note = "The bill did not add up as read, so fees could not be checked. Correct the amounts above, or add a clearer screenshot."; }
        else if (!ctx.billSeen) { status = "not_read"; note = source === "page" ? "No bill on this page yet; it is checked at the cart." : "No bill in these screenshots; add the cart or payment screen."; }
        else if (!ctx.productSeen) { status = "not_read"; note = source === "page" ? "Open the product page first, then the cart, to check which fees it showed." : "Add a product-page screenshot to check which fees it showed."; }
      }
      return {
        pattern: key, annexure: p.no, name: p.name, status,
        evidence: fs.map((f) => ({ text: f.evidence, confirmed: !!f.confirmed, rule: f.rule })),
        checked: CHECKED[source][key], limit: note,
      };
    });
  }

  const STATUS_TEXT = { found: "Found", check: "Check this", clear: "Not seen", not_read: "Not checked yet" };

  const api = { textFindings, repeatFindings, promptFindings, sizeFindings, build, STATUS_TEXT };
  root.ZhaptoChecklist = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
