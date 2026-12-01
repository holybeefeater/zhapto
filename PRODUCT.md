# Zhapto: product context

## What it is

Zhapto is a dark-pattern scanner for Indian checkout flows. A computer-use agent and a browser extension read quick-commerce, ed-tech and ticketing checkouts against the **13 dark patterns in Annexure 1 of the CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023**. They also measure the **drip delta**: the first price shown against the final price payable. The engine is "Dark-Pattern X-Ray" (`src/darkxray`).

## Who it serves

| Audience | Job | Surface |
|---|---|---|
| Shoppers in India (Zepto, Blinkit, Instamart, BigBasket, BookMyShow, District, PW, Unacademy, upGrad) | "Show me what this checkout is hiding before I pay." | Chrome/Brave extension, public scoreboard |
| Journalists, consumer groups, the CCPA | "Which apps do this, and where's the evidence?" | Scoreboard, audit reports with signed evidence |
| Compliance heads at e-commerce platforms | "We need a defensible Rule 4(15) annual self-audit certificate by 1 Jan 2027." | Companies page, paid audits |

## Truths to keep

* **The 13 patterns are named and numbered exactly as in Annexure 1.**
* **Rule 4(15) is real but commentary-sourced.** The E-Commerce (Amendment) Rules 2026 add an annual self-audit and a displayed certificate, effective 1 Jan 2027. The rules do not say who audits or how.
* **Enforcement facts (Aug 2026):**
  * Zepto: ₹7 lakh (drip pricing, ₹170 → ₹177.44; a pre-ticked Zepto Pass).
  * Physics Wallah: ₹5 lakh (a pre-selected ₹10 donation).
  * BookMyShow: told to drop a pre-selected ₹1 donation.
  * IndiGo: changed "No, I will take risk".
* **Replica apps are fictional brands** (ZipKart, LearnPro, ShowTix, FairMart). Live apps are only crawled on public landing pages and are **never graded**.
* **The extension never sends data anywhere.** No account, no analytics, no server.
* **Results are evidence, not a legal verdict.**
* **No invented proof.** No fake testimonials, customer logos or prices. Paid audits are "Price on request".

## Voice

Plain, factual and unafraid. It names the trick, the rupee amount and the rule number. The attitude sits on the side of the person paying, against design that profits from confusion. It never uses slogans about the rich, never names a company as a cheat without a cited fact, and never jokes about violence.

## Platform

The web app is Next.js (static export) on Vercel. The extension is a Chrome/Brave MV3 extension. Both are dark, and the scene sets that: people check quick-commerce bills late at night on a phone or laptop, and a radiologist reads film in a dark room.
