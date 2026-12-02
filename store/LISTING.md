# Chrome Web Store submission: Zhapto

Upload `store/zhapto-1.0.4.zip` (built with `python scripts/package_extension.py --store`). The fields below map one-to-one to the Developer Dashboard. Brave installs from the Chrome Web Store, so one listing covers both browsers.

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
| **Screenshots** (1280×800) | `screenshot-1-drip-and-sneaking.png`, `screenshot-2-subscription-trap.png`, `screenshot-3-shaming-and-untick.png`, `screenshot-4-forced-consent.png`, `screenshot-5-fair-checkout.png` |
| **Small promo tile** (440×280) | `promo-small-440x280.png` |
| **Marquee promo tile** (1400×560) | `promo-marquee-1400x560.png` |

### Description

No brand names: the Chrome Web Store treats lists of other companies' names as keyword spam (rejection "Yellow Argon", 1 Dec 2026).

```
Zhapto shows you what a checkout is hiding before you pay.

It reads the checkout page you are on and checks it against the 13 dark patterns listed in the CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023, such as drip pricing, basket sneaking and false urgency.

What it does
• Marks the trick on the page: pre-ticked add-ons, countdowns that restart and shaming "No thanks" links get a tag with their CCPA number.
• Reads the bill: it puts the item total next to the amount to pay and lists every fee and add-on in between, including fees the product page never showed.
• Unticks sneaked add-ons with one button. It acts only when you press it and never pays.
• Saves evidence: a screenshot and a findings file go to your Downloads, ready for a consumer complaint.

Where it runs
On popular Indian quick-commerce, ticketing and ed-tech websites by default. On any other shop, press "Scan this site" to allow that one site.

Privacy
Nothing leaves your browser. No account, no server, no analytics, no ads.

Findings are technical evidence, not a legal determination.
```

## Privacy practices tab

| Field | Value |
|---|---|
| **Single purpose** | Detect dark patterns and hidden fees on shopping checkout pages and show them to the user on that page. |
| **`storage`** | Keeps, in session storage for the current tab only: the first price the user saw and that page's text (to tell which later fees were shown upfront), countdown values and pop-up counts (to detect restarting timers and repeated pop-ups across page views), and the screens the user adds to an audit walk until they download the report or discard it. Never transmitted; cleared when the browser closes. |
| **`activeTab`** | Captures a screenshot of the current tab only when the user presses "Save evidence" or "Add this screen" (audit walk) in the popup. |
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
