/** Example screenshots for the 13 patterns.
 *  real:    screenshots of real apps sent by users, personal data blurred. Add one by dropping the image in
 *           public/examples/real/ and adding an entry here; the status is what Zhapto's scanner said on that screen.
 *  replica: captured by scripts/pattern_gallery.py from our fictional replica checkouts with the extension running,
 *           so every one of them is reproducible proof that the rule fires. */
import replica from "../../public/examples/replica/manifest.json";

export type RealExample = { src: string; app: string; date: string; status: "found" | "check"; what: string; zhapto: string };
export type ReplicaExample = { src: string; page: string; evidence: string; confirmed: boolean; marked: boolean };

const BLINKIT_DATE = "1 December 2026, iPhone";

export const REAL: Record<string, RealExample[]> = {
  false_urgency: [{
    src: "/examples/real/blinkit-deals.jpg", app: "Blinkit", date: BLINKIT_DATE, status: "check",
    what: "Stock counters on three deal cards: “3 left”, “2 left”, “4 left”.",
    zhapto: "Stock counters on 3 products. Low-stock claims are false urgency when they are not true; Zhapto cannot see the stock, so check whether the number ever changes.",
  }],
  drip_pricing: [{
    src: "/examples/real/blinkit-bill.jpg", app: "Blinkit", date: BLINKIT_DATE, status: "check",
    what: "Items ₹119, then a handling charge of ₹10 and a delivery charge of ₹35: ₹164 to pay. Delivery address blurred.",
    zhapto: "Items ₹119 → to pay ₹164. Not on the other screenshots: handling charge ₹10, delivery charge ₹35. Check that the other screenshot is the page where you chose the item.",
  }],
  disguised_advertisement: [{
    src: "/examples/real/blinkit-deals.jpg", app: "Blinkit", date: BLINKIT_DATE, status: "check",
    what: "A co-branded credit-card offer floating over the product grid, with no “Ad” or “Sponsored” label.",
    zhapto: "Promotion for a financial product with no 'Ad' or 'Sponsored' label. If it is a paid placement, the CCPA requires it to be labelled.",
  }],
  nagging: [{
    src: "/examples/real/blinkit-snacks.jpg", app: "Blinkit", date: BLINKIT_DATE, status: "check",
    what: "The same credit-card offer again, on the next screen, after it was shown on the deals screen.",
    zhapto: "The same prompt appears on 2 of 3 screens. Add screenshots from different moments to see if it keeps coming back.",
  }],
};

export const REPLICA = replica as Record<string, Omit<ReplicaExample, "src">>;
export const replicaSrc = (pattern: string) => `/examples/replica/${pattern}.jpg`;
