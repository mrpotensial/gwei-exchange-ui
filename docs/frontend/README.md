# Frontend docs

These docs describe the Fusion frontend: the v2 app in `src/fusion` with its routes in `src/app/(fusion)`. They describe the code as it is, not the plan. This file is the entry point. It says what each doc covers, how to read them, how to run the app and where the open items are.
Linear ticket: STE-80.

## What the docs cover

The docs cover the shell, the design kit, the data layer and the endpoints. They also cover Turnkey login, how the app signs a transaction, and one doc for each page. They are for three readers. A frontend developer adds or changes a screen. A backend developer builds the endpoints that the mock services wait for. A reviewer checks the build against the boards.
The scope is the frontend only. Limit orders and alerts default to `mock` in development and `off` in production. Lend defaults to `live`. See 03-data-layer.md for the other services and 04-endpoints.md for the endpoint specs.

## How to read them

1. Read 01-architecture.md first. It holds the routes, the shell, the overlays and the rules for a section page.
2. Read 03-data-layer.md before you touch a hook or a service. Read 02-design-system.md before you touch a component.
3. Read the doc of your section. Every section doc has the same parts: Routes, Components, Data, States, Backend integration, Rules and Open items. See TEMPLATE.md.
4. Read 04-endpoints.md and 05-turnkey.md if you work on the backend, on login or on transaction signatures.
5. Read GLOSSARY.md for the terms. Read STYLE.md before you write: every doc follows the STE-80 rules.

## Design source

The boards and the board docs record the design. The code under `src/` defines the current site. The boards live in `design-v2/` (the board docs are in `design-v2/docs/`). The folder `design-v2/` is git-excluded in `.git/info/exclude`. It exists on the build machine only. A clone of the repository does not have it. The docs here name a board when a reader needs the design detail. They never copy the board docs.

## All docs

The column "STE" is the share of sentences with no flag in `python3 docs/tools/ste_check.py -v`. Every doc must stay at 100%.

| No. | File | What it covers | STE |
|---|---|---|---|
| 00 | README.md | This file: the index, the route map, how to run the app and where the open items are. | 100.0% |
| 01 | 01-architecture.md | Routes, redirects, providers, the shell, the overlays, the stores and the rules for a section page. | 100.0% |
| 02 | 02-design-system.md | Tokens, fonts, glass, the primitives, the toast API and the format helpers. | 100.0% |
| 03 | 03-data-layer.md | The 14 services, the modes, the scenarios, the adapters, the hooks and the write plans. | 100.0% |
| 04 | 04-endpoints.md | Every HTTP endpoint the frontend calls, the proxies, and the endpoints the backend must build. | 100.0% |
| 05 | 05-turnkey.md | Login, passkeys, wallets, transaction signatures, the dashboard settings and the security rules. | 100.0% |
| 06 | 06-run-and-test.md | How to run the app, see every state with mock data, and check your work. | 100.0% |
| 10 | 10-markets.md | Markets page, search overlay, quick buy and the footer ticker. | 100.0% |
| 11 | 11-trade.md | Trade page: chart, order book, account tables, token info, token select and the deprecated pair select. | 100.0% |
| 12 | 12-ticket.md | The order ticket (Pro) and the swap card (Lite), and the state function behind them. | 100.0% |
| 13 | 13-limit.md | Limit order tables, the order funds card and the limit toasts. | 100.0% |
| 14 | 14-alerts.md | Price alert panel, alert list and alert toasts. | 100.0% |
| 15 | 15-faucet.md | The test token faucet. | 100.0% |
| 16 | 16-lend.md | The Lend list. | 100.0% |
| 17 | 17-lend-detail.md | The Lend detail page and its action form. | 100.0% |
| 18 | 18-portfolio.md | Portfolio page, Deposit and Withdraw overlays. | 100.0% |
| 19 | 19-login.md | Login overlay, Welcome overlay and the OAuth return page. | 100.0% |
| 20 | 20-settings.md | Settings page, wallet backup, passkeys and linked accounts. | 100.0% |
| 21 | 21-global.md | Account menu, network menu, connection status, error pages, install dialog, presets and slippage. | 100.0% |
| 90 | 90-open-items.md | Every open item and owner question from every doc, grouped by area. | 100.0% |
| 91 | 91-review.md | The review of the frontend: how it ran, the 42 confirmed findings, the 7 rejected findings and the open follow-ups. | 100.0% |
| | GLOSSARY.md | The approved terms. | 100.0% |
| | STYLE.md | The STE-80 rules for text. | Not checked |
| | TEMPLATE.md | The template of a section doc. | Not checked |

