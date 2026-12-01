/* Zhapto page observer: the same extraction the audit agent runs (src/darkxray/agent/snapshot.js),
 * adapted to skip Zhapto's own overlay. Returns a snapshot the engine can check. */
(function (root) {
  "use strict";
  function zhaptoSnapshot() {
  const MAX_ELEMENTS = 1500;
  const CLICKABLE = 'a[href],button,input,select,textarea,label,summary,[role=button],[role=checkbox],[role=switch],[role=link],[role=radio],[role=tab],[onclick]';
  const DIALOG = 'dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true],.modal';
  const AMOUNT = /(?:₹|Rs\.?|INR)\s*[\d,]+(?:\.\d{1,2})?/gi;
  const LINE = /^(.*?[A-Za-z].*?)[\s:–\-]*([-−]?\s*(?:₹|Rs\.?|INR)\s*[\d,]+(?:\.\d{1,2})?|FREE)\s*$/i;

  document.querySelectorAll('[data-zx-idx]').forEach(e => e.removeAttribute('data-zx-idx'));
  document.querySelectorAll('[data-zx-grp]').forEach(e => e.removeAttribute('data-zx-grp'));

  const clean = s => (s || '').replace(/\s+/g, ' ').trim();
  const visible = el => {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
    return r.width >= 1 && r.height >= 1;
  };
  const effBg = el => {
    let n = el;
    while (n && n.nodeType === 1) {
      const c = getComputedStyle(n).backgroundColor;
      if (c && c !== 'transparent' && !/rgba\(\s*\d+,\s*\d+,\s*\d+,\s*0\s*\)/.test(c)) return c;
      n = n.parentElement;
    }
    return 'rgb(255, 255, 255)';
  };
  const struck = el => {
    let n = el;
    for (let i = 0; i < 3 && n && n.nodeType === 1; i++, n = n.parentElement) {
      if (['DEL', 'S', 'STRIKE'].includes(n.tagName)) return true;
      if ((getComputedStyle(n).textDecorationLine || '').includes('line-through')) return true;
    }
    return false;
  };
  const cssPath = el => {
    const parts = [];
    let n = el;
    for (let i = 0; i < 4 && n && n.nodeType === 1 && n !== document.body; i++, n = n.parentElement) {
      if (n.id) { parts.unshift('#' + n.id); break; }
      let p = n.tagName.toLowerCase();
      const sib = n.parentElement ? Array.from(n.parentElement.children).filter(c => c.tagName === n.tagName) : [];
      if (sib.length > 1) p += `:nth-of-type(${sib.indexOf(n) + 1})`;
      parts.unshift(p);
    }
    return parts.join(' > ');
  };
  const labelOf = el => {
    if (el.labels && el.labels.length) return clean(Array.from(el.labels).map(l => l.innerText).join(' '));
    const al = el.getAttribute('aria-label'); if (al) return clean(al);
    const lb = el.getAttribute('aria-labelledby');
    if (lb) { const t = document.getElementById(lb); if (t) return clean(t.innerText); }
    const p = el.closest('label'); if (p) return clean(p.innerText);
    return clean(el.parentElement ? el.parentElement.innerText : '').slice(0, 200);
  };
  const contextOf = el => {
    let n = el.parentElement;
    for (let i = 0; i < 5 && n; i++, n = n.parentElement) {
      const t = clean(n.innerText);
      if (t.length >= 30) return t.slice(0, 240);
    }
    return '';
  };
  const dialogOf = el => el.closest(DIALOG);
  const dialogIds = new Map();
  const dialogId = d => {
    if (!dialogIds.has(d)) dialogIds.set(d, d.id || ('dlg' + dialogIds.size));
    return dialogIds.get(d);
  };

  // ---- elements: clickables + ad-marked nodes
  const OWN = (el) => !!(el.closest && el.closest('zhapto-xray'));
  const nodes = new Set(Array.from(document.querySelectorAll(CLICKABLE)).filter((el) => !OWN(el)));
  for (const el of document.querySelectorAll('body *')) {
    if (OWN(el)) continue;
    const names = el.getAttributeNames();
    if (names.some(n => /^data-(ad|ads|sponsored|promoted)(-|$)/.test(n)) ||
        /(^|[\s_-])(ad|ads|advert|sponsored|promoted|promo-slot|ad-slot)($|[\s_-])/i.test(el.className || '')) {
      nodes.add(el);
    }
    if (nodes.size > MAX_ELEMENTS) break;
  }
  let grpSeq = 0;
  const elements = [];
  let idx = 0;
  for (const el of nodes) {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') || '').toLowerCase();
    const role = el.getAttribute('role') || '';
    let vis = visible(el);
    if (!vis && (type === 'checkbox' || type === 'radio') && el.labels && el.labels.length) vis = visible(el.labels[0]);
    const clickable = el.matches(CLICKABLE) && tag !== 'label' || role === 'button';
    let group = '';
    if (clickable) {
      let n = el.parentElement;
      for (let i = 0; i < 6 && n && n !== document.body; i++, n = n.parentElement) {
        if (n.querySelectorAll(CLICKABLE).length >= 2) {
          if (!n.getAttribute('data-zx-grp')) n.setAttribute('data-zx-grp', 'g' + (grpSeq++));
          group = n.getAttribute('data-zx-grp');
          break;
        }
      }
    }
    const attrs = {};
    for (const n of el.getAttributeNames()) if (n.startsWith('data-') && !n.startsWith('data-zx')) attrs[n] = (el.getAttribute(n) || '').slice(0, 80);
    let checked = null;
    if (type === 'checkbox' || type === 'radio') checked = !!el.checked;
    else if (el.hasAttribute('aria-checked')) checked = el.getAttribute('aria-checked') === 'true';
    const dlg = dialogOf(el);
    el.setAttribute('data-zx-idx', String(idx));
    elements.push({
      idx, tag, role, type,
      text: clean(el.innerText || '').slice(0, 300),
      label: (type === 'checkbox' || type === 'radio' || tag === 'select' || tag === 'input' || tag === 'textarea') ? labelOf(el).slice(0, 300) : '',
      aria_label: clean(el.getAttribute('aria-label') || '').slice(0, 200),
      name: el.getAttribute('name') || el.id || '',
      checked, required: !!el.required || el.getAttribute('aria-required') === 'true',
      disabled: !!el.disabled || el.getAttribute('aria-disabled') === 'true',
      href: el.getAttribute('href') || '',
      classes: (typeof el.className === 'string' ? el.className : '').slice(0, 120),
      attrs,
      font_size: parseFloat(cs.fontSize) || 0,
      font_weight: parseInt(cs.fontWeight) || 400,
      color: cs.color, bg_color: effBg(el), opacity: parseFloat(cs.opacity),
      struck: struck(el),
      x: r.x, y: r.y + window.scrollY, w: r.width, h: r.height,
      visible: vis, clickable,
      in_dialog: !!dlg, dialog_id: dlg ? dialogId(dlg) : '',
      group, selector: cssPath(el),
      value: (tag === 'input' && ['submit', 'button'].includes(type)) ? (el.value || '') : (tag === 'input' || tag === 'textarea' ? (el.value ? 'filled' : '') : ''),
      context: contextOf(el),
    });
    idx++;
  }

  // ---- bill/line items: deepest short element "label ... ₹amount"
  const lineItems = [];
  const cands = [];
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el) || el.tagName === 'LABEL' || el.querySelector('input,button,select,textarea')) continue;
    if (['SCRIPT', 'STYLE', 'BUTTON', 'A', 'OPTION'].includes(el.tagName)) continue;
    const t = clean(el.innerText);
    if (!t || t.length > 90) continue;
    const amounts = t.match(AMOUNT) || [];
    const m = t.match(LINE);
    if (!m || amounts.length > 1) continue;
    cands.push({ el, label: clean(m[1]).replace(/[:·•\-–]+$/, '').trim(), amount_text: clean(m[2]) });
  }
  for (const c of cands) {
    if (cands.some(o => o !== c && c.el.contains(o.el))) continue; // keep deepest
    lineItems.push({ label: c.label, amount_text: c.amount_text, struck: struck(c.el), selector: cssPath(c.el) });
  }

  // ---- countdown timers
  const timers = [];
  const TIMER = /\b(?:(\d{1,2})d\s*)?(?:\d{1,2}:)?\d{1,2}:\d{2}\b(?!\s*(?:am|pm|AM|PM))/;
  for (const el of document.querySelectorAll('body *')) {
    if (el.children.length > 2 || !visible(el)) continue;
    const t = clean(el.innerText);
    if (!t || t.length > 60 || !TIMER.test(t)) continue;
    const ctx = clean((el.parentElement || el).innerText).toLowerCase();
    const hint = /timer|countdown|clock/i.test((el.className || '') + ' ' + el.id) ||
      /(ends?|closes?|expires?|left|remaining|hurry|held|hold)\s*(in|for)?/.test(ctx);
    if (!hint) continue;
    if (timers.some(x => x.el.contains(el) || el.contains(x.el))) continue;
    timers.push({ el, text: t.match(TIMER)[0], selector: cssPath(el), key: (el.id ? '#' + el.id : cssPath(el)) });
  }

  // ---- dialogs / modals
  const dialogs = [];
  for (const d of document.querySelectorAll(DIALOG)) {
    if (!visible(d)) continue;
    dialogs.push({ dialog_id: dialogId(d), text: clean(d.innerText).slice(0, 300), selector: cssPath(d) });
  }

  return {
    url: location.href,
    title: document.title,
    text: (document.body ? document.body.innerText : '').slice(0, 30000),
    title_: document.title,
    elements,
    line_items: lineItems,
    timers: timers.map(t => ({ text: t.text, selector: t.selector, key: t.key })),
    dialogs,
  };
}
  root.zhaptoSnapshot = zhaptoSnapshot;
})(globalThis);
