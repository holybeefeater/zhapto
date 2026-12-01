"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChocolateArt } from "./ProductArt";

/** The signature illusion, drawn as one SVG so every browser renders it the same way.
 *  Outside the decoder the fees are printed in stripes half a period out of phase with the field: they read as
 *  texture, not words. Inside the decoder the field is wiped away and the same lines print solid.
 *  Numbers are the audited replica flow: a ₹170 dark chocolate bar that ends at ₹255. */
const HIDDEN = [
  { label: "Handling fee", amount: "₹11", y: 196 },
  { label: "Small cart fee", amount: "₹25", y: 240 },
  { label: "Rain fee", amount: "₹20", y: 284 },
  { label: "Pass, ticked for you", amount: "₹29", y: 328 },
];
const W = 400, H = 460, DW = 136; // viewBox units; decoder width = 34%

export function Decoder() {
  const stage = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(-DW); // decoder left edge, viewBox units
  const [all, setAll] = useState(false);
  const touched = useRef(false);
  const drag = useRef(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setPos(132); return; }
    let raf = 0;
    const t0 = performance.now() + 500;
    const tick = (t: number) => {
      if (touched.current) return;
      const k = Math.max(0, Math.min(1, (t - t0) / 2600));
      const e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      setPos(-DW + e * (DW + 132)); // sweeps in from the left and rests over the fees
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const move = useCallback((clientX: number) => {
    const r = stage.current?.getBoundingClientRect();
    if (!r) return;
    touched.current = true;
    setAll(false);
    setPos(Math.max(-DW / 2, Math.min(W - DW / 2, ((clientX - r.left) / r.width) * W - DW / 2)));
  }, []);

  const x = all ? 0 : pos;
  const w = all ? W : DW;

  const lines = (solid: boolean) => (
    <>
      {HIDDEN.map((h) => (
        <g key={h.label}>
          <text x={28} y={h.y} className="plate__t">{h.label}</text>
          <text x={W - 28} y={h.y} textAnchor="end" className="plate__t" fill={solid ? "var(--riso)" : undefined}>{h.amount}</text>
        </g>
      ))}
      <text x={28} y={400} className="plate__t plate__t--total">To pay</text>
      <text x={W - 28} y={400} textAnchor="end" className="plate__t plate__t--total" fill={solid ? "var(--riso)" : undefined}>₹255</text>
    </>
  );

  return (
    <div className="plate" data-enter="3">
      <div
        ref={stage}
        className="plate__stage"
        role="img"
        aria-label="A ₹170 dark chocolate bar, and the fees hidden in its checkout: handling fee ₹11, small cart fee ₹25, rain fee ₹20, a pass ticked for you ₹29. To pay ₹255."
        onPointerMove={(e) => { if (e.pointerType === "mouse" || drag.current) move(e.clientX); }}
        onPointerDown={(e) => { drag.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); move(e.clientX); }}
        onPointerUp={() => (drag.current = false)}
        onPointerCancel={() => (drag.current = false)}
      >
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          <defs>
            <pattern id="zx-field" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="2" height="4" fill="var(--ink)" /></pattern>
            <pattern id="zx-camo" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="2" height="4" fill="var(--paper)" /><rect x="2" width="2" height="4" fill="var(--ink)" /></pattern>
            <clipPath id="zx-lens"><rect x={x} y={0} width={w} height={H} /></clipPath>
          </defs>
          {/* the noise: field + fees printed out of phase */}
          <rect width={W} height={H} fill="var(--paper)" />
          <rect width={W} height={H} fill="url(#zx-field)" />
          <g fill="url(#zx-camo)">{lines(false)}</g>
          {/* the decode: inside the lens the field is gone and the fees print solid */}
          <g clipPath="url(#zx-lens)">
            <rect width={W} height={H} fill="var(--paper)" />
            {[176, 220, 264, 308].map((y) => <line key={y} x1={28} x2={W - 28} y1={y + 30} y2={y + 30} stroke="var(--ink)" strokeWidth="1" strokeDasharray="2 3" />)}
            <line x1={28} x2={W - 28} y1={360} y2={360} stroke="var(--ink)" strokeWidth="2" />
            <g fill="var(--ink)">{lines(true)}</g>
          </g>
          {!all && (
            <g>
              <rect x={x} y={0} width={4} height={H} fill="var(--ink)" />
              <rect x={x + w - 4} y={0} width={4} height={H} fill="var(--ink)" />
              <rect x={x + w / 2 - 38} y={H - 30} width={76} height={20} fill="var(--ink)" />
              <text x={x + w / 2} y={H - 16} textAnchor="middle" className="plate__label">DECODER</text>
            </g>
          )}
        </svg>
        <div className="plate__bait" aria-hidden="true">
          <ChocolateArt />
          <span className="plate__bait-name">Dark chocolate 70%<small>100 g bar · price on the card</small></span>
          <span className="plate__bait-price">₹170</span>
        </div>
      </div>
      <div className="plate__controls">
        <button className="toggle" aria-pressed={all} onClick={() => { touched.current = true; setAll((v) => !v); }}>
          {all ? "Hide the fees" : "Show every fee"}
        </button>
        <label htmlFor="decoder" className="small">Decoder</label>
        <input id="decoder" type="range" min={-DW / 2} max={W - DW / 2} value={Math.round(pos)}
          onChange={(e) => { touched.current = true; setAll(false); setPos(Number(e.target.value)); }} />
      </div>
    </div>
  );
}
