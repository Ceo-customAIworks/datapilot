# DataPilot talk track — 2-minute walkthrough + 5-minute demo

Numbers below are live-verified (`./scripts/demo_scenario.sh` on an
isolated backend, `xai/grok-3-mini`, all answers attempts: 1).
If a number differs on the day, read the live answer — never the script.

## 2-minute project walkthrough (interview round)

- **Why it existed (20s).** Ad-hoc questions about CSVs can't be hardcoded:
  every new column, table, and phrasing needs a new template. Analysts
  wait on tickets; non-technical teams can't self-serve at all.
- **The design (40s).** A six-stage pipeline: schema briefing (columns,
  types, 3 sample rows) → constrained generation (DuckDB, no writes,
  capped outputs) → SQL extraction → read-only guarded execution →
  self-correction loop (failed SQL + DB error fed back, max 3 attempts) →
  auditable answer (SQL, rows, attempts, model, latency, tokens).
  Trade-off made explicit: the full schema goes in the prompt, so wide
  schemas (~10+ tables) will need retrieval next — listed in the roadmap,
  not hidden.
- **What broke (30s).** Early prompts let comment-prefixed writes slip past
  the guard (`-- hi\nDROP TABLE t`). Fixed in code, not in the prompt:
  the guard strips comments and splits top-level statements before
  checking the first keyword — with bypass tests to prove it.
- **The result (15s).** English in, audited SQL out: 244 bills grouped
  (Sun 3.26 on top), filtered counts (46 large parties), top-5 bills,
  a zero-config JOIN (Engineering 96750.0), honest declines, blocked
  writes. 56 backend tests, CI-gated.
- **What I'd change (15s).** Subprocess sandbox replacing the regex guard,
  schema retrieval for wide schemas, an eval harness to compare models.

## 5-minute live demo (recruiter / hiring manager)

| Time | Do | Say |
|---|---|---|
| 0:00 | Open `http://localhost:3000`, green "backend live" pill | "Plain English in, audited SQL out — watch the receipts." |
| 0:30 | Click **Start the walkthrough**, Next → 244 bills load | "Every answer from here runs against that live table." |
| 1:00 | Money question → bar chart (Sun 3.26 top) | "Zero SQL typed. The chart is free — name-plus-number renders itself." |
| 1:45 | Filtered count → 46; top-5 bills | "Sample rows keep it honest: `size >= 4`, not a guessed column." |
| 2:30 | HR JOIN → Engineering 96750.0 | "Two new tables, zero config — the join falls out of the briefing." |
| 3:15 | Weather question → `-- CANNOT_ANSWER` | "Declining is designed. A wrong query looks confident; this stops you." |
| 3:45 | `DROP TABLE tips` → 400 read-only | "Prompts suggest, code enforces." |
| 4:15 | Pipeline tab: stages that fired glow green | "One fuzzy step, five verifiable ones — click any node." |
| 4:45 | Close: case study + roadmap + MIT | "Limits stated up front. Keyboard's yours." |

Backup plan: no backend or no key → the tour shows canned SQL with a
"live run needs key" badge; `./scripts/demo_scenario.sh` output and the
<3-minute screen recording cover dead wifi. Offline slides still read
top to bottom (no-JS fallback in `docs/slides.html`).
