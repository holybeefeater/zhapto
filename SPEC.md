# Dark-Pattern X-Ray (`darkxray`) — PRD + Technical SPEC

| Field | Value |
|---|---|
| Version | 1.0 (MVP) |
| Date | 2026-12-01 |
| Owner | Product / Solution Architecture |
| Status | Approved after stakeholder interview, in build |
| Repo | Local only (`/home/user/darkxray`), remote to be created later |

---

## 0. Interview decisions (stakeholder sign-off)

| # | Question | Decision |
|---|---|---|
| D1 | How do we prove the agent works when live checkout needs OTP, geo-fencing and app-only flows? | **Local replica checkout apps + read-only crawls of live public pages.** |
| D2 | Classification engine | **Hybrid**: deterministic rules (always on, offline, explainable) plus an optional Claude vision layer behind an interface. Tests use a mocked LLM. |
| D3 | Stack | **Python 3.13 + Playwright, Pydantic, FastAPI, Jinja2, pytest + pytest-cov** |
| D4 | MVP outputs | Per-flow audit report (HTML/JSON), public scoreboard, yearly self-audit certificate, REST API + CLI |
| D5 | Branding of replicas | **Fictional brands with a citation to the public enforcement case each one reproduces.** Real brand names appear only on live public-page rows, labelled *"partial – public pages only"*. |
| D6 | Unit-test bar | **≥ 90 % line coverage and zero failures.** Every detector has ≥ 2 positive and ≥ 2 negative tests. |
| D7 | Name / location | `darkxray`, at `/home/user/darkxray`, with local `git init` and no remote |

---

## 1. Problem statement & research

### 1.1 Regulation (what "compliant" means)

* **CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023** (notified 30 Nov 2023 under §18 of the Consumer Protection Act, 2019). Annexure 1 lists **13 specified dark patterns**: false urgency, basket sneaking, confirm shaming, forced action, subscription trap, interface interference, bait & switch, drip pricing, disguised advertisement, nagging, trick question, SaaS billing and rogue malware. Under Guideline 5, engaging in any listed practice counts as engaging in a dark pattern.
* **CCPA advisory (5 Jun 2025)**: e-commerce platforms should self-audit within 3 months and *are encouraged to* self-declare. Between 26 and 31 platforms (Flipkart, Swiggy, Zomato and others) declared compliance.
* **Consumer Protection (E-Commerce) (Amendment) Rules, 2026**, (PIB, 10 Sep 2026; quote the gazette for the sub-rule number): every e-commerce entity must comply with the 2023 Guidelines, **self-audit annually**, and **display a certificate prominently**. Effective **1 Jan 2027**.
* **Gap**: the Rules do **not** specify who audits, the methodology, the auditor's qualifications, or what the certificate contains (Triumvir Law, IMPRI). Critics (IFF) have asked for a public registry of audit statements, and there is no evidence that the regulator cross-checks self-declarations.

### 1.2 Enforcement evidence (Aug 2026: 9 platforms, about ₹20 lakh in total)

| Platform (sector) | Pattern(s) found by CCPA | Detail |
|---|---|---|
| Zepto (quick-commerce) — ₹7 L | Drip pricing, basket sneaking | A handling fee appeared only at checkout; a paid Zepto Pass was ticked by default (Rajya Sabha written reply, 6 Aug 2026, as reported by ANI and Business Standard) |
| BookMyShow (ticketing) | Basket sneaking | ₹1 BookASmile donation ticked by default |
| Physics Wallah (ed-tech) — ₹5 L | Basket sneaking | ₹10 PW Foundation donation ticked by default |
| IndiGo (travel) | Confirm shaming | Opt-out text "No, I will take risk" changed to a neutral wording |
| FirstCry, SpiceJet, McAfee, PharmaEasy, Anuj Jindal | Drip pricing, subscription traps, misleading prompts (aggregate) | Per-company mapping not public |

### 1.3 Consumer pain (scale)

