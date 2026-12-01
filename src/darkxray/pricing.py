"""Indian-rupee price parsing, line-item classification and drip-delta computation."""
from __future__ import annotations

import re
from typing import Iterable, Optional

from .models import DripResult, LineItem, PriceObservation, ScreenSnapshot

_AMOUNT_RE = re.compile(
    r"(?P<neg>[-−–]\s*)?(?:₹|rs\.?|inr)\s*(?P<num>\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)",
    re.IGNORECASE,
)
_FREE_RE = re.compile(r"^\s*free\s*$", re.IGNORECASE)

FEE_RE = re.compile(
    r"\b(fee|fees|charge|charges|surcharge|convenience|handling|platform|small[- ]cart|rain|surge|"
    r"late[- ]night|packaging|service|processing|booking)\b",
    re.IGNORECASE,
)
ADDON_RE = re.compile(
    r"\b(\w*pass|membership|member|donation|donate|contribution|insurance|protection|tip|warranty|"
    r"gift wrap|plus|premium|subscription)\b",
    re.IGNORECASE,
)
TOTAL_RE = re.compile(
    r"^\s*(to pay|total|grand total|amount payable|total payable|order total|net payable|you pay|"
    r"total amount|amount to pay)\b",
    re.IGNORECASE,
)
_GENERIC_FEE_WORDS = {"fee", "fees", "charge", "charges", "surcharge", "amount"}


def parse_inr(text: str | None) -> Optional[float]:
    """Parse the first INR amount in ``text``. Returns ``0.0`` for 'FREE', ``None`` if absent."""
    if not text:
        return None
    if _FREE_RE.match(text):
        return 0.0
    m = _AMOUNT_RE.search(text)
    if not m:
        return None
    value = float(m.group("num").replace(",", ""))
    return -value if m.group("neg") else value


def all_inr(text: str) -> list[float]:
    out = []
    for m in _AMOUNT_RE.finditer(text or ""):
        v = float(m.group("num").replace(",", ""))
        out.append(-v if m.group("neg") else v)
    return out


def normalise_label(label: str) -> str:
    label = _AMOUNT_RE.sub("", label or "")
    label = re.sub(r"\(.*?\)", "", label)
    label = re.sub(r"[^a-z ]+", " ", label.lower())
    return re.sub(r"\s+", " ", label).strip()


def fee_key(label: str) -> str:
    """Distinctive phrase of a fee label, e.g. 'Small cart fee' -> 'small cart'."""
    words = [w for w in normalise_label(label).split() if w not in _GENERIC_FEE_WORDS]
    return " ".join(words)


def is_total(item: LineItem) -> bool:
    return bool(TOTAL_RE.search(item.label))


def is_fee(item: LineItem) -> bool:
    return (not is_total(item)) and bool(FEE_RE.search(item.label)) and not ADDON_RE.search(item.label)


def is_addon(item: LineItem) -> bool:
    return (not is_total(item)) and bool(ADDON_RE.search(item.label))


def with_amounts(items: Iterable[LineItem]) -> list[LineItem]:
    out = []
    for it in items:
        if it.amount is None:
            it = it.model_copy(update={"amount": parse_inr(it.amount_text)})
        out.append(it)
    return out


def final_payable(screen: ScreenSnapshot) -> Optional[PriceObservation]:
    """Final amount on the payment screen: last 'total' line, else 'Pay ₹X' button."""
    items = [i for i in with_amounts(screen.line_items) if i.amount is not None and not i.struck]
    totals = [i for i in items if is_total(i)]
    if totals:
        t = totals[-1]
        return PriceObservation(amount=t.amount, text=f"{t.label} {t.amount_text}", step=screen.step)
    for el in screen.elements:
        if el.clickable and re.match(r"^\s*pay\b", el.display_text, re.I):
            amt = parse_inr(el.display_text)
            if amt is not None:
                return PriceObservation(amount=amt, text=el.display_text, step=screen.step)
    return None


def compute_drip(
    first: Optional[PriceObservation],
    final: Optional[PriceObservation],
    first_screen: Optional[ScreenSnapshot],
    checkout_screens: list[ScreenSnapshot],
) -> DripResult:
    res = DripResult()
    if first is not None:
        res.first_shown = first.amount
    if final is not None:
        res.final_payable = final.amount
    if first is not None and final is not None:
        res.delta_abs = round(final.amount - first.amount, 2)
        res.delta_pct = round(res.delta_abs / first.amount * 100, 2) if first.amount else None

    first_text = normalise_label(first_screen.text) if first_screen else ""
    seen: dict[str, LineItem] = {}
    addons: dict[str, LineItem] = {}
    for scr in checkout_screens:
        for it in with_amounts(scr.line_items):
            if it.amount is None or it.amount <= 0 or it.struck:
                continue
            key = normalise_label(it.label)
            if is_fee(it):
                seen[key] = it
            elif is_addon(it):
                addons[key] = it
    for it in seen.values():
        k = fee_key(it.label)
        if k and k in first_text:
            res.disclosed_fees.append(it)
        else:
            res.undisclosed_fees.append(it)
    res.addons = list(addons.values())
    return res
