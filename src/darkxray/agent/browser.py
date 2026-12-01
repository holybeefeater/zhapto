"""Thin Playwright wrapper: observe / act primitives used by the runner."""
from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Any, Optional

from ..models import ScreenSnapshot, Timer

SNAPSHOT_JS = (Path(__file__).parent / "snapshot.js").read_text(encoding="utf-8")

PRICE_NEAR_JS = r"""
(idx) => {
  const el = document.querySelector(`[data-dx-idx="${idx}"]`);
  if (!el) return null;
  const AMT = /(?:₹|Rs\.?|INR)\s*[\d,]+(?:\.\d{1,2})?/i;
  const isStruck = n => { for (let i = 0; i < 3 && n && n.nodeType === 1; i++, n = n.parentElement) {
      if (['DEL','S','STRIKE'].includes(n.tagName)) return true;
      if ((getComputedStyle(n).textDecorationLine || '').includes('line-through')) return true; } return false; };
  const own = (el.innerText || '').match(AMT);
  if (own) return { text: own[0], context: ((el.parentElement || el).innerText || '').replace(/\s+/g, ' ').trim().slice(0, 300) };
  let n = el.parentElement;
  for (let i = 0; i < 6 && n; i++, n = n.parentElement) {
    const leaves = Array.from(n.querySelectorAll('*')).filter(x => x.children.length === 0 && AMT.test(x.innerText || ''));
    if (n.children.length === 0 && AMT.test(n.innerText || '')) leaves.push(n);
    const ok = leaves.filter(x => !isStruck(x) && x !== el && !x.closest('button'));
    if (ok.length) return { text: ok[0].innerText.trim(), context: (n.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 300) };
  }
  return null;
}
"""

_TIMER_RE = re.compile(r"(?:(\d{1,2})d\s*)?(?:(\d{1,2}):)?(\d{1,2}):(\d{2})")


def timer_seconds(text: str) -> Optional[int]:
    m = _TIMER_RE.search(text or "")
    if not m:
        return None
    d, h, mi, s = (int(g) if g else 0 for g in m.groups())
    return ((d * 24 + h) * 60 + mi) * 60 + s


def launch_browser(playwright: Any, live: bool = False):
    """Launch headless Chromium. Live crawls go through the environment's HTTPS proxy if one is set."""
    kwargs: dict[str, Any] = {}
    proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    if live and proxy:
        kwargs["proxy"] = {"server": proxy, "bypass": "localhost,127.0.0.1"}
    return playwright.chromium.launch(**kwargs)


class BrowserSession:
    def __init__(self, page: Any):
        self.page = page

    def observe(self, step: int, label: str = "") -> ScreenSnapshot:
        raw = self.page.evaluate(SNAPSHOT_JS)
        snap = ScreenSnapshot(step=step, label=label, **raw)
        for t in snap.timers:
            t.seconds = timer_seconds(t.text)
        return snap

    def read_timers(self) -> list[Timer]:
        raw = self.page.evaluate(SNAPSHOT_JS)
        return [Timer(text=t["text"], selector=t["selector"], seconds=timer_seconds(t["text"])) for t in raw["timers"]]

    def locator(self, idx: int):
        return self.page.locator(f'[data-dx-idx="{idx}"]').first

    def click(self, idx: int) -> None:
        self.locator(idx).click(timeout=5000)
        self.settle()

    def fill(self, idx: int, value: str) -> None:
        self.locator(idx).fill(value, timeout=5000)

    def check(self, idx: int) -> None:
        self.locator(idx).check(timeout=5000)

    def press_escape(self) -> None:
        self.page.keyboard.press("Escape")

    def settle(self) -> None:
        self.page.wait_for_timeout(350)
        try:
            self.page.wait_for_load_state("load", timeout=10000)
        except Exception:  # pragma: no cover - slow live pages
            pass

    def reload(self) -> None:
        self.page.reload(wait_until="load")
        self.page.wait_for_timeout(300)

    def price_near(self, idx: int) -> Optional[dict]:
        return self.page.evaluate(PRICE_NEAR_JS, idx)

    def screenshot(self, path: Path, full_page: bool = True) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        self.page.screenshot(path=str(path), full_page=full_page)
