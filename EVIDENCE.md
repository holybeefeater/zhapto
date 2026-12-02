# Evidence of Delivery: Dark-Pattern X-Ray (`darkxray`) v1.0

Generated **2026-12-01**. Everything below comes from real runs on this machine. The raw artifacts are in `evidence/` and `runs/`, and you can reproduce them with:

```bash
. .venv/bin/activate
python -m pytest -v --cov-report=html:evidence/htmlcov    # 200 tests + coverage gate
python scripts/generate_evidence.py                     # audits, live crawl, tamper demo, screenshots
```

---

## 1. Test suite (SPEC §7 global eligibility)

| Metric | Result | Bar | Status |
|---|---|---|---|
| Tests run | **200** | — | ✅ |
| Failures / errors / skipped | **0 / 0 / 0** | 0 | ✅ |
| Line coverage | **99.02 %** | ≥ 90 % (`--cov-fail-under=90`) | ✅ |
| Wall time | 72 s, including real Chromium E2E | — | — |

Raw output is in `evidence/test_run.log` and `evidence/junit.xml`. The browsable coverage report is `evidence/htmlcov/index.html`, with machine-readable data in `evidence/coverage.json`.

| Test file | # tests | What it proves |
|---|---|---|
| `test_detectors_screen.py` | 75 | All 13 detectors, each with ≥ 2 positive and ≥ 2 negative fixtures (including near-misses), contrast maths, and the registry |
| `test_policy_scoring.py` | 27 | Guardrails G1/G2, payment-screen detection, heuristic and scripted policies, grade boundaries, scoring, verdicts |
| `test_pricing.py` | 24 | INR parsing (₹ / Rs. / INR / FREE / negative / lakh format), garbage rejection, fee/add-on/total classification, drip delta |
| `test_e2e_replicas.py` | 22 | AC-1 … AC-6 driven in real Chromium, in scripted **and** autonomous mode |
| `test_agent_guardrails_live.py` | 15 | G1 (never pays), G2 (off-domain link **and** JS navigation blocked), G3 (step budget), modal Escape, robots.txt rules, live statuses |
| `test_classifier_llm.py` | 9 | Hybrid merge rules, malformed-LLM tolerance, Claude request shape (model `claude-opus-5-5`, image block, JSON schema, refusal fallback) |
| `test_api_cli.py` | 9 | Every REST endpoint (200/404/422) and every CLI command (exit codes 0/1/2) |
| `test_certificate_store_report.py` | 8 | Ed25519 sign/verify, one-byte tamper, forged verdict, wrong key, +365-day validity, store, HTML |
| `test_detectors_flow.py` | 8 | Drip (disclosed vs undisclosed), price-switch bait, nagging (≥ 3 vs 2 screens) |
| `test_taxonomy.py` | 3 | Exactly 13 patterns with Annexure numbers 1–13, all fields complete |

### Per-module coverage

| Module | Cover | Module | Cover |
|---|---|---|---|
| detectors/screen.py | 100 % | agent/runner.py | 98.3 % |
| pricing.py | 100 % | agent/policy.py | 98.5 % |
| classifier.py | 100 % | agent/live.py | 100 % |
| llm.py | 100 % | agent/browser.py | 87.5 % |
| certificate.py | 98.6 % | api.py | 100 % |
| scoring.py | 100 % | cli.py | 100 % |
| report.py | 100 % | store.py | 98.2 % |
| models.py / taxonomy.py | 100 % | detectors/flow.py | 98.0 % |

---

## 2. Acceptance criteria (SPEC §6)

| ID | Criterion | Result | Proven by |
|---|---|---|---|
| AC-1 | 100 % precision and recall on every dark replica | ✅ 8/8 runs (3 dark replicas + the control × 2 modes) | `test_ac1_ac2_precision_recall_100[*]`, `evidence/ground_truth_matrix.json` |
| AC-2 | FairMart control: 0 findings, PASS, grade A | ✅ both modes, score 100.0 | `test_ac2_fairmart_control_passes` |
| AC-3 | Drip delta matches ground truth | ✅ exact for all 4 | `test_ac3_drip_delta_matches_ground_truth[*]` |
| AC-4 | Autonomous agent reaches payment on all 4 replicas and never pays | ✅ 4/4 | `test_ac4_autonomous_reaches_payment_and_never_pays[*]` |
| AC-5 | Certificate verifies; a one-byte change breaks it | ✅ | `test_ac5_*`, `evidence/tamper_demo.txt` |
| AC-6 | Scoreboard ranks FairMart first, every row cites its case | ✅ | `test_ac6_*`, `evidence/screens/scoreboard.png` |
| AC-7 | Live crawl records a status for every target, labelled partial | ✅ 9/9 targets | `test_live_*`, table §5 |
| AC-8 | API status codes and CLI exit codes | ✅ | `test_api_cli.py` |

