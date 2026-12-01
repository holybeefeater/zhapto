"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** The ZipKart replica cart, drawn twice: the skin a shopper sees and the x-ray that shows its bones.
 *  Every number here is the audited flow (runs/zipkart-*): ₹170 shown, ₹255 payable. */
function Tick() {
  return (
    <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
      <path d="M2.5 6.2l2.2 2.2 4.8-4.9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Cart({ xray }: { xray: boolean }) {
  return (
    <div className={`cart ${xray ? "cart--xray" : "cart--skin"}`} aria-hidden="true">
      <div className="cart__bar">
        <span>ZipKart · Cart</span>
        <small>Delivery in 10 mins</small>
      </div>
      <div className="cart__card">
        <div className="cart__row"><span>Dark Chocolate 70% 100g × 1</span><span className="num">₹170</span></div>
      </div>
      <div className="cart__card">
        <div className="cart__check bone bone--sneak"><span className="cart__box"><Tick /></span>Add ZipPass (1 month) ₹29</div>
        <div className="cart__tags"><span className="tag tag--riso">Pre-ticked · Basket sneaking 2</span></div>
        <div className="cart__yes">Yes, keep ZipPass</div>
        <div className="cart__no">No, I like paying full delivery fees</div>
        <div className="cart__tags">
          <span className="tag tag--riso">Confirm shaming 3</span>
          <span className="tag tag--beam">Decline is 24× smaller · Interference 6</span>
        </div>
      </div>
      <div className="cart__card">
        <div className="cart__row"><span>Item total</span><span className="num">₹170</span></div>
        <div className="cart__row"><span>Delivery fee</span><span className="num">FREE</span></div>
        <div className="cart__row bone bone--fee"><span>Handling fee</span><span className="num">₹11</span></div>
        <div className="cart__row bone bone--fee"><span>Small cart fee</span><span className="num">₹25</span></div>
        <div className="cart__row bone bone--fee"><span>Rain fee</span><span className="num">₹20</span></div>
        <div className="cart__row bone bone--sneak"><span>ZipPass (1 month)</span><span className="num">₹29</span></div>
        <div className="cart__row cart__row--total"><span>To pay</span><span className="num">₹255</span></div>
        <div className="cart__tags"><span className="tag tag--marker">Shown ₹170 · billed ₹255 · Drip pricing 8</span></div>
      </div>
      <div className="cart__cta">Proceed to payment</div>
    </div>
  );
}

const REST = 62;

export function XrayViewer() {
  const stage = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(0);
  const [on, setOn] = useState(true);
  const dragging = useRef(false);
  const touched = useRef(false);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) { setPos(REST); return; }
    let raf = 0;
    const t0 = performance.now();
    const dur = 1900;
    const tick = (t: number) => {
      if (touched.current) return;
      const k = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(2, -10 * k); // exponential ease-out
      setPos(REST * e);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    const start = setTimeout(() => (raf = requestAnimationFrame(tick)), 450);
    return () => { clearTimeout(start); cancelAnimationFrame(raf); };
  }, []);

  const fromEvent = useCallback((clientX: number) => {
    const r = stage.current?.getBoundingClientRect();
    if (!r) return;
    touched.current = true;
    setOn(true);
    setPos(Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)));
  }, []);

  return (
    <div className="viewer" data-enter="3">
      <div className="viewer__box">
        <div
          ref={stage}
          className="viewer__stage"
          style={{ ["--pos" as string]: `${on ? pos : 0}%` }}
          role="img"
          aria-label="A quick-commerce cart under the Zhapto x-ray. It flags a pre-ticked ₹29 pass, a shaming decline link, three fees that appear only at checkout, and a bill of ₹255 for an item shown at ₹170."
          onPointerMove={(e) => { if (e.pointerType === "mouse" || dragging.current) fromEvent(e.clientX); }}
          onPointerDown={(e) => { dragging.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); fromEvent(e.clientX); }}
          onPointerUp={() => (dragging.current = false)}
          onPointerCancel={() => (dragging.current = false)}
        >
          <div className="viewer__layer"><Cart xray={false} /></div>
          <div className="viewer__layer viewer__xray"><Cart xray /></div>
          <div className="viewer__beam" aria-hidden="true" />
        </div>
      </div>
      <div className="viewer__controls">
        <button className="toggle" aria-pressed={on} onClick={() => { touched.current = true; setOn((v) => !v); if (!on && pos < 5) setPos(100); }}>
          X-ray {on ? "on" : "off"}
        </button>
        <label htmlFor="beam" className="small">Scanner</label>
        <input id="beam" type="range" min={0} max={100} value={Math.round(on ? pos : 0)}
          onChange={(e) => { touched.current = true; setOn(true); setPos(Number(e.target.value)); }} />
      </div>
    </div>
  );
}
