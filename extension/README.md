# Zhapto extension for Chrome and Brave (Manifest V3)

The extension marks the 13 CCPA dark patterns on the checkout you are using, keeps the first price next to the bill (drip delta), unticks sneaked add-ons when you press the button, and saves evidence (a screenshot plus JSON) to your Downloads. **Nothing leaves the browser**: there is no server and no analytics.

## Install (unpacked)

1. Download `zhapto-extension.zip` from the website, or use this folder.
2. Open `chrome://extensions` or `brave://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder.

## Where it runs

By default it runs on Zepto, Blinkit, Swiggy (Instamart), BigBasket, BookMyShow, District, PW, Unacademy and upGrad, plus `localhost` and `127.0.0.1` for the demo replica apps (`darkxray serve-replicas`). On any other site, **Scan this site** in the popup asks for that one origin (an optional host permission) and registers the scanner there.

## How it works

| File | Role |
|---|---|
| `src/engine.js` | Line-for-line port of the Python detectors (`src/darkxray/detectors/screen.py`, `pricing.py`) |
| `src/snapshot.js` | The audit agent's own page observer, adapted to skip the overlay |
| `src/content.js` | Scans on load and on DOM changes, draws shadow-DOM marks and the panel. It also remembers the first price, countdown values and dialogs per tab in `chrome.storage.session`. |
| `src/background.js` | Session-storage access, toolbar badge, opt-in sites |
| `popup/` | Status, untick, save evidence, scan this site |

Timer resets are detected across page views: a genuine countdown keeps falling, while a fake one starts over. Nagging counts the same dialog on 3 or more page views in a tab.

## Tests

```bash
node --test extension/tests/*.test.mjs
```

This runs unit tests plus a **parity** test: the JS engine reproduces the Python agent's findings exactly on every recorded snapshot in `runs/`.

```bash
python -m pytest tests/test_extension_e2e.py --no-cov
```

This loads the real extension into Chromium and shops the replica checkouts.