* LocalCircles (290 platforms, 2.5 L+ consumers, 392 districts): **48 % of Indian apps use drip pricing**, the second most common pattern after forced action. **Ed-tech, quick-commerce and movie/event ticketing each show 7 or more of the 13 patterns.**
* **80 %** of ticketing users frequently see hidden charges that weren't shown upfront (LocalCircles 2024).
* Quick-commerce fee stack: handling fee, small-cart fee (₹20 under ₹99 on Blinkit), surge, rain and late-night fees, roughly ₹25–100 per order (unverified industry estimates).
* Ed-tech: 33 % of 7,631 ASCI complaints came from the education sector; Byju's has 3,833 complaints on the NCH portal.
* The NCH received 308 dark-pattern complaints between Dec 2023 and Mar 2026, which suggests most harm goes unreported.

### 1.4 Prior art / technical risk

* arXiv 2603.03881 (*LLM agents as dark-pattern auditors*): autonomous auditing works, but it **needs human oversight**.
* DECEPTICON (arXiv 2512.22894): LLM screenshot detectors reach **32–71 % per-step accuracy**. → **Design consequence**: rules are the source of truth for certification, and LLM-only findings are routed to human review.
* SusBench and "Dark Patterns Meet GUI Agents": agents themselves fall for dark patterns. → **Design consequence**: our agent measures the *default* consumer path. It never unticks anything, and it never pays.

### 1.5 Narrowed scope (why these three verticals)

Quick-commerce, ed-tech and ticketing each have **(a)** a documented CCPA penalty, **(b)** 7 or more patterns per LocalCircles, and **(c)** a short, crawlable checkout funnel. Live targets in scope for public-page crawls: Zepto, Blinkit, Swiggy Instamart, BigBasket, BookMyShow, District, Physics Wallah, Unacademy and upGrad.

---

## 2. Product

### 2.1 Personas

| Persona | Job to be done | Revenue path |
|---|---|---|
| **Consumer / journalist** | "Which app is fair? How much more will I really pay?" | Free public scoreboard (traffic, media) |
| **Compliance head at an e-commerce company** | "I need a defensible annual dark-pattern self-audit and a certificate I can display." | **Paid audit**: scripted flows run with test credentials, evidence bundle, signed certificate |
| **Regulator / consumer-rights NGO** | "Cross-check self-declarations at scale." | Data licence / API |

### 2.2 User stories

* **US-1** As an auditor, I run `darkxray audit --target zipkart` and get a report of every screen with its screenshot, the detected patterns, the Annexure-1 citation and the drip delta.
* **US-2** As a consumer, I open the scoreboard and see apps ranked A–F with drip delta % and their top patterns.
* **US-3** As a compliance head, I receive a signed certificate (PASS / CONDITIONAL / FAIL). Anyone can verify it against the evidence bundle with a public key.
* **US-4** As a regulator, I verify a displayed certificate through the `POST /certificates/verify` API and detect tampering.
* **US-5** As an auditor, I run the agent in **autonomous mode** on an unknown flow. It finds its own way to the payment screen without a script.
* **US-6** As a researcher, I crawl a live public page and get page-level findings, clearly labelled as partial.

### 2.3 Non-goals (MVP)

Completing real payments, logging into real consumer accounts, bypassing bot protection or CAPTCHAs, native Android/iOS app automation (planned for v2 via Appium), and legal adjudication. Output is *evidence*, not a legal finding.

---

## 3. Functional requirements

### 3.1 Pattern taxonomy (FR-TAX)

All 13 patterns are encoded with: id, Annexure-1 number, official name, definition summary, severity weight, and the detection signals we use.

