"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Wordmark } from "./Logo";

const LINKS = [
  { href: "/scan/", label: "Scan a bill" },
  { href: "/scoreboard/", label: "Scoreboard" },
  { href: "/#patterns", label: "Patterns" },
  { href: "/extension/", label: "Extension" },
  { href: "/self-audit/", label: "Audit a checkout" },
  { href: "/companies/", label: "For companies" },
];

export function Nav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const current = (href: string) => (href !== "/#patterns" && path?.startsWith(href.replace(/\/$/, "")) ? "page" : undefined);

  return (
    <header className="nav">
      <div className="wrap nav__in">
        <Wordmark />
        <ul className="nav__links">
          {LINKS.map((l) => (
            <li key={l.href}><a href={l.href} aria-current={current(l.href)}>{l.label}</a></li>
          ))}
        </ul>
        <a className="btn btn--primary btn--small nav__cta" href="/extension/">Get the extension</a>
        <button className="nav__menu" aria-expanded={open} aria-controls="menu" onClick={() => setOpen((o) => !o)}>
          {open ? "Close" : "Menu"}
        </button>
      </div>
      <nav id="menu" className="nav__panel" data-open={open} aria-label="Main">
        {LINKS.map((l) => <a key={l.href} href={l.href} onClick={() => setOpen(false)}>{l.label}</a>)}
        <a className="btn btn--primary" href="/extension/">Get the extension</a>
      </nav>
    </header>
  );
}
