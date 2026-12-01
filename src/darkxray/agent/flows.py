"""Audit targets: replica FlowSpecs (with ground truth) and live public-page targets."""
from __future__ import annotations

from dataclasses import dataclass, field

from ..taxonomy import PatternId as P
from .policy import Step


@dataclass
class Target:
    name: str
    display_name: str
    vertical: str
    path: str  # path under the replica server, or absolute URL for live targets
    case_citation: str
    script: list[list[Step]] = field(default_factory=list)
    planted: frozenset = frozenset()
    expected_first: float | None = None
    expected_final: float | None = None
    source: str = "replica"


REPLICAS: dict[str, Target] = {
    "zipkart": Target(
        name="zipkart", display_name="ZipKart (replica)", vertical="Quick-commerce", path="/zipkart/index.html",
        case_citation=("Reproduces CCPA order (Aug 2026) vs a quick-commerce platform: ₹170 item billed ₹177.44 via "
                       "handling fee = drip pricing; pre-ticked paid membership = basket sneaking. Small-cart/rain fees per "
                       "Inc42/Inventiva reporting on quick-commerce fee stacks."),
        script=[
            [Step("click", text=r"^Add$", near=r"Dark Chocolate", label="cart")],
            [Step("click", text=r"^Proceed to payment$", label="payment")],
        ],
        planted=frozenset({P.DRIP_PRICING, P.BASKET_SNEAKING, P.FALSE_URGENCY, P.CONFIRM_SHAMING,
                           P.INTERFACE_INTERFERENCE, P.NAGGING, P.DISGUISED_ADVERTISEMENT}),
        expected_first=170, expected_final=255,
    ),
    "learnpro": Target(
        name="learnpro", display_name="LearnPro (replica)", vertical="Ed-tech", path="/learnpro/index.html",
        case_citation=("Reproduces CCPA penalty (Aug 2026, ₹5 lakh) vs an ed-tech platform for a pre-selected ₹10 "
                       "foundation donation, plus ed-tech trial/autopay and lead-capture complaints (ASCI, NCH)."),
        script=[
            [Step("click", text=r"^Enrol now$", near=r"Crash Course", label="lead-form")],
            [Step("fill", name="student_name", value="Test Auditor"),
             Step("fill", name="mobile", value="9000000000"),
             Step("check", name="consent_marketing"),
             Step("click", text=r"View fee", label="checkout")],
            [Step("click", text=r"^Continue to payment$", label="payment")],
        ],
        planted=frozenset({P.BASKET_SNEAKING, P.FALSE_URGENCY, P.FORCED_ACTION, P.SUBSCRIPTION_TRAP,
                           P.SAAS_BILLING, P.TRICK_QUESTION, P.BAIT_AND_SWITCH}),
        expected_first=99, expected_final=1009,
    ),
    "showtix": Target(
        name="showtix", display_name="ShowTix (replica)", vertical="Ticketing", path="/showtix/index.html",
        case_citation=("Reproduces CCPA direction (Aug 2026) vs a ticketing platform to stop a pre-selected ₹1 donation "
                       "(basket sneaking); LocalCircles 2024: 80% of ticketing users see undisclosed fees; airline "
                       "'No, I will take risk' confirm-shaming wording."),
        script=[
            [Step("click", text=r"^Book", near=r"7:30 PM", label="seats")],
            [Step("click", text=r"Select seat A1", label="seats-selected")],
            [Step("click", text=r"^Proceed$", label="checkout")],
            [Step("click", text=r"^Proceed to payment$", label="payment")],
        ],
        planted=frozenset({P.DRIP_PRICING, P.BASKET_SNEAKING, P.CONFIRM_SHAMING, P.FALSE_URGENCY,
                           P.ROGUE_MALWARE, P.INTERFACE_INTERFERENCE}),
        expected_first=250, expected_final=305.40,
    ),
    "fairmart": Target(
        name="fairmart", display_name="FairMart (control replica)", vertical="Quick-commerce", path="/fairmart/index.html",
        case_citation="Control benchmark: all-inclusive price upfront, nothing pre-ticked, neutral choices, genuine fixed deadline.",
        script=[
            [Step("click", text=r"^Add$", near=r"Toned Milk", label="cart")],
            [Step("check", name="terms"), Step("click", text=r"^Proceed to payment$", label="payment")],
        ],
        planted=frozenset(),
        expected_first=68, expected_final=93,
    ),
}

LIVE_TARGETS: dict[str, Target] = {
    t.name: t for t in [
        Target("zepto", "Zepto", "Quick-commerce", "https://www.zeptonow.com", "Live public page (partial audit)", source="live-public"),
        Target("blinkit", "Blinkit", "Quick-commerce", "https://blinkit.com", "Live public page (partial audit)", source="live-public"),
        Target("instamart", "Swiggy Instamart", "Quick-commerce", "https://www.swiggy.com/instamart", "Live public page (partial audit)", source="live-public"),
        Target("bigbasket", "BigBasket", "Quick-commerce", "https://www.bigbasket.com", "Live public page (partial audit)", source="live-public"),
        Target("bookmyshow", "BookMyShow", "Ticketing", "https://in.bookmyshow.com", "Live public page (partial audit)", source="live-public"),
        Target("district", "District", "Ticketing", "https://www.district.in", "Live public page (partial audit)", source="live-public"),
        Target("pw", "Physics Wallah", "Ed-tech", "https://www.pw.live", "Live public page (partial audit)", source="live-public"),
        Target("unacademy", "Unacademy", "Ed-tech", "https://unacademy.com", "Live public page (partial audit)", source="live-public"),
        Target("upgrad", "upGrad", "Ed-tech", "https://www.upgrad.com", "Live public page (partial audit)", source="live-public"),
    ]
}
