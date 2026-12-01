# Design research: Zhapto web and extension

Date: 2026-12-01. These are the sources that fed `DESIGN.md`.

## Access note

The galleries were searched through web search, then opened in a headless browser through the session proxy:

* **Dribbble and Godly** returned bot-challenge pages (HTTP 202/405 with an empty body).
* **Behance** showed one page of search results before it blank-walled.
* **Awwwards** returned a 502.
* **Fonts In Use** was read in full.

So the findings below come from search-result descriptions, the one Behance pass and Fonts In Use. No reference was copied: these are descriptions of techniques, not assets.

## What the references do

| Source | Technique worth keeping | What we avoid |
|---|---|---|
| Radix dental X-ray app (Contra), Dribbble "medical imagery software / dark mode / x-ray" shots | A dark field with **one large, high-contrast viewer as the hero element**; light-blue scan markers placed on the image | Generic SaaS dashboards around the viewer |
| Speckyboy, "looking through the use of X-ray effects" | **A lens or beam acting as the scanner**: the pointer reveals a second layer under the first | A circle cursor as a gimmick on every element |
| Kombai "Nightfall" (dark page) | A pointer-driven **radial-mask reveal** over a dark ground | Spotlight as decoration with nothing underneath |
| Receipt UI components (Hugging Face receipt CSS, Framer "Receipt Reveal Pricing Card", Receiptor Mono) | Narrow 80 mm column, **label-left / amount-right rows, dashed dividers, perforated edge via a repeating gradient or mask, printer-slot reveal** | Fake "paper" textures, skeuomorphic shadows |
| "What if Orwell had a website" (DesignRush) | **Black redaction blocks** that carry the meaning of suppression | Redaction as random decoration |
| Shomrim investigative report (monochrome ink and paper) | Evidence presented plainly, with the record as the hero | Broadsheet hairlines and italic serif (an AI cliché, per impeccable's calibration) |
| Autonomous Design Group (Fonts In Use; ADG interviews) | **A deliberate break from dated red-and-black left aesthetics**: bright colour, strong type, collage (Marvin Visions + Futura) | Red and black as the default protest look |
| Blok Design for the Center for the Study of Political Graphics | A political identity in **red, black, white and yellow**: one confrontational colour plus one marker colour | A flag-like tricolour |
| deceptive.design Hall of Shame | Every entry pairs **brand + source + date + quote**, so the evidence format itself builds trust | Unverified submissions shown as fact |
| Dark brutalist landing templates (Converge, Contra) | Massive condensed display type that owns the viewport | Hard offset shadows and black boxes (the neobrutalist costume) |
| Browser-extension UI (Chrome extension design guides, Dribbble extension collections) | Theme tokens shared by popup and in-page UI; an overlay that never covers the page's own controls | A popup that is a mini website |

## Calibration (impeccable)

AI-made UIs cluster into four looks:

1. Cream ground with a serif display and a terracotta accent.
2. **Near-black with one neon accent and glowing edges.**
3. Broadsheet hairlines with an italic serif and tracked mono labels.
4. **Flat ink with black boxes, hard shadows and condensed display type.**

The brief pins a dark X-ray world, which sits next to cliché 2, and a protest attitude, which sits next to cliché 4. The brief wins, but the soft rendition of both is avoided:

* **X-ray is rendered as real radiograph material, not neon.** That means film-base blue-black, lightbox bone white and silver-halide grain. Cyan appears only as a 1 px scanner beam.
* **The protest attitude comes from colour and type, not hard shadows.** Following ADG, the palette breaks from red and black: **fluorescent riso pink** for violations and **highlighter yellow** for exposed money. Both also echo Indian banknotes (the ₹200 yellow and the ₹2000 magenta), which fits a product about money.
* **Receipts are evidence objects, not a texture.** Thermal paper appears only where a real bill or audit slip is shown.