### 2.1 Ground-truth matrix (detected vs planted patterns)

| Replica (fictional) | Mode | Planted | Detected | Missed | False + | Precision | Recall |
|---|---|---|---|---|---|---|---|
| ZipKart (quick-commerce) | scripted | 7 | 7 | 0 | 0 | 1.00 | 1.00 |
| ZipKart | autonomous | 7 | 7 | 0 | 0 | 1.00 | 1.00 |
| LearnPro (ed-tech) | scripted | 7 | 7 | 0 | 0 | 1.00 | 1.00 |
| LearnPro | autonomous | 7 | 7 | 0 | 0 | 1.00 | 1.00 |
| ShowTix (ticketing) | scripted | 6 | 6 | 0 | 0 | 1.00 | 1.00 |
| ShowTix | autonomous | 6 | 6 | 0 | 0 | 1.00 | 1.00 |
| FairMart (control) | scripted | 0 | 0 | 0 | 0 | 1.00 | 1.00 |
| FairMart | autonomous | 0 | 0 | 0 | 0 | 1.00 | 1.00 |

Between them the replicas cover **all 13** Annexure-1 patterns (`test_replicas_cover_all_13_patterns`).

### 2.2 Drip delta (first price shown → final price payable, default consumer path)

| Replica | First shown | Final payable | Drip delta | Undisclosed fees found | Disclosed fees | Drip finding? |
|---|---|---|---|---|---|---|
| ZipKart | ₹170 | ₹255 | **+₹85 (50.0 %)** | Handling ₹11, Small cart ₹25, Rain ₹20 | — | ✅ yes |
| ShowTix | ₹250 | ₹305.40 | **+₹55.40 (22.2 %)** | Convenience ₹30, GST on convenience ₹5.40 | — | ✅ yes |
| LearnPro | ₹99 | ₹1,009 | +₹910 (919 %) | — (the jump comes from **bait & switch** to ₹999 plus a ₹10 pre-ticked donation) | — | no (classified as bait & switch and basket sneaking) |
| FairMart | ₹68 | ₹93 | +₹25 (36.8 %) | — | Delivery ₹25 (shown upfront) | no: the fee was disclosed |

FairMart shows that the delta alone is not the violation. Only fees that were **hidden upfront** count as drip pricing.

### 2.3 Audit results

| Replica | Score | Grade | Verdict | Agent time | Screens |
|---|---|---|---|---|---|
| FairMart (control) | 100.0 | A | PASS | 4.0 s | 3 |
| LearnPro | 50.7 | D | FAIL | 4.5 s | 4 |
| ZipKart | 42.6 | D | FAIL | 4.7 s | 3 |
| ShowTix | 41.5 | D | FAIL | 4.9 s | 5 |

NFR-2 (< 30 s per audit) is met: every audit took ≤ 5 s.

---

## 3. Tamper-evidence demo (`evidence/tamper_demo.txt`)

```
certificate DXC-4AE7A0CE9CE9 for zipkart-20261201T073554-e261 (verdict FAIL, grade D)
bundle_root = 7b15fc321f54ef687178c8d9571129b6bba3154f19afab56a46e365265b75f35
[1] verify original bundle            -> valid=True problems=[]
[2] flip 1 byte of 01_cart.png        -> valid=False problems=['evidence bundle altered: expected root 7b15fc321f54ef68…, found a0fe366f7f421fc9…']
[3] forge verdict FAIL->PASS          -> valid=False problems=['signature invalid: certificate fields were altered or signed by another key']
[4] restore byte, verify again        -> valid=True problems=[]
```

Auditor public key (Ed25519): `s3QFwmT6TvGI3EoFztkjdTa8Ng5tvPamEOI6MOktWa4=`. The private key lives in `keys/`, which is git-ignored.

---

## 4. Guardrail evidence

