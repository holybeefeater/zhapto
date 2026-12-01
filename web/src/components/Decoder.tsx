"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** The signature illusion. The hidden fees are printed in stripes half a period out of phase with the
 *  field, so they nearly vanish. Under the decoder bar the field's gaps fill in, the phases cancel and
 *  the fees read as light lines on black. Real moiré, not a fade. Numbers are the audited ZipKart flow. */
const HIDDEN = [
  { label: "Handling fee", amount: "₹11", top: 34 },
  { label: "Small cart fee", amount: "₹25", top: 44 },
  { label: "Rain fee", amount: "₹20", top: 54 },
  { label: "ZipPass, ticked for you", amount: "₹29", top: 64 },
];

export function Decoder() {
  const stage = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(0); // decoder left edge, % of stage
  const [all, setAll] = useState(false);
  const [w, setW] = useState(0);
  const touched = useRef(false);
  const drag = useRef(false);
  const WIDTH = 34;

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setPos(33); return () => ro.disconnect(); }
    let raf = 0;
    const t0 = performance.now() + 500;
    const tick = (t: number) => {
      if (touched.current) return;
      const k = Math.max(0, Math.min(1, (t - t0) / 2600));
      const e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      setPos(-WIDTH + e * (WIDTH + 33)); // sweeps in from the left and rests over the fees
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  const move = useCallback((clientX: number) => {
    const r = stage.current?.getBoundingClientRect();
    if (!r) return;
    touched.current = true;
    setPos(Math.max(-WIDTH / 2, Math.min(100 - WIDTH / 2, ((clientX - r.left) / r.width) * 100 - WIDTH / 2)));
  }, []);

  const left = all ? 0 : pos;
  const width = all ? 100 : WIDTH;
  // Whole pixels, and the 3px border subtracted, so the decoder's bars sit exactly on the field's period.
  const px = Math.round((left / 100) * w);
  const wpx = Math.round((width / 100) * w);

  return (
    <div className="plate" data-enter="3">
      <div
        ref={stage}
        className="plate__stage"
        role="img"
        aria-label="A ₹170 product, and the fees hidden in its checkout: handling fee ₹11, small cart fee ₹25, rain fee ₹20, a ZipPass ticked for you ₹29. To pay ₹255."
        onPointerMove={(e) => { if (e.pointerType === "mouse" || drag.current) move(e.clientX); }}
        onPointerDown={(e) => { drag.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); move(e.clientX); }}
        onPointerUp={() => (drag.current = false)}
        onPointerCancel={() => (drag.current = false)}
      >
        <div className="plate__bait" aria-hidden="true">
          <span>Dark Chocolate 70%<small>what the product card shows</small></span><span>₹170</span>
        </div>
        <div className="plate__code" aria-hidden="true">
          {HIDDEN.map((h) => (
            <div key={h.label} className="plate__line" style={{ top: `${h.top}%` }}><span>{h.label}</span><span>{h.amount}</span></div>
          ))}
          <div className="plate__line plate__line--total" style={{ top: "78%" }}><span>To pay</span><span>₹255</span></div>
        </div>
        <div className="plate__decoder" aria-hidden="true"
          style={w ? { left: px, width: wpx, backgroundPosition: `${-px - 3}px 0` } : { left: `${left}%`, width: `${width}%` }} />
      </div>
      <div className="plate__controls">
        <button className="toggle" aria-pressed={all} onClick={() => { touched.current = true; setAll((v) => !v); }}>
          {all ? "Hide the fees" : "Show everything"}
        </button>
        <label htmlFor="decoder" className="small">Decoder</label>
        <input id="decoder" type="range" min={-17} max={83} value={Math.round(pos)} onChange={(e) => { touched.current = true; setAll(false); setPos(Number(e.target.value)); }} />
      </div>
    </div>
  );
}