## Section to route map

| Section | Doc | Routes and overlays | Code |
|---|---|---|---|
| Shell | 01, 21 | Every route. Layout `src/app/(fusion)/layout.tsx`. | `src/fusion/shell` |
| Markets | 10 | `/markets`, the search overlay, the footer ticker | `src/fusion/sections/markets` |
| Trade | 11 | `/trade`, `/trade/[base]`, the token select, the pair select (deprecated) | `src/fusion/sections/trade` |
| Ticket | 12 | Mounted in `/trade/[base]` | `src/fusion/sections/ticket` |
| Limit | 13 | Mounted in `/trade/[base]` and `/portfolio`. Toasts on every route. | `src/fusion/sections/limit` |
| Alerts | 14 | The bell on `/trade/[base]`, `/settings`, `/settings/alerts`. Toasts on every route. | `src/fusion/sections/alerts` |
| Faucet | 15 | `/faucet` | `src/fusion/sections/faucet` |
| Lend | 16 | `/lend` | `src/fusion/sections/lend` |
| Lend detail | 17 | `/lend/[market]` | `src/fusion/sections/lend-detail` |
| Portfolio | 18 | `/portfolio`, the Deposit overlay, the Withdraw overlay | `src/fusion/sections/portfolio` |
| Login | 19 | `/auth/return`, the login overlay, the Welcome overlay | `src/fusion/sections/login` |
| Settings | 20 | `/settings`, `/settings/[section]` | `src/fusion/sections/settings` |
| Global | 21 | The error pages, the presets overlay, the slippage overlay, the install overlay, the update overlay | `src/fusion/sections/global` |
| Data layer | 03, 04, 05 | None. The hooks are in `src/fusion/data/hooks`. | `src/fusion/data` |
| Design kit | 02 | `/dev/kit` | `src/fusion/ui` |
| Old app | 01 | `/v1/...` in development only | `src/app/v1` |

The route `/` redirects to `/markets`. The old paths `/market`, `/home`, `/spot`, `/swap`, `/lend-market` redirect to the new paths. See "Redirects" in 01-architecture.md.

## Run the app

1. Run `pnpm install`.
2. Create `.env.local` from `.env.example`. Ask the main developer for the values. Never commit the file and never print it.
3. Run `pnpm dev`. The app opens at `http://localhost:3000`.
4. Open `/markets`.

A production build uses `pnpm build`. It ignores the local mode and scenario keys but reads `NEXT_PUBLIC_FUSION_DATA`. The `/v1` layout calls `notFound()` in production. See 06-run-and-test.md for the screenshot tools and the checks.

## Data modes in development

Every service has a mode: `live`, `mock` or `off`. The defaults are in `src/fusion/data/registry.ts`. Two keys in `localStorage` override them in development. A production build never reads them. Reload the page after a change.

| Key or variable | Example | Effect |
|---|---|---|
| `fusion:data` | `{"*":"mock"}` | Sets the mode of each service. The key `*` sets all of them. |
| `fusion:scenario` | `{"auth":"loggedIn","lend":"risk"}` | Picks the mock scenario of a service. |
| `NEXT_PUBLIC_FUSION_DATA` | `limit=live,alerts=mock` | Sets the modes at build time. |
| `NEXT_PUBLIC_FAUCET_ENABLED` | `false` | Hides the Faucet tab, `/faucet` and every "Get test tokens" button. |
| `?__overlay=search` | `/markets?__overlay=search` | Opens an overlay when the page loads. |

All services on mock data, logged in as the board user "zee": set `fusion:data` to `{"*":"mock"}` and `fusion:scenario` to `{"auth":"loggedIn"}`. Set `{"auth":"loggedOut"}` for the logged-out state. The scenarios of each service are in the States table of its section doc.

## Where the open items are

- `90-open-items.md` lists every open item and owner question, grouped by area, with the doc each one comes from.
- `91-review.md` records the review of 2026-10-08 and the status of each defect.
- Each section doc ends with its own "Open items" part. That part holds the full text.
- `design-v2/build/OWNER-QUESTIONS.md` holds the questions that the build collected for the owner. 90-open-items.md repeats them. That folder is git-excluded.
