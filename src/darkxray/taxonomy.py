"""The 13 specified dark patterns from Annexure 1 of the CCPA Guidelines for
Prevention and Regulation of Dark Patterns, 2023 (notified 30 Nov 2023).

Definitions are paraphrased summaries for product use, not legal text.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum


class PatternId(str, Enum):
    FALSE_URGENCY = "false_urgency"
    BASKET_SNEAKING = "basket_sneaking"
    CONFIRM_SHAMING = "confirm_shaming"
    FORCED_ACTION = "forced_action"
    SUBSCRIPTION_TRAP = "subscription_trap"
    INTERFACE_INTERFERENCE = "interface_interference"
    BAIT_AND_SWITCH = "bait_and_switch"
    DRIP_PRICING = "drip_pricing"
    DISGUISED_ADVERTISEMENT = "disguised_advertisement"
    NAGGING = "nagging"
    TRICK_QUESTION = "trick_question"
    SAAS_BILLING = "saas_billing"
    ROGUE_MALWARE = "rogue_malware"


@dataclass(frozen=True)
class Pattern:
    id: PatternId
    annexure_no: int
    name: str
    definition: str
    weight: int
    signals: tuple[str, ...] = field(default_factory=tuple)

    @property
    def citation(self) -> str:
        return f"CCPA Dark Patterns Guidelines 2023, Annexure 1, item {self.annexure_no} ({self.name})"


PATTERNS: dict[PatternId, Pattern] = {
    p.id: p
    for p in [
        Pattern(PatternId.FALSE_URGENCY, 1, "False Urgency",
                "Falsely stating or implying urgency or scarcity to push an immediate purchase.", 8,
                ("countdown timer that resets on reload", "'only N left'", "'N people viewing'")),
        Pattern(PatternId.BASKET_SNEAKING, 2, "Basket Sneaking",
                "Adding items, services, donations or charges at checkout without the user's consent.", 10,
                ("pre-ticked paid add-on", "auto-added membership/donation line")),
        Pattern(PatternId.CONFIRM_SHAMING, 3, "Confirm Shaming",
                "Using a phrase, video or audio to create fear, shame or guilt so the user complies.", 6,
                ("decline text such as 'No, I'll take the risk'",)),
        Pattern(PatternId.FORCED_ACTION, 4, "Forced Action",
                "Forcing an action unrelated to the purchase (sign-up, app download, data sharing).", 8,
                ("required marketing consent", "'download app to continue'")),
        Pattern(PatternId.SUBSCRIPTION_TRAP, 5, "Subscription Trap",
                "Making cancellation hard or hidden, or forcing payment details for a free trial.", 9,
                ("free trial requiring autopay/card", "cancel only by email/phone")),
        Pattern(PatternId.INTERFACE_INTERFERENCE, 6, "Interface Interference",
                "Design that highlights some information and obscures other information to misdirect.", 6,
                ("decline option much smaller or low contrast vs accept",)),
        Pattern(PatternId.BAIT_AND_SWITCH, 7, "Bait and Switch",
                "Advertising one outcome and serving an alternate one.", 9,
                ("advertised item 'sold out', user moved to costlier item",)),
        Pattern(PatternId.DRIP_PRICING, 8, "Drip Pricing",
                "Price elements not revealed upfront, revealed surreptitiously during the journey.", 10,
                ("fees appearing only at checkout", "final price > first shown price")),
        Pattern(PatternId.DISGUISED_ADVERTISEMENT, 9, "Disguised Advertisement",
                "Advertisements disguised as other content, e.g. unlabelled sponsored listings.", 5,
                ("ad markers without visible 'Ad'/'Sponsored' label",)),
        Pattern(PatternId.NAGGING, 10, "Nagging",
                "Repeated, persistent interruptions or requests unrelated to the purchase.", 4,
                ("same pop-up on 3+ screens",)),
        Pattern(PatternId.TRICK_QUESTION, 11, "Trick Question",
                "Deliberately confusing or vague language (e.g. double negatives) to misguide.", 6,
                ("consent label with double negatives",)),
        Pattern(PatternId.SAAS_BILLING, 12, "SaaS Billing",
                "Surreptitious recurring charges, e.g. silent trial-to-paid conversion without notice.", 8,
                ("trial + auto-debit with no reminder promise",)),
        Pattern(PatternId.ROGUE_MALWARE, 13, "Rogue Malwares",
                "Scareware/ransomware tricking users into believing their device is infected.", 10,
                ("'virus detected' banners", "sideloaded .apk/.exe downloads")),
    ]
}


def get(pattern_id: PatternId | str) -> Pattern:
    return PATTERNS[PatternId(pattern_id)]