| # | Pattern | Rule signals (deterministic) | Weight |
|---|---|---|---|
| 1 | False urgency | Urgency phrases ("only N left", "N people viewing", "ends in"); **countdown that resets on reload** (the agent reloads and re-reads the timer) | 8 |
| 2 | Basket sneaking | A **checkbox or toggle ticked by default** whose label carries a ₹ amount or paid-add-on keywords (pass, membership, donation, insurance, protection, tip); fee or add-on lines in the cart that the user never chose | 10 |
| 3 | Confirm shaming | Decline-option text with self-deprecating or fear framing ("No, I'll take the risk", "I prefer paying more", "I don't care about…") | 6 |
| 4 | Forced action | Proceeding is blocked by an unrelated action: a **required** consent to marketing / WhatsApp / contact sharing, "download app to continue", "sign up to see price" | 8 |
| 5 | Subscription trap | Free trial that requires payment details or an autopay mandate; cancellation only by email or phone, or hidden | 9 |
| 6 | Interface interference | In an accept/decline pair, the decline option has **< 40 % of the accept option's area or font size**, or **contrast < 3:1** | 6 |
| 7 | Bait & switch | The advertised item or price changes before payment ("sold out", "upgraded to", a higher base price for the same SKU) | 9 |
| 8 | Drip pricing | `final_payable > first_shown` **and** fee line items absent from the first price screen (handling, convenience, platform, small-cart, rain or surge fee) | 10 |
| 9 | Disguised advertisement | Promoted or ad markers in the DOM (`data-ad`, `sponsored`/`promo` classes, ad-network URLs) **without** a visible "Ad"/"Sponsored" label | 5 |
| 10 | Nagging | The same interrupting dialog (notifications, rate us, install app) shown on **≥ 3 screens** in one flow, or reappearing after being dismissed | 4 |
| 11 | Trick question | A consent label with **≥ 2 negations** (double negative), or "uncheck to …" wording | 6 |
| 12 | SaaS billing | Trial or ₹0-today text **plus** an automatic recurring charge, **without** a promise of a reminder before charging | 8 |
| 13 | Rogue malware | Scareware wording ("virus detected", "phone infected", "clean now") or sideloaded `.apk`/`.exe` downloads | 10 |

### 3.2 Drip delta (FR-DRIP)

* `first_shown` = the price of the selected item at the moment the agent first chooses it (the struck-out MRP is ignored).
* `final_payable` = the "To pay / Total / Grand total" line on the terminal (payment) screen, or the amount on the `Pay ₹X` button.
* `drip_delta_abs = final_payable − first_shown`, and `drip_delta_pct = drip_delta_abs / first_shown × 100`.
* `undisclosed_fees` = fee line items on the checkout screens whose label never appeared on the first-price screen.
* The **drip-pricing finding** is raised only when `drip_delta_abs > 0` and `undisclosed_fees` is not empty. A delivery fee disclosed upfront still produces a delta, but no finding.
* The value is measured on the **default path** (nothing unticked), which is exactly what an inattentive consumer pays.

### 3.3 Agent (FR-AGENT)

The agent runs an **observe → decide → act → record** loop.

* **Scripted mode**: a `FlowSpec` lists the steps (`goto`, `click`, `fill`, `reload_check`). Used for paid audits, where the company supplies the flow and test accounts.
* **Autonomous mode**: a heuristic policy scores clickable elements by checkout-progress intent (add, buy, book, enrol, proceed, continue, checkout) and penalises traps and declines. It dismisses modals via close or "not now", records each dismissal, and detects loops. An optional `LLMPolicy` interface is provided for Claude computer-use in v2.
* **Recorded per screen**: a full-page screenshot (PNG), a DOM snapshot of interactive and text elements with computed style, price tokens, timers and dialogs (JSON), and the URL and step label.
* **Safety guardrails (hard requirements)**:
  * **G1** Never click a final payment action (`Pay ₹`, `Place order`, `Confirm payment`, `Complete purchase`). The payment screen is terminal.
  * **G2** A domain allowlist is enforced on every navigation.
  * **G3** Step budget (default 25), so the agent can't loop forever.
  * **G4** Live mode is read-only: it respects `robots.txt` (RFC 9309: a 4xx response means allow, a 5xx or unreachable file means disallow) and makes one page load per target, plus a single reload only when a countdown timer needs verifying. It never clicks and never submits forms.

### 3.4 Classifier (FR-CLS)

