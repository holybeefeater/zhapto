# Zhapto design system: "Reading room"

**World.** A radiologist's reading room at night. One lightbox glows, and checkout screens are clipped to it like films. A scanner beam passes over them and shows their bones: the fee that was not on the first screen, the box that ticked itself, the button written to shame you. Next to the films lie **thermal receipts**, the evidence, marked in highlighter. Research: `design/RESEARCH.md`.

**Scene (why dark).** Indian shoppers check a quick-commerce bill at 11 pm on a phone, and an analyst reads evidence at a desk. Both happen in low light, where the lightbox is the only bright thing in the room.

## Colour: full palette, four named roles

| Token | Hex | Role |
|---|---|---|
| `--void` | `#07090C` | Reading-room black (page ground) |
| `--film` | `#0F161C` | Radiograph film base (surfaces, viewer) |
| `--film-2` | `#16212A` | Raised film, table rows on hover |
| `--line` | `#22313C` | Hairlines on film |
| `--bone` | `#E3ECEE` | Lightbox-lit bone (primary text) |
| `--bone-dim` | `#9CB0B7` | Secondary text (7.6:1 on void) |
| `--paper` | `#F3EFE6` | Thermal receipt paper (receipts and slips only) |
| `--ink` | `#1C1A1F` | Thermal print |
| `--ink-fade` | `#6A6470` | Faded thermal print (5.0:1 on paper) |
| `--marker` | `#FFD60A` | Highlighter: exposed money, the main action |
| `--riso` | `#FF3EA5` | Fluorescent riso pink: violations, the FAIL stamp |
| `--beam` | `#BFF4FF` | Scanner beam only (1–2 px, never fills) |
| `--pass` | `#5BE49B` | PASS verdict only |

**Rules**

* Yellow marks money and the main action; pink marks a violation. Never swap them.
* No violet, no gradient text, no neon glow on edges.
* The beam is a line, not a glow field.

## Type

| Role | Face | Use |
|---|---|---|
| Display | **Big Shoulders Display** 800–900, caps, tracking −0.01em | h1/h2, grades |
| Stamp | **Big Shoulders Stencil Display** 900 | Verdict stamps (PASS / FAIL / NOT GRADED) |
| Text / UI | **Schibsted Grotesk** 400/500/700 (a grotesk built for a news publisher) | Body, nav, buttons |
| Data / receipt | **Martian Mono** 400/600, tabular numerals | Prices, receipts, evidence, selectors only: never as a "tech" costume |

**Scale:** 14 / 16 / 18 / 22 / 30 / 44 / 64 / 96 px, with display capped at 6rem. Body measure is 60–70ch.

## Shape, depth, texture

* **Radius:** 2 px on film and 0 on receipts (paper is cut).
* **Depth:** Films sit on the lightbox with a soft shadow (`0 18px 40px -12px rgb(0 0 0 / .7)`). There are no hard offset shadows.
* **Texture:** Silver-halide grain is an SVG noise at 5% on `--void`. The receipt's perforated top and bottom edges come from a CSS mask.

## Motion

* **Signature moment: the scanner.** In the hero viewer the beam sweeps once on load, then follows the pointer or a drag. A keyboard slider and an "X-ray on/off" toggle drive the same reveal.
* **Second moment: the receipt prints** in the drip-delta section the first time it is on screen. The slot reveal uses `clip-path`, 1.4 s.
* **Ease:** `cubic-bezier(.16,1,.3,1)`.
* **Hover:** buttons step 1 px and press on click; linked rows tint `--film-2`; underlines draw.
* **No scroll fade-ins** on sections.
* **Reduced motion:** the beam rests at 62% and the receipt shows fully printed.

## Browser surfaces

`::selection` is marker on void; the caret is marker; the focus ring is a 2 px `--marker` outline at 3 px offset. Scrollbars are themed `--line` on `--void`, and numerals are tabular in data.

## Components

* **Nav:** wordmark plus 4 links plus the main action. On a phone it becomes a full-screen menu.
* **Buttons:** primary is marker fill with ink text; secondary is a bone outline. Labels are a verb plus an object. The main action reads **"Get the extension"** everywhere.
* **Stamp:** stencil type with a 2 px border, rotated −4°, coloured riso, pass or bone-dim.
* **Receipt:** 360 px paper column, Martian Mono, dashed dividers, label-left/amount-right rows. Exposed lines carry a marker highlight with an annotation.
* **Viewer (lightbox):** a film frame holding live HTML of a checkout, with an X-ray layer revealed by `clip-path: inset()`.
* **Ledger:** the 13 patterns as numbered rows. The Annexure number carries information, which is why the numbers are allowed.

## Bans (impeccable craft floor + tasteskill)

Eyebrow labels above headings, same-size icon cards as page structure, gradient text, decorative glass, one-sided border bars, hard offset shadows, emoji as icons, captions under images, "Learn more" buttons, invented proof, and violet.
