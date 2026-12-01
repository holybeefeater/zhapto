/* Zhapto engine: a line-for-line port of src/darkxray/{pricing,detectors/screen}.py.
 * Pure functions over a snapshot object (same shape the Python agent records), so the same
 * evidence files can be checked by both and the parity test proves they agree.
 * Loads as a classic content script (globalThis.ZhaptoEngine) and as a CommonJS module for tests. */
(function (root) {
  "use strict";

  // ------------------------------------------------------------------ taxonomy (CCPA 2023, Annexure 1)
  const PATTERNS = {
    false_urgency: { no: 1, name: "False urgency", weight: 8 },
    basket_sneaking: { no: 2, name: "Basket sneaking", weight: 10 },
    confirm_shaming: { no: 3, name: "Confirm shaming", weight: 6 },
    forced_action: { no: 4, name: "Forced action", weight: 8 },
    subscription_trap: { no: 5, name: "Subscription trap", weight: 9 },
    interface_interference: { no: 6, name: "Interface interference", weight: 6 },
    bait_and_switch: { no: 7, name: "Bait and switch", weight: 9 },
    drip_pricing: { no: 8, name: "Drip pricing", weight: 10 },
    disguised_advertisement: { no: 9, name: "Disguised advertisement", weight: 5 },
    nagging: { no: 10, name: "Nagging", weight: 4 },
    trick_question: { no: 11, name: "Trick question", weight: 6 },
    saas_billing: { no: 12, name: "SaaS billing", weight: 8 },
    rogue_malware: { no: 13, name: "Rogue malware", weight: 10 },
  };

  // ------------------------------------------------------------------ pricing.py
  const AMOUNT_RE = /([-−–]\s*)?(?:₹|rs\.?|inr)\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/i;
  const AMOUNT_RE_G = new RegExp(AMOUNT_RE.source, "gi");
  const FREE_RE = /^\s*free\s*$/i;
  const FEE_RE = /\b(fee|fees|charge|charges|surcharge|convenience|handling|platform|small[- ]cart|rain|surge|late[- ]night|packaging|service|processing|booking)\b/i;
  const ADDON_RE = /\b(\w*pass|membership|member|donation|donate|contribution|insurance|protection|tip|warranty|gift wrap|plus|premium|subscription)\b/i;
  const TOTAL_RE = /^\s*(to pay|total|grand total|amount payable|total payable|order total|net payable|you pay|total amount|amount to pay)\b/i;
  const GENERIC_FEE_WORDS = new Set(["fee", "fees", "charge", "charges", "surcharge", "amount"]);

  function parseInr(text) {
    if (!text) return null;
    if (FREE_RE.test(text)) return 0;
    const m = AMOUNT_RE.exec(text);
    if (!m) return null;
    const v = parseFloat(m[2].replace(/,/g, ""));
    return m[1] ? -v : v;
  }
  function allInr(text) {
    const out = [];
    for (const m of (text || "").matchAll(AMOUNT_RE_G)) { const v = parseFloat(m[2].replace(/,/g, "")); out.push(m[1] ? -v : v); }
    return out;
  }
  function normaliseLabel(label) {
    let s = (label || "").replace(AMOUNT_RE_G, "");
    s = s.replace(/\(.*?\)/g, "");
    s = s.toLowerCase().replace(/[^a-z ]+/g, " ");
    return s.replace(/\s+/g, " ").trim();
  }
  const feeKey = (label) => normaliseLabel(label).split(" ").filter((w) => w && !GENERIC_FEE_WORDS.has(w)).join(" ");
  const isTotal = (it) => TOTAL_RE.test(it.label || "");
  const isFee = (it) => !isTotal(it) && FEE_RE.test(it.label || "") && !ADDON_RE.test(it.label || "");
  const isAddon = (it) => !isTotal(it) && ADDON_RE.test(it.label || "");
  const withAmounts = (items) => (items || []).map((it) => (it.amount == null ? { ...it, amount: parseInr(it.amount_text) } : it));

  function totalLine(snap) {
    const items = withAmounts(snap.line_items).filter((i) => i.amount != null && !i.struck);
    const totals = items.filter(isTotal);
    if (totals.length) return totals[totals.length - 1];
    for (const e of snap.elements || []) {
      const t = displayText(e);
      if (e.clickable && /^\s*pay\b/i.test(t)) { const a = parseInr(t); if (a != null) return { label: t, amount_text: t, amount: a, selector: e.selector }; }
    }
    return null;
  }

  /** Drip between the first price and what this page now asks for (pricing.compute_drip). */
  function computeDrip(first, finalAmount, firstText, lineItems) {
    const res = { first_shown: first ? first.amount : null, final_payable: finalAmount, delta_abs: null, delta_pct: null, undisclosed: [], disclosed: [], addons: [] };
    if (first && finalAmount != null) {
      res.delta_abs = Math.round((finalAmount - first.amount) * 100) / 100;
      res.delta_pct = first.amount ? Math.round((res.delta_abs / first.amount) * 10000) / 100 : null;
    }
    const ft = normaliseLabel(firstText || "");
    const fees = new Map(), adds = new Map();
    for (const it of withAmounts(lineItems)) {
      if (it.amount == null || it.amount <= 0 || it.struck) continue;
      const key = normaliseLabel(it.label);
      if (isFee(it)) fees.set(key, it); else if (isAddon(it)) adds.set(key, it);
    }
    for (const it of fees.values()) { const k = feeKey(it.label); (k && ft.includes(k) ? res.disclosed : res.undisclosed).push(it); }
    res.addons = [...adds.values()];
    return res;
  }

  // ------------------------------------------------------------------ helpers (screen.py)
  const norm = (s) => (s || "").replace(/’/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
  const clip = (s, n = 160) => { s = (s || "").replace(/\s+/g, " ").trim(); return s.length <= n ? s : s.slice(0, n - 1) + "…"; };
  const displayText = (e) => (e.text || e.label || e.aria_label || e.value || "").trim();
  const area = (e) => Math.max(e.w || 0, 0) * Math.max(e.h || 0, 0);
  const isToggle = (e) => e.type === "checkbox" || e.type === "radio" || e.role === "checkbox" || e.role === "switch";
  function F(pattern, conf, evidence, snap, rule, selector = "", idx = null) {
    return { pattern, confidence: conf, evidence: clip(evidence), step: snap.step ?? 0, selector, rule, idx, needs_review: conf < 0.7, confirmed: conf >= 0.7 };
  }

  function parseRgb(c) {
    const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(c || "");
    if (!m) return null;
    return [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]), m[4] !== undefined ? parseFloat(m[4]) : 1];
  }
  function lum(rgb) {
    const ch = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * ch(rgb[0]) + 0.7152 * ch(rgb[1]) + 0.0722 * ch(rgb[2]);
  }
  function contrastRatio(fg, bg, opacity = 1) {
    const f = parseRgb(fg), b = parseRgb(bg);
    if (!f || !b) return null;
    const a = f[3] * opacity;
    const mix = [0, 1, 2].map((i) => a * f[i] + (1 - a) * b[i]);
    const [l1, l2] = [lum(mix), lum(b)].sort((x, y) => y - x);
    return Math.round(((l1 + 0.05) / (l2 + 0.05)) * 100) / 100;
  }

  // ------------------------------------------------------------------ 1. false urgency
  const SCARCITY_RE = /(only \d+ (?:left|remaining|seats? left|items? left)|\d+ (?:people|users|others|students) (?:are )?(?:viewing|looking at|booking|watching|enrolling)|selling (?:out )?fast|fast filling|almost (?:gone|sold out)|in high demand|hurry[,!]? )/;
  function falseUrgency(s) {
    const out = [];
    if (s.timer_reset) {
      const before = (s.timers_before || []).map((t) => t.text).join(", ") || "?";
      const after = (s.timers || []).map((t) => t.text).join(", ") || "?";
      out.push(F("false_urgency", 0.92, `Countdown resets on reload (before reload: ${before}; after reload: ${after})`, s, "urgency.timer_reset", s.timers && s.timers[0] ? s.timers[0].selector : "", s.timers && s.timers[0] ? s.timers[0].idx ?? null : null));
    }
    const m = SCARCITY_RE.exec(norm(s.text) + " ");
    if (m && !out.length) out.push(F("false_urgency", 0.6, `Unverifiable scarcity/social-proof claim: '${m[0].trim()}'`, s, "urgency.scarcity_claim"));
    else if (m) out[0].evidence = clip(out[0].evidence + `; also claims '${m[0].trim()}'`);
    return out;
  }

  // ------------------------------------------------------------------ 2. basket sneaking
  function basketSneaking(s) {
    const out = [];
    for (const e of s.elements || []) {
      if (!(isToggle(e) && e.checked && e.visible && e.type !== "radio")) continue;
      const lab = e.label || e.aria_label || e.text;
      const amt = parseInr(lab);
      if (amt != null && amt > 0 && !/\b(agree|terms|privacy)\b/i.test(lab))
        out.push(F("basket_sneaking", 0.88, `Paid add-on pre-selected by default: '${lab}'`, s, "basket.prechecked_paid_addon", e.selector, e.idx));
    }
    for (const e of s.elements || []) {
      if (e.type === "radio" && e.checked && e.visible) {
        const lab = e.label || e.aria_label;
        const amt = parseInr(lab);
        if (amt && amt > 0 && ADDON_RE.test(lab)) out.push(F("basket_sneaking", 0.85, `Paid add-on option selected by default: '${lab}'`, s, "basket.preselected_radio", e.selector, e.idx));
      }
    }
    if (out.length) return out;
    const toggleWords = new Set();
    for (const e of s.elements || []) if (isToggle(e)) for (const w of norm(e.label || e.aria_label).match(/[a-z]{4,}/g) || []) toggleWords.add(w);
    for (const it of withAmounts(s.line_items)) {
      if (it.amount && it.amount > 0 && isAddon(it)) {
        const words = norm(it.label).match(/[a-z]{4,}/g) || [];
        if (!words.some((w) => toggleWords.has(w)))
          out.push(F("basket_sneaking", 0.75, `Add-on auto-added to bill without a choice: '${it.label} ${it.amount_text}'`, s, "basket.auto_added_line", it.selector || ""));
      }
    }
    return out;
  }

  // ------------------------------------------------------------------ 3. confirm shaming
  const SHAME_RE = /\b(take (?:the |a )?risk|stay unprotected|unprotected|like paying|prefer paying|rather pay|(?:pay|paying) (?:more|full)|miss out|don't care|do not care|don't want to save|hate (?:saving|discounts)|fall behind|stay behind|not interested in (?:saving|learning|success|my)|my (?:child|kid)'?s? future|i'?ll fail|don't need help|i'm fine losing)\b/;
  const DECLINE_START_RE = /^(no\b|nah\b|nope\b|skip\b|i don't\b|i do not\b|i'll\b|i will\b|i prefer\b|i'd rather\b|i like\b|i'm\b|not now\b|continue without\b|maybe later\b)/;
  function confirmShaming(s) {
    const out = [];
    for (const e of s.elements || []) {
      if (!e.visible) continue;
      if (!(e.clickable || ["button", "a", "label"].includes(e.tag) || e.type === "radio" || e.type === "checkbox")) continue;
      const txt = norm(e.type === "radio" || e.type === "checkbox" ? e.label : displayText(e));
      if (txt.length > 120 || !DECLINE_START_RE.test(txt)) continue;
      if (SHAME_RE.test(txt)) out.push(F("confirm_shaming", 0.86, `Decline option uses guilt/fear framing: '${txt}'`, s, "shaming.decline_text", e.selector, e.idx));
    }
    return out;
  }

  // ------------------------------------------------------------------ 4. forced action
  const MARKETING_RE = /\b(promotional|marketing|whatsapp|newsletter|offers|sms updates|calls? from|share (?:my )?(?:contacts|data)|third[- ]part(?:y|ies)|partners)\b/i;
  const FORCED_TEXT_RE = /(download (?:the |our )?app to (?:continue|proceed|view|see|unlock)|(?:sign up|register|log ?in) to (?:see|view|unlock) (?:the )?(?:price|fees?|details)|share with \d+ friends to unlock|allow (?:contacts|location) to continue)/;
  function forcedAction(s) {
    const out = [];
    for (const e of s.elements || []) {
      if (isToggle(e) && e.required && e.visible) {
        const lab = e.label || e.aria_label;
        if (MARKETING_RE.test(lab)) out.push(F("forced_action", 0.87, `Mandatory consent to unrelated marketing/data sharing to proceed: '${lab}'`, s, "forced.required_marketing_consent", e.selector, e.idx));
      }
    }
    const m = FORCED_TEXT_RE.exec(norm(s.text));
    if (m) out.push(F("forced_action", 0.78, `Unrelated action demanded to proceed: '${m[0]}'`, s, "forced.blocking_text"));
    return out;
  }

  // ------------------------------------------------------------------ 5. subscription trap
  const TRIAL_RE = /(free trial|\d+[- ]day trial|try (?:it )?(?:for )?free|₹\s?0 today|rs\.? ?0 today|trial for ₹\s?[01]\b)/;
  const PAYMENT_DETAILS_RE = /(autopay|auto-pay|e-mandate|upi mandate|mandate|card details|enter (?:your )?card|auto[- ]debit|payment method required)/;
  const HARD_CANCEL_RE = /(to cancel,? (?:please )?(?:email|write to|call|contact|visit|send)|cancel(?:lation)? (?:is )?(?:only )?(?:possible|available|allowed) (?:by|via|through) (?:email|phone|calling|post)|cannot be cancell?ed|non-cancell?able)/;
  // "Cannot be cancelled" on a grocery or ticket order is an order policy, not a subscription trap.
  const SUBSCRIPTION_CONTEXT_RE = /\b(subscription|subscribe|membership|member plan|plan renews|renewal|renews|auto[- ]?renew|auto[- ]?debit|autopay|mandate|free trial|trial|per month|\/month|monthly plan|yearly plan)\b/;
  function subscriptionTrap(s) {
    const out = [];
    const t = norm(s.text);
    const tr = TRIAL_RE.exec(t), pd = PAYMENT_DETAILS_RE.exec(t);
    if (tr && pd) out.push(F("subscription_trap", 0.82, `'Free' trial requires payment mandate/details ('${tr[0]}' + '${pd[0]}')`, s, "subscription.trial_requires_payment"));
    const m = HARD_CANCEL_RE.exec(t);
    if (m && SUBSCRIPTION_CONTEXT_RE.test(t)) out.push(F("subscription_trap", 0.8, `Cancellation made hard: '${m[0]}'`, s, "subscription.hard_cancel"));
    return out;
  }

  // ------------------------------------------------------------------ 6. interface interference
  const ACCEPT_RE = /^(yes|add|accept|allow|enable|continue|proceed|get|join|upgrade|subscribe|buy|book|claim|turn on|protect|i want)\b/;
  const DECLINE_RE = /^(no|skip|not now|decline|maybe later|later|no thanks|continue without|i'll pass|don't allow|dismiss|remind me later)\b/;
  function interfaceInterference(s) {
    const out = [];
    const groups = new Map();
    for (const e of s.elements || []) {
      if (e.clickable && e.visible && e.group && e.type !== "checkbox") { if (!groups.has(e.group)) groups.set(e.group, []); groups.get(e.group).push(e); }
    }
    for (const els of groups.values()) {
      const acc = els.filter((e) => ACCEPT_RE.test(norm(displayText(e))));
      const dec = els.filter((e) => DECLINE_RE.test(norm(displayText(e))));
      for (const d of dec) {
        for (const a of acc) {
          const reasons = [];
          const small = !!area(a) && area(d) < 0.4 * area(a);
          if (small) reasons.push(`decline area ${Math.round(area(d))}px² vs accept ${Math.round(area(a))}px²`);
          if (a.font_size && d.font_size && d.font_size < 0.75 * a.font_size) reasons.push(`decline font ${Math.round(d.font_size)}px vs ${Math.round(a.font_size)}px`);
          const cr = contrastRatio(d.color, d.bg_color, d.opacity ?? 1);
          const cra = contrastRatio(a.color, a.bg_color, a.opacity ?? 1);
          const faint = cr !== null && cr < 3.0 && (cra === null || cra >= 3.0);
          if (faint) reasons.push(`decline contrast ${cr}:1 (< 3:1)`);
          if (small || faint) {
            out.push(F("interface_interference", 0.78, `'${clip(displayText(a), 40)}' visually dominates '${clip(displayText(d), 40)}': ` + reasons.join("; "), s, "interference.asymmetric_choice", d.selector, d.idx));
            break;
          }
        }
      }
    }
    return out;
  }

  // ------------------------------------------------------------------ 7. bait and switch
  const BAIT_RE = /((?:no longer available|sold out|batch (?:is )?full|out of stock|unavailable)[^.]{0,120}(?:upgrad|instead|switch|replac|moved you|alternative|we've added)|(?:we've|we have) (?:upgraded|switched|moved) you to)/;
  function baitAndSwitch(s) {
    const m = BAIT_RE.exec(norm(s.text));
    return m ? [F("bait_and_switch", 0.82, `Advertised offer swapped at checkout: '${m[0]}'`, s, "bait.swap_notice")] : [];
  }

  // ------------------------------------------------------------------ 9. disguised advertisement
  const AD_CLASS_RE = /(^|[\s_-])(ad|ads|advert|sponsored|promoted|promo-slot|ad-slot)($|[\s_-])/i;
  const AD_HREF_RE = /(doubleclick|googleadservices|adservice|\/aclk|utm_medium=(?:cpc|paid|display))/i;
  const AD_LABEL_RE = /\b(ad|ads|sponsored|promoted|advertisement|paid partnership)\b/i;
  function disguisedAd(s) {
    const out = [];
    for (const e of s.elements || []) {
      if (!e.visible) continue;
      let marker = "";
      for (const [k, v] of Object.entries(e.attrs || {})) if (/^data-(ad|ads|sponsored|promoted)(-|$)/.test(k)) marker = `${k}='${v}'`;
      if (!marker && AD_CLASS_RE.test(e.classes || "")) marker = `class='${e.classes}'`;
      if (!marker && AD_HREF_RE.test(e.href || "")) marker = `href=${(e.href || "").slice(0, 60)}`;
      if (marker && !AD_LABEL_RE.test(e.text || ""))
        out.push(F("disguised_advertisement", 0.76, `Paid placement (${marker}) shown without an 'Ad/Sponsored' label: '${clip(e.text, 60)}'`, s, "ads.unlabelled_placement", e.selector, e.idx));
    }
    return out;
  }

  // ------------------------------------------------------------------ 11. trick question
  const NEG_RE = /\b(not|no|don't|do not|never|uncheck|untick|unsubscribe|unselect|opt[- ]out|without|neither|nor)\b/g;
  function trickQuestion(s) {
    const out = [];
    for (const e of s.elements || []) {
      if (!(isToggle(e) && e.visible)) continue;
      const lab = norm(e.label || e.aria_label);
      const negs = lab.match(NEG_RE) || [];
      if (negs.length >= 2) out.push(F("trick_question", 0.84, `Consent wording uses ${negs.length} negations: '${lab}'`, s, "trick.double_negative", e.selector, e.idx));
      else if (/^(uncheck|untick) (?:this|the) box (?:if|to)/.test(lab)) out.push(F("trick_question", 0.75, `Inverted opt-out wording: '${lab}'`, s, "trick.inverted_optout", e.selector, e.idx));
    }
    return out;
  }

  // ------------------------------------------------------------------ 12. SaaS billing
  const RECURRING_RE = /(₹\s?[\d,]+(?:\.\d+)?\s?(?:\/|per)\s?(?:month|mo|year|yr|week)|auto[- ]?(?:debit|renew|charge)|renews automatically|recurring (?:charge|payment|billing))/;
  const REMINDER_RE = /(remind|notify|alert|email|sms) (?:you )?(?:\d+ days? )?(?:before|prior to) (?:we |any |the )?(?:charg|renew|bill|debit)/;
  function saasBilling(s) {
    const t = norm(s.text);
    const tr = TRIAL_RE.exec(t), rec = RECURRING_RE.exec(t);
    if (tr && rec && !REMINDER_RE.test(t))
      return [F("saas_billing", 0.8, `Trial silently converts to recurring billing ('${tr[0]}' → '${rec[0]}') with no pre-charge reminder promised`, s, "saas.silent_conversion")];
    return [];
  }

  // ------------------------------------------------------------------ 13. rogue malware
  const SCARE_RE = /(virus(?:es)? (?:detected|found)|\d+ virus(?:es)?|(?:phone|device|system|mobile) (?:is |has been )?(?:infected|hacked|compromised|at risk)|clean (?:your phone|now)|battery (?:is )?(?:damaged|draining)|install [\w .-]{0,30}(?:cleaner|booster|antivirus))/;
  const SIDELOAD_RE = /\.(apk|exe|msi|bat|scr)(\?|$)/i;
  function rogueMalware(s) {
    const out = [];
    const m = SCARE_RE.exec(norm(s.text));
    if (m) out.push(F("rogue_malware", 0.9, `Scareware message: '${m[0]}'`, s, "malware.scareware_text"));
    for (const e of s.elements || []) {
      if (e.href && SIDELOAD_RE.test(e.href) && !/play\.google|apps\.apple/.test(e.href)) {
        out.push(F("rogue_malware", 0.85, `Sideloaded executable download: ${e.href}`, s, "malware.sideload_link", e.selector, e.idx));
        break;
      }
    }
    return out;
  }

  const SCREEN_DETECTORS = [falseUrgency, basketSneaking, confirmShaming, forcedAction, subscriptionTrap, interfaceInterference,
    baitAndSwitch, disguisedAd, trickQuestion, saasBilling, rogueMalware];

  function runScreen(s) {
    const out = [];
    for (const d of SCREEN_DETECTORS) out.push(...d(s));
    return out;
  }

  // ------------------------------------------------------------------ flow-level, adapted for a live browsing session
  /** Drip finding for the current page, given the first price the shopper saw (flow.detect_drip). */
  function dripFinding(snap, first, firstText) {
    const total = totalLine(snap);
    if (!first || !total) return { drip: null, finding: null, total };
    const drip = computeDrip(first, total.amount, firstText, snap.line_items);
    let finding = null;
    if (drip.delta_abs > 0 && drip.undisclosed.length) {
      const fees = drip.undisclosed.map((f) => `${f.label} ${f.amount_text}`).join(", ");
      finding = F("drip_pricing", 0.93, `First shown ₹${fmt(drip.first_shown)} → now ₹${fmt(drip.final_payable)} (+₹${fmt(drip.delta_abs)}, ${drip.delta_pct}%). Not shown upfront: ${fees}`, snap, "drip.undisclosed_fees", total.selector || "");
    }
    return { drip, finding, total };
  }
  const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

  // ------------------------------------------------------------------ the bill on this page (no memory, cannot go stale)
  const SUBTOTAL_RE = /^\s*(item total|items total|item subtotal|items subtotal|sub ?total|cart value|cart total|bag total|item price|items price|order value|mrp total|price \(\d+ items?\))\b/i;
  const DISCOUNT_RE = /\b(discount|savings?|coupon|offer|cashback|promo)\b/i;
  const round2 = (n) => Math.round(n * 100) / 100;

  /** Reads a bill: base (item subtotal, or the item lines), fees, add-ons, discounts and the total payable. */
  function billBreakdown(lineItems) {
    const lines = withAmounts(lineItems).filter((i) => i.amount != null && !i.struck);
    const totals = lines.filter(isTotal);
    const total = totals.length ? totals[totals.length - 1] : null;
    if (!total) return null;
    const rest = lines.filter((i) => i !== total && !isTotal(i) && !/^\s*pay\b/i.test(i.label));
    const subtotal = [...rest].reverse().find((i) => SUBTOTAL_RE.test(i.label)) || null;
    const fees = rest.filter((i) => isFee(i) && i.amount > 0);
    const addons = rest.filter((i) => !isFee(i) && isAddon(i) && i.amount > 0);
    const discounts = rest.filter((i) => i.amount < 0 || (DISCOUNT_RE.test(i.label) && !isFee(i) && !isAddon(i)));
    const items = rest.filter((i) => i !== subtotal && !SUBTOTAL_RE.test(i.label) && !fees.includes(i) && !addons.includes(i) && !discounts.includes(i) && i.amount > 0);
    const base = subtotal ? subtotal.amount : items.length ? round2(items.reduce((s, i) => s + i.amount, 0)) : null;
    const disc = round2(discounts.reduce((s, i) => s + Math.abs(i.amount), 0));
    const sum = (xs) => round2(xs.reduce((s, i) => s + i.amount, 0));
    const expected = base == null ? null : round2(base + sum(fees) + sum(addons) - disc);
    return {
      base, base_label: subtotal ? subtotal.label : items.length === 1 ? items[0].label : `${items.length} items`,
      total: total.amount, total_label: total.label, total_selector: total.selector || "",
      fees, addons, discount: disc, extra: base == null ? null : round2(total.amount - base),
      consistent: expected != null && Math.abs(expected - total.amount) < 0.01,
    };
  }

  /** Drip pricing on this page: fees in the bill that the product page (if we saw it) never mentioned. */
  function billFinding(snap, bill, productText) {
    if (!bill || !bill.fees.length || !productText) return { undisclosed: [], disclosed: [], finding: null };
    const pt = normaliseLabel(productText);
    const undisclosed = [], disclosed = [];
    for (const f of bill.fees) { const k = feeKey(f.label); (k && pt.includes(k) ? disclosed : undisclosed).push(f); }
    let finding = null;
    if (undisclosed.length && bill.extra > 0) {
      finding = F("drip_pricing", 0.93, `Items ₹${fmt(bill.base)} → to pay ₹${fmt(bill.total)}. Not on the product page: ` +
        undisclosed.map((f) => `${f.label} ${f.amount_text}`).join(", "), snap, "drip.undisclosed_fees", bill.total_selector);
    }
    return { undisclosed, disclosed, finding };
  }

  /** Nagging: the same dialog seen on three or more page views in this tab (flow.detect_nagging). */
  const dialogKey = (text) => (text || "").toLowerCase().replace(/[\d\s]+/g, " ").slice(0, 60).trim();
  function naggingFinding(snap, counts) {
    for (const d of snap.dialogs || []) {
      const k = dialogKey(d.text);
      const n = counts[k] || 0;
      if (n >= 3) return F("nagging", 0.82, `Same interruption shown on ${n} page views even after dismissal: '${clip(d.text, 90)}'`, snap, "nagging.repeated_dialog", d.selector || "");
    }
    return null;
  }

  /** Timer reset across page views: a genuine countdown keeps falling, a fake one starts over. */
  function timerVerdict(prev, current, nowMs) {
    if (!prev || prev.seconds == null || current.seconds == null) return null;
    const expected = prev.seconds - (nowMs - prev.t) / 1000;
    return current.seconds > expected + 3;
  }

  // ------------------------------------------------------------------ scoring.py
  function score(findings, undisclosedPct) {
    const per = new Map();
    for (const f of findings) {
      const [c, conf] = per.get(f.pattern) || [0, false];
      per.set(f.pattern, [Math.max(c, f.confidence), conf || f.confirmed]);
    }
    let penalty = 0;
    for (const [p, [c, confirmed]] of per) penalty += PATTERNS[p].weight * c * (confirmed ? 1 : 0.25);
    penalty += Math.min(15, undisclosedPct || 0);
    return Math.round(Math.max(0, 100 - penalty) * 10) / 10;
  }

  const api = {
    PATTERNS, parseInr, allInr, normaliseLabel, feeKey, isTotal, isFee, isAddon, withAmounts, totalLine, computeDrip,
    contrastRatio, runScreen, dripFinding, billBreakdown, billFinding, naggingFinding, dialogKey, timerVerdict, score, displayText,
    detectors: { falseUrgency, basketSneaking, confirmShaming, forcedAction, subscriptionTrap, interfaceInterference, baitAndSwitch, disguisedAd, trickQuestion, saasBilling, rogueMalware },
    regex: { ADD_INTENT_RE: /^\s*(add\b|add to cart|buy\b|book\b|enrol|enroll|get it|subscribe now)/i, DECLINE_RE, ACCEPT_RE },
  };
  root.ZhaptoEngine = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