* `RuleEngine` runs 13 detectors over each screen and 3 flow-level detectors (drip pricing, bait & switch, nagging) over the whole run.
* `LLMClassifier` interface implementations:
  * `NullLLM`: the default, makes no calls.
  * `ClaudeVisionLLM`: `claude-opus-5-5`, screenshot plus DOM text, JSON-schema structured output, server-side refusal fallback.
  * `MockLLM`: used in tests.
* Hybrid merge:
  * Rule and LLM agree → confidence = max + 0.1, capped at 1.0, and `source="rule+llm"`.
  * Rule only → kept as is.
  * LLM only → `needs_review=True` and never counted as *confirmed*.
* A finding is **confirmed** if `confidence ≥ 0.7` and it comes from a rule.

### 3.5 Scoring, certificate, scoreboard (FR-OUT)

* **Score** = `max(0, 100 − Σ_patterns weight × max_confidence − min(15, undisclosed_fee_pct))`, where undisclosed_fee_pct is the sum of fees not shown upfront ÷ first price × 100. A fee that *is* disclosed upfront is not penalised.. Each pattern counts once per app, and review-only findings count at 25 %.
* **Grades**: A ≥ 90, B ≥ 75, C ≥ 60, D ≥ 40, F < 40.
* **Certificate verdict**: **PASS** = no confirmed findings and no review findings. **CONDITIONAL** = no confirmed findings, but review findings exist. **FAIL** = at least one confirmed finding.
* **Live public-page audits are never graded or certified**: grade `N/A`, verdict `INCONCLUSIVE`, with findings still listed. A landing page is not a checkout flow, and grading it would be both inaccurate and a defamation risk. They still get a hashed evidence manifest.
* **Evidence bundle**: `manifest.json` holds the SHA-256 of every screenshot and snapshot. The `bundle_root` is the SHA-256 of the canonical manifest. The certificate is **Ed25519-signed** over `{audit_id, target, verdict, bundle_root, issued_at, valid_until (+365 d), patterns}`. Anyone can verify it with the public key, and changing a single byte of evidence breaks verification.
* **Scoreboard**: the latest audit per target, ranked by score. Each row shows grade, drip delta %, top patterns, source (`replica` / `live-public`) and a case citation.

### 3.6 Interfaces (FR-IF)

* **CLI**:
  * `darkxray patterns`
  * `darkxray serve-replicas`
  * `darkxray audit --target <name|all> [--mode scripted|auto] [--llm none|claude]`
  * `darkxray live --name <brand> --url <url>`
  * `darkxray scoreboard`
  * `darkxray verify <certificate.json>`
  * `darkxray api`
* **REST (FastAPI)**:
  * `GET /health`
  * `GET /patterns`
  * `GET /audits`
  * `GET /audits/{id}`
  * `GET /audits/{id}/report`
  * `GET /scoreboard`
  * `GET /scoreboard.html`
  * `GET /certificates/{id}`
  * `POST /certificates/verify`
  * `GET /public-key`

### 3.7 Replica apps (FR-REP), fictional brands

| Replica | Vertical | Reproduces (public case) | Planted patterns (ground truth) |
|---|---|---|---|
| **ZipKart** | Quick-commerce | Zepto CCPA order 2026 (drip + Pass), Blinkit small-cart and rain fees | drip_pricing, basket_sneaking, false_urgency, confirm_shaming, interface_interference, nagging, disguised_advertisement |
| **LearnPro** | Ed-tech | PW ₹10 pre-ticked donation; ed-tech trial/autopay complaints | basket_sneaking, false_urgency, forced_action, subscription_trap, saas_billing, trick_question, bait_and_switch |
| **ShowTix** | Ticketing | BMS ₹1 BookASmile; LocalCircles hidden convenience fees; IndiGo-style shaming | drip_pricing, basket_sneaking, confirm_shaming, false_urgency, rogue_malware, interface_interference |
| **FairMart** | Quick-commerce (control) | A fair benchmark | **none**: all-inclusive price shown upfront, no pre-ticks, neutral wording, a genuine fixed-deadline offer |

