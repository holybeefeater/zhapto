# Zhapto design system: "Interference"

**World.** Op-art, the way Bridget Riley painted it: black lines on a white wall that vibrate, bend and lie to your eyes. Checkout pricing works the same way. The ₹170 on the product card is real, and the ₹85 added later is hidden in plain sight, inside the noise. Zhapto is the decoder. Every surface turns on one honest optical illusion: **a moiré reveal**. Hidden charges are printed in stripes half a period out of phase with the field, so they almost vanish. A striped decoder bar slides over them, the phases cancel, and the fees appear.

**Attitude.** It's anti-system through form: the interface refuses to be smooth, friendly or "delightful". It treats prices as something to be decoded, not trusted. No slogans about the rich, no violence, no mocking real people. The resistance is in seeing through it.

## Colour

Gallery white and ink, plus one alarm red. No lime, no second accent.

| Token | Hex | Role |
|---|---|---|
| `--void` | `#F1F1EE` | Ground (gallery wall) |
| `--film` | `#E5E5E0` | Panels |
| `--film-2` | `#D9D9D3` | Hover |
| `--line` | `#0B0B0C` | Every rule is full ink, 1–2 px |
| `--bone` | `#0B0B0C` | Text (ink) |
| `--bone-dim` | `#55554F` | Secondary text (7.4:1 on ground) |
| `--paper` | `#FFFFFF` | Slips and receipts |
| `--marker` | `#FF3B1F` | Same red as `--riso`: hidden money as a highlight, always behind ink text |
| `--riso` | `#FF3B1F` | **Alarm**: confirmed violations only |

Inverted sections (ink ground, white text) keep the rhythm. The light ground is chosen because moiré needs maximum contrast, and the scanner is used on a phone screenshot in any light.

## Type

| Role | Face | Use |
|---|---|---|
| Display | **Anybody Variable**, `wdth 150`, `wght 900`, uppercase, **filled with horizontal stripes** (`background-clip: text`) | h1/h2, numbers. The stripes vibrate against the line fields. |
| Text | **Familjen Grotesk Variable** | Body, UI, buttons |
| Data | **Martian Mono Variable**, tabular numerals | Prices, bills, evidence |

## The illusions (each one does a job)

1. **Decoder (signature).** Field stripes `ink 0–2px / white 2–4px`; hidden text in the opposite phase; the decoder bars are `clear 0–2 / ink 2–4`. Under the decoder the field turns solid ink and the hidden text reads as light stripes. Every layer shares the plate's origin, so the phases never drift. Keyboard: a slider; a "Show everything" toggle; screen readers get the plain text.
2. **Line field.** A canvas of vertical lines that bulge away from the pointer like a lens, used as a full-bleed band with one statistic. It rests under reduced motion.
3. **Café wall.** Rows of offset black and white tiles between sections. The rows are parallel but look tilted, a quiet reminder that the eye is easy to fool.
4. **Striped type.** Display letters are made of lines and settle to solid ink on hover or focus (the ledger of 13 patterns).

## Shape and motion

* **Corners:** 0 radius everywhere; rules are full ink.
* **Shadows:** none, because op-art is flat; depth comes from inversion.
* **Buttons:** a primary button is an ink slab whose inner stripes slide on hover. A secondary button is a 2 px ink outline that inverts on hover. Labels are a verb plus an object.
* **Ease:** `cubic-bezier(.16,1,.3,1)`. The decoder sweeps once on load. Nothing else animates on scroll.

## Logo

A black tile holding a **Z drawn in horizontal lines**: the brand is itself an interference pattern. The wordmark is ZHAPTO in Anybody 150-width, line-filled.

## Calm mode (companies, certificates, reports)

Same tokens and type. No line field, no café wall, and display stripes only on the h1, so the evidence stays the hero.

## Bans

Eyebrow labels, rounded cards, soft shadows, gradient text, glass, emoji icons, generic yellow pill buttons, "Learn more", invented proof, and violet.
