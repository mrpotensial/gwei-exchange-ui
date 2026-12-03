# Section doc template (frontend)

File: `docs/frontend/NN-<section>.md`. Write it in STE-80 (see STYLE.md). Use the terms in GLOSSARY.md.
Check it with `python3 docs/tools/ste_check.py -v docs/frontend/NN-<section>.md`. Keep 100% clean.
These docs describe the code. The board docs in `design-v2/docs/` describe the designs. Do not copy them: link to
the board doc entry when a reader needs the design detail.

```
# NN. <Section name>

<2 to 4 sentences: what this part of the app does, which routes it owns and who uses it.>

## Routes
| Route | File | Desktop board | Mobile board |
|---|---|---|---|
| `/lend` | `src/app/(fusion)/lend/page.tsx` | L2-Lend | L2-Lend-Mobile |

## Components
| Component | File | What it does |
|---|---|---|

## Data
| Value or action | Service method | Mode today | Source |
|---|---|---|---|
| Market list | `lend.markets()` | live | `GET /api/lending` |
| Supply | `lend.supply()` | live | Pool `supply` through the session key |
| Rate history | `lend.rateHistory()` | mock | Endpoint needed: see 03-endpoints.md |

## States
| State | How to see it | Board |
|---|---|---|
| Loading | Scenario `{"lend":"loading"}` | N-Lend-Loading |

## Backend integration
<Numbered steps for the backend developer: which endpoint to build, which adapter file to change, which flag to
set. One instruction in each step.>

## Rules
<The owner rules that the code enforces in this section, and where the code enforces them.>

## Open items
<Gaps, placeholders and decisions that stay open. Write "None." if there are none.>
```

## Words for code
- Write file paths and identifiers in backticks: `lend.supply()`, `src/fusion/data/registry.ts`.
- Use "the code" or the component name as the subject: "`LendList` shows the markets." Do not write "we".
- Use "returns", "calls", "reads", "writes", "shows", "hides", "sets". Do not use "renders", "displays".
