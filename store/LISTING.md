# Chrome Web Store submission: Zhapto

Upload `store/zhapto-1.0.0.zip` (built with `python scripts/package_extension.py --store`). The fields below map one-to-one to the Developer Dashboard. Brave installs from the Chrome Web Store, so one listing covers both browsers.

## Store listing tab

| Field | Value |
|---|---|
| **Name** | Zhapto: checkout x-ray (from manifest) |
| **Summary** (132 chars max) | Taken from the manifest description (125 chars): Marks the 13 CCPA dark patterns in Indian checkouts, tracks hidden fees against the first price, and unticks sneaked add-ons. |
| **Category** | Shopping |
| **Language** | English (India) |
| **Homepage URL** | https://zhapto.vercel.app/ |
| **Support URL** | https://github.com/holybeefeater/zhapto/issues |
| **Store icon** | `extension/icons/icon128.png` (128×128) |
| **Screenshots** (1280×800) | `screenshot-1-drip-and-sneaking.png`, `screenshot-2-scareware-and-timer.png`, `screenshot-3-shaming-and-untick.png`, `screenshot-4-forced-consent.png`, `screenshot-5-fair-checkout.png` |
| **Small promo tile** (440×280) | `promo-small-440x280.png` |
| **Marquee promo tile** (1400×560) | `promo-marquee-1400x560.png` |

### Description

```
Zhapto shows you what a checkout is hiding before you pay.

It reads the checkout page you are on and checks it against the 13 dark patterns listed in Annexure 1 of the CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023: false urgency, basket sneaking, confirm shaming, forced action, subscription traps, interface interference, bait and switch, drip pricing, disguised ads, nagging, trick questions, SaaS billing and rogue malware.

What it does
• Marks the trick on the page: pre-ticked add-ons, countdowns that restart, shaming "No thanks" links and tiny decline buttons get a tag with their CCPA number.
• Tracks the price to Pay: it remembers the price on the product card and shows the bill growing, with every fee that was not shown upfront (handling, small-cart, rain, convenience fees).
• Unticks sneaked add-ons: one button removes the pass, donation or protection that was ticked for you. It only acts when you press it, and it never pays.
• Saves evidence: a screenshot and a JSON file of the findings go to your Downloads, ready for a complaint to the National Consumer Helpline.

Where it runs
Zepto, Blinkit, Swiggy Instamart, BigBasket, BookMyShow, District, Physics Wallah, Unacademy and upGrad. On any other shop, press "Scan this site" to allow that one site.

Privacy
Nothing leaves your browser. No account, no server, no analytics, no ads. The first price you saw is kept in session storage and cleared when the browser closes.

Findings are technical evidence, not a legal determination. Open source: https://github.com/holybeefeater/zhapto
```

## Privacy practices tab

| Field | Value |
|---|---|
| **Single purpose** | Detect dark patterns and hidden fees on shopping checkout pages and show them to the user on that page. |
| **`storage`** | Keeps, in session storage for the current tab only: the first price the user saw and that page's text (to tell which later fees were shown upfront), countdown values and pop-up counts (to detect restarting timers and repeated pop-ups across page views). Never transmitted; cleared when the browser closes. |
| **`activeTab`** | Captures a screenshot of the current tab only when the user presses "Save evidence" in the popup. |
| **`scripting`** | When the user presses "Scan this site" and grants that one site, registers and injects the same scanner script on it. |
| **Host permissions** (9 Indian shopping and ed-tech domains) | The content script reads checkout pages on these sites to detect pre-ticked add-ons, hidden fees and other CCPA-listed dark patterns. No data is sent anywhere. |
| **Optional host permissions** (`https://*/*`, `http://*/*`) | Requested for a single site only, at runtime, when the user presses "Scan this site" on a shop not in the default list. |
| **Remote code** | No, I am not using remote code. All JavaScript is in the package. |
| **Data usage: collected data types** | Tick **Website content** only (prices and page text are read locally). Leave every other type unticked. |
| **Certifications** (tick all three) | Not sold to third parties; not used for unrelated purposes; not used for creditworthiness or lending. |
| **Privacy policy URL** | https://zhapto.vercel.app/privacy/ |

## Distribution tab

| Field | Value |
|---|---|
| **Visibility** | Public |
| **Regions** | All regions (or India only, if you prefer) |
| **Pricing** | Free |

## After approval

1. Copy the listing URL, `https://chromewebstore.google.com/detail/<id>`.
2. In Vercel, set `NEXT_PUBLIC_CWS_URL` to that URL and redeploy. "Get the extension" then goes to the store, and the developer-mode note disappears.
3. Optionally add the four repository secrets from `.github/workflows/publish-extension.yml` so future versions publish from GitHub.
