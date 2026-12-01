"use client";

import { useEffect, useRef } from "react";

/** Op-art line field: vertical lines that swell around the pointer like a lens and drift in a slow wave.
 *  A canvas, so it stays smooth on phones; it rests completely under reduced motion. */
export function LineField() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, dpr = 1, raf = 0, visible = false;
    const p = { x: -9999, y: -9999, tx: -9999, ty: -9999 };
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(0);
    };
    const draw = (t: number) => {
      ctx.fillStyle = "#f1f1ee"; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#0b0b0c";
      const gap = w < 600 ? 7 : 9;
      const R = Math.min(w, h) * .38;
      for (let x0 = -gap; x0 < w + gap; x0 += gap) {
        ctx.beginPath();
        ctx.lineWidth = 2.2;
        for (let y = 0; y <= h; y += 6) {
          const wave = reduce ? 0 : Math.sin(y / 120 + t / 1800 + x0 / 260) * 6;
          const dx = x0 - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
          const lens = d < R ? (1 - d / R) ** 2 * (dx / (d || 1)) * R * .42 : 0;
          const x = x0 + wave + lens;
          y === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    };
    const loop = (t: number) => {
      p.x += (p.tx - p.x) * .12; p.y += (p.ty - p.y) * .12;
      draw(t);
      if (visible && !reduce) raf = requestAnimationFrame(loop);
    };
    const onMove = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); p.tx = e.clientX - r.left; p.ty = e.clientY - r.top; if (p.x < -999) { p.x = p.tx; p.y = p.ty; } };
    const onLeave = () => { p.tx = -9999; p.ty = -9999; };
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      cancelAnimationFrame(raf);
      if (visible && !reduce) raf = requestAnimationFrame(loop);
    });
    resize();
    io.observe(canvas);
    window.addEventListener("resize", resize);
    canvas.parentElement!.addEventListener("pointermove", onMove);
    canvas.parentElement!.addEventListener("pointerleave", onLeave);
    return () => { io.disconnect(); cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, []);
  return <canvas ref={ref} aria-hidden="true" />;
}
