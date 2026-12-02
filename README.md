# Dark-Pattern X-Ray (`darkxray`)

A computer-use agent that walks checkout flows on Indian quick-commerce, ed-tech and ticketing apps. It records every screen and classifies it against the **13 dark patterns in Annexure 1 of the CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023**. It also measures the **drip delta**, the gap between the first price shown and the final price payable, and issues a tamper-evident, Ed25519-signed audit certificate in the style of **the 2026 yearly self-audit rule of the E-Commerce (Amendment) Rules, 2026**.

* PRD and technical spec: [`SPEC.md`](SPEC.md)
* Proof of delivery (tests, coverage, accuracy matrix, tamper demo, live crawl): [`EVIDENCE.md`](EVIDENCE.md)

## Quick start

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -e ".[test,llm]"
```

If Chromium isn't already provided, install the Playwright browser:

```bash
python -m playwright install chromium
```

```bash
darkxray patterns
```

```bash
darkxray audit --target all --mode scripted
```

```bash
darkxray audit --target zipkart --mode auto
```

```bash
darkxray live --name all
```

```bash
darkxray scoreboard
```

```bash
darkxray verify runs/<audit_id>/certificate.json --public-key keys/auditor_ed25519.pub
```

```bash
darkxray api --port 8000
```

```bash
darkxray serve-replicas --port 8765
```

| Command | What it does |
|---|---|
| `patterns` | List the 13 CCPA patterns |
| `audit --mode scripted` | Audit all 4 replica apps along their scripted flows |
| `audit --mode auto` | Autonomous agent: no script, finds its own way to the payment screen |
| `live` | Read-only, robots.txt-aware crawl of 9 real Indian apps (partial, ungraded) |
| `scoreboard` | Build `runs/scoreboard.html` and `runs/scoreboard.json` |
| `verify` | Verify a certificate's signature and its evidence bundle |
| `api` | REST API (`/audits`, `/scoreboard`, `/certificates/verify`, …) |
| `serve-replicas` | Browse the replica apps yourself |

Add `--llm claude` to `audit` to add the Claude vision second opinion. It needs `ANTHROPIC_API_KEY`. LLM-only findings are always marked "needs review" and never cause a FAIL.

## Tests

```bash
python -m pytest
```

The suite has 200 tests, including real-Chromium E2E runs, and enforces ≥ 90 % coverage (currently 99 %).

```bash
python scripts/generate_evidence.py
```

This regenerates `runs/` and `evidence/`.

## Layout

```
src/darkxray/
  taxonomy.py         13 CCPA patterns (Annexure refs, weights)
  pricing.py          INR parsing, fee/add-on classification, drip delta
  detectors/          screen.py (13 rule detectors) + flow.py (drip, price-switch, nagging)
  llm.py classifier.py  Claude vision layer + hybrid merge
  agent/              snapshot.js, browser, policy (guardrails G1–G3), runner, live crawler (G4), flows
  replicas/sites/     ZipKart, LearnPro, ShowTix (fictional dark replicas) + FairMart (fair control)
  scoring.py report.py certificate.py store.py audit.py api.py cli.py templates/
tests/                200 tests + fixtures
scripts/              generate_evidence.py
```

Replica brands are fictional. Each one cites the public enforcement case it reproduces. Reports are technical evidence, not legal determinations.