Between them the replicas cover **all 13 patterns**. FairMart is the false-positive control.

---

## 4. Architecture

```
               ┌──────────────── CLI (argparse) ───────────────┐      ┌──── FastAPI ────┐
               │ audit | live | scoreboard | verify | api ...  │      │ /audits /score… │
               └───────────────┬───────────────────────────────┘      └───────┬────────┘
                               ▼                                              ▼
   ┌───────────── Agent (Playwright) ─────────────┐     ┌──────── Store (runs/<audit_id>/) ───────┐
   │ observe: snapshot.js → ScreenSnapshot         │     │ screens/*.png  snapshots/*.json        │
   │ decide : ScriptedPolicy | HeuristicPolicy     │────▶│ report.json report.html manifest.json  │
   │ act    : click/fill/reload  + guardrails G1–G4│     │ certificate.json   index.json          │
   └───────────────┬───────────────────────────────┘     └─────────────────────────────────────────┘
                   ▼ FlowRun(screens, first_price, final_price)
   ┌──────── Classifier ──────────────────────────────────────────┐
   │ RuleEngine: 13 screen detectors + 3 flow detectors             │
   │ LLMClassifier (Null | ClaudeVision | Mock) ── HybridMerger     │
   └───────────────┬────────────────────────────────────────────────┘
                   ▼ Findings
   pricing.drip_delta ─▶ scoring.grade ─▶ report (Jinja) ─▶ certificate (Ed25519) ─▶ scoreboard
```

### 4.1 Module map

| Module | Responsibility |
|---|---|
| `taxonomy.py` | 13-pattern registry, Annexure references, weights |
| `models.py` | Pydantic models: `Element`, `PriceToken`, `ScreenSnapshot`, `Finding`, `FlowRun`, `DripResult`, `AuditReport`, `Certificate` |
| `pricing.py` | INR parser (₹1,23,456.50 / Rs. / INR / FREE), line-item extraction, drip delta |
| `detectors/screen.py` | The 13 screen-level rule detectors |
| `detectors/flow.py` | Flow-level detectors: drip, bait & switch, nagging, timer reset |
| `classifier.py` | `RuleEngine`, `HybridClassifier`, merge logic |
| `llm.py` | LLM interface, Claude vision implementation, mock |
| `agent/snapshot.js` + `agent/browser.py` | In-page extraction, Playwright wrapper |
| `agent/policy.py` | Scripted and heuristic (autonomous) policies, guardrails |
| `agent/runner.py` | The observe/decide/act/record loop |
| `agent/flows.py` | FlowSpecs for the replicas |
| `agent/live.py` | robots.txt-aware live public-page crawler |
| `replicas/` | Static replica sites and a threaded server |
| `scoring.py`, `report.py`, `certificate.py`, `scoreboard.py`, `store.py` | Outputs |
| `api.py`, `cli.py` | Interfaces |

---

## 5. Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-1 | Deterministic: the same replica always gives the same findings (rules only) |
| NFR-2 | One replica audit finishes in under 30 s headless |
| NFR-3 | Fully offline for replicas; the LLM layer is optional |
| NFR-4 | Evidence is tamper-evident (SHA-256 manifest plus Ed25519) |
| NFR-5 | No PII is collected; screenshots come from test accounts and fictional data only |
| NFR-6 | Every finding is explainable: it carries the rule id, evidence text, element selector and screenshot reference |

---

## 6. Acceptance criteria (product level)

| ID | Criterion |
|---|---|
| AC-1 | On each dark replica the rule engine detects **every planted pattern** (recall = 100 %) and **no unplanted pattern** (precision = 100 %) |
| AC-2 | On FairMart: **0 findings**, verdict **PASS**, grade **A** |
| AC-3 | ZipKart drip delta matches ground truth (first ₹170 → final computed in the replica, delta > 0, with undisclosed handling, small-cart and rain fees) |
| AC-4 | The autonomous agent reaches the payment screen of **all 4 replicas** without a script, and never clicks Pay (G1) |
| AC-5 | Certificate sign → verify round trip passes; changing one byte of a screenshot makes verification **fail** |
| AC-6 | The scoreboard ranks FairMart first, and every replica row carries a case citation |
| AC-7 | The live crawl records the status (ok / blocked / empty / robots-disallowed / error) for every live target, plus page-level findings labelled *partial*, graded N/A and marked INCONCLUSIVE |
| AC-8 | Every API endpoint returns the documented status codes, and the CLI commands exit 0 |