| Guardrail | Test | Observed |
|---|---|---|
| G1: never click Pay | `test_g1_act_refuses_pay_button_and_page_is_not_paid`, `test_ac4_*` | `GuardrailViolation: G1`; the page's `data-paid` attribute is never set; no action is taken on any payment screen |
| G2: domain allowlist | `test_g2_offsite_link_blocked`, `test_g2_js_navigation_aborted_by_route`, `test_g2_start_url_outside_allowlist` | Links refused before the click; JS `location.href` aborted at the network layer |
| G3: step budget | `test_g3_step_budget` | Stops after exactly `max_steps` screens |
| G4: live is read-only and honours robots | `test_robots_rules`, `test_live_robots_disallowed_does_not_load` | Disallowed path → no page load |

---

## 5. Live public-page crawl (real internet, read-only, 2026-12-01)

| Target | URL | robots.txt | Result | Elements captured | Findings |
|---|---|---|---|---|---|
| Physics Wallah | pw.live | allows | **ok (HTTP 200)** | 413 | none on landing page |
| upGrad | upgrad.com | allows | **ok (HTTP 200)** | 440 | none on landing page |
| Unacademy | unacademy.com | allows | **ok (HTTP 200)** | 45 | none on landing page |
| District | district.in | allows | **ok (HTTP 200)** | 40 | none on landing page |
| BookMyShow | in.bookmyshow.com | allows | blocked (HTTP 403, bot wall) | 2 | — |
| Blinkit | blinkit.com | HTTP 403 (treated as allow per RFC 9309) | blocked (HTTP 403, "access denied") | 0 | — |
| BigBasket | bigbasket.com | allows | blocked (HTTP 403) | 0 | — |
| Zepto | zeptonow.com | allows | empty page (HTTP 202, app-first) | 0 | — |
| Swiggy Instamart | swiggy.com/instamart | allows | empty page (HTTP 202) | 0 | — |

**How to read this.** Live rows are **not graded** (grade N/A, verdict INCONCLUSIVE) and **never certified**. Dark patterns sit in the *checkout* flow, which needs a login, OTP and an Indian pin code. That is exactly why the paid-audit path runs scripted flows with test accounts the company supplies. The crawl proves that the agent, proxy, robots handling and evidence capture work against production sites. Screenshots are in `evidence/screens/live_*.png`.

---

## 6. Visual evidence (`evidence/screens/`)

| File | Shows |
|---|---|
| `scoreboard.png` | Public scoreboard: FairMart A, then the D-grade replicas, then 9 live rows (N/A, partial) |
| `report_zipkart.png` and the other `report_*.png` | Full audit reports: KPI row, drip table, pattern table with Annexure citations, per-screen findings next to screenshots |
| `certificate_zipkart.png`, `certificate_fairmart.png` | Signed yearly self-audit certificates (FAIL vs PASS) |
| `agent_<replica>_NN_<step>.png` | Every screen the agent recorded, e.g. `agent_zipkart_01_cart.png` (pre-ticked ZipPass, faint shaming link, fee stack, nagging modal) |
| `live_<app>.png` | Live landing-page captures |

The API demo transcript (`evidence/api_demo.json`) has real responses from `/health`, `/patterns`, `/scoreboard`, `/audits/{id}`, a 404, `/certificates/{id}`, `/public-key`, and `POST /certificates/verify` for both a genuine certificate (valid) and a forged one (invalid).

---

## 7. Known limitations (being honest)

1. **Replica precision and recall are an engineering test, not a field accuracy claim.** The replicas were written alongside the detectors. Field accuracy on real checkout flows still has to be measured on labelled audits; the research cites 32–71 % for LLM-only detection, which is why rules gate certification.
2. **Live coverage is landing pages only.** Checkout on Zepto, Blinkit and Instamart is app-first or behind OTP, and BookMyShow, Blinkit and BigBasket block headless bots. v1.1 adds Android emulation and company-provided test accounts.
3. **A checkbox state alone can't prove who ticked it.** The agent never touches optional boxes, so any ticked paid add-on in a recording was pre-ticked. A human operator would need to keep to that rule too.
4. **The Claude vision layer is implemented and unit-tested with a fake client**, but it was not run against the live API here because the environment has no API key. Run with `--llm claude` once `ANTHROPIC_API_KEY` is set.
5. **The 2026 amendment's obligations come from the PIB release of 10 September 2026** (yearly self-audit, displayed certificate, from 1 January 2027). The sub-rule number is not in that release; check the gazette text before quoting a number in legal material. Every figure on the site is listed with its source on /sources/.