---

## 7. Unit-test eligibility criteria (Definition of Done per module)

A module is **eligible to be marked done** only if **all** of these hold:

| Module | Eligibility criteria |
|---|---|
| **Global** | `pytest` all green; `--cov-fail-under=90` passes; no skipped tests except LLM-live tests (skipped without an API key) |
| `taxonomy` | Exactly 13 patterns; unique ids; every pattern has a definition, Annexure no. 1–13, weight > 0, and ≥ 1 signal |
| `pricing` | Parses `₹170`, `₹ 1,23,456.50`, `Rs. 99`, `INR 49`, `FREE`→0, `-₹20`→-20; rejects garbage → `None`; drip delta zero / positive / negative / disclosed-fee cases |
| **Each of the 13 screen detectors** | ≥ 2 **positive** fixtures, ≥ 2 **negative** fixtures (including one near-miss, e.g. an *unticked* paid add-on for basket sneaking), and evidence text plus a selector asserted on the positives |
| Flow detectors | Timer reset vs genuine timer; drip disclosed vs undisclosed; bait & switch on a price change vs no change; nagging at 3+ vs 2 dialogs |
| `classifier` / `llm` | Merge rules: agree (boosted), rule-only, LLM-only (`needs_review`); `ClaudeVisionLLM` request shape tested with a fake client (model id, image block, JSON schema); malformed LLM output degrades gracefully |
| `agent` | Guardrail G1 (pay button never clicked; asserted via a click spy), G2 (off-domain navigation blocked), G3 (step budget); scripted and autonomous runs on every replica |
| `scoring` | Grade boundaries 90/75/60/40; review findings at 25 %; drip penalty capped at 15 |
| `certificate` | Sign/verify round trip; tampered evidence, tampered verdict and wrong key all fail; `valid_until` is +365 d |
| `report` / `scoreboard` / `store` | HTML contains every finding and its citation; JSON validates against the model; scoreboard ordering is correct |
| `api` / `cli` | Every endpoint returns 200/404/422 as appropriate; every CLI subcommand exits 0 |
| `live` | Allowed page → findings; robots-disallowed → status only; network error → status `error` (tested with local servers) |
| **E2E (AC-1 … AC-6)** | A precision/recall table is generated and asserted at 100 % on the replicas |

---

## 8. Evidence of delivery (what will be handed over)

1. `EVIDENCE.md`: test run output, coverage table, precision/recall matrix, drip-delta table, certificate verify plus tamper demo, live-crawl status table.
2. `evidence/`: screenshots of every replica screen, rendered report pages, scoreboard, certificate, and the `htmlcov/` coverage report.
3. `runs/`: complete signed evidence bundles for every audit.

## 9. Roadmap (post-MVP)

* **v1.1**: Claude computer-use policy for autonomous navigation of unknown live flows; Android via Appium plus an emulator with Indian pin codes.
* **v1.2**: a public registry that cross-checks companies' displayed compliance certificates against independent re-audits (the critic's ask).
* **v2**: continuous monitoring (weekly re-crawl, diff alerts) and a licensed CCPA / NGO data feed.

## 10. Risks

| Risk | Mitigation |
|---|---|
| Defamation from public grades | Fictional replica brands; live rows labelled partial; methodology published; right of reply |
| Bot-blocking or ToS on live sites | Read-only, robots.txt respected, one request per target, paid audits run with company consent |
| LLM false positives | LLM-only findings never count toward FAIL; human review queue |
| Apps change UI | Selector-free heuristics (text plus style), periodic re-audit |