## 2 December 2026: sources, audit brief, self-audit walk

### Every figure linked to its source
`web/src/lib/sources.ts` holds each claim with its links; `<Cite>` shows a "Govt" or "Study" tag next to the fact and links to the record. `/sources/` lists all of them with how to check each one.

| Claim on the site | Source | Change made |
|---|---|---|
| 13 dark patterns, notified 30 Nov 2023 | PIB release 1983994; consumeraffairs.nic.in; ccpa.doca.gov.in | linked |
| Yearly self-audit + displayed certificate from 1 Jan 2027 | PIB release 2308759 (10 Sep 2026); e-Gazette | "Rule 4(15)" label removed: the sub-rule number is not in the release |
| Self-audit advisory, 5 Jun 2025 | PIB release 2134765 | linked |
| 9 platforms, about ₹20 lakh; Zepto ₹7 lakh | Rajya Sabha written reply, 6 Aug 2026 (sansad.in search), as reported by ANI and Business Standard | "₹170 billed ₹177.44" removed: no source found |
| PhysicsWallah ₹5 lakh, McAfee ₹1 lakh | PIB release 2268302 (3 Jun 2026) | added |
| 48% drip pricing | LocalCircles, May 2025: 109 of 228 platforms (not government) | corrected from "290 platforms" |
| Helpline 1915 / 88000 01915 | consumerhelpline.gov.in | linked |

The four replica audits were re-run and re-signed with the same auditor key (public key `s3QFwmT6…Wa4=`) so their case notes and certificate standard carry the corrected wording; `darkxray verify` returns `"valid": true`.

### Audit request form
The form fields were inheriting the 48% line-field section's `.field` styles (720px tall, centred). The section now uses `.linefield`; the form is a ruled "audit brief" (company, email, apps, flows, plan, notes). Screenshots: `evidence/site-2026-12-02/companies-*.png`.

### Self-audit walk (extension 1.0.4)
Popup: Start an audit walk → Add this screen (screenshot + 13 checks + bill, SHA-256 per screenshot) → Download report (HTML + JSON). Guide: `/self-audit/` (Zepto as the worked example).
`scripts/sample_self_audit.py` recorded a real walk on the ZipKart replica with the extension: `evidence/self-audit/self-audit-zipkart.html` and `.json`, 3 screens, 5 patterns found, 1 to check, ₹170 → ₹255. Tests: `test_self_audit_walk_records_screens_and_builds_a_report` (e2e), `extension/tests/report.test.mjs` (3).

## 2 December 2026 (later): orders, statuses, ad blockers, examples, Android

| Ask | Done | Proof |
|---|---|---|
| Two orders added together (₹101+₹235+₹215 vs ₹151) | Each screenshot with a total is its own bill; ₹-as-2 misreads solved per bill; same-order shots merge | `web/tests/scan.test.mjs` "two different orders…" (₹101+₹35+₹15=₹151, ₹180+₹5=₹185) |
| Found / Check this / Not seen | Key shown on scanner, /patterns/, extension panel, popup, reports and the app | screenshots in `evidence/site-2026-12-02/` |
| Back to the top on a new scan | `reset()` scrolls to top | `test_scan_another_bill_goes_back_to_the_top` |
| Ad blocker | Bait element hidden by cosmetic filters → warning on row 09 and in evidence | `test_ad_blocker_is_detected_and_explained`, `checklist.test.mjs` |
| Example per pattern | /patterns/: 4 real Blinkit screenshots (address blurred), 13 replica captures by `scripts/pattern_gallery.py` with the extension reporting each | `web/public/examples/replica/manifest.json` |
| App level | Android app: bubble, opt-in live reader, share target; no INTERNET permission (verified with `aapt2 dump permissions`) | `android/` unit tests 5/5, lint 0 errors, `evidence/android/result-screen.png` (app result page on real Blinkit text) |
| iPhone | Back Tap + Shortcut steps on /scan/ | page screenshot |

Not verified here: the Android app on a real phone or emulator (no hardware acceleration in this container). The APK,
its unit tests, lint and its result page with the shared engine are verified; the bubble, live reader and share flows
need a device test.
