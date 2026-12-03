# 91. Review of the frontend

This file records the review of the Fusion frontend on 2026-10-08. It lists the scope, the method, the confirmed findings, the rejected findings and the status of each. It also lists the findings that the skeptics rejected.
Linear ticket: STE-80. The raw data is in `design-v2/build/review/opus-review.json` and `design-v2/build/review/fix-groups.json`. `design-v2` is git-excluded, so those files exist on the build machine only.

## What the review covered

The review read the code of the Fusion frontend: `src/fusion`, the routes in `src/app/(fusion)` and the proxy routes in `src/app/api`. It also read the docs in `docs/frontend`. It did not run a live broadcast and it did not use a real Turnkey organization.
Four areas had one reviewer each.

| Area | What the reviewer checked |
|---|---|
| Security | Transaction signatures, sessions, the proxies, the caches, the content security policy and the dev only switches. |
| Money and chain | The write plans, the ticket, the Lend form, the Withdraw dialog, the health factor and the quote route. |
| Data layer | The services, the adapters, the hooks, the proxies, the cache keys and the locks while a plan runs. |
| UI and docs | The product rules, React and Next use, accessibility, performance and the docs. |

## How the review ran

1. Four Opus reviewers read the code, one for each area in the table above. Each reviewer ranked its findings by impact.
2. An Opus skeptic tested each defect against the code. The skeptic confirmed it, changed its severity or rejected it.
3. The review found 49 defects. The skeptics confirmed 42 and rejected 7.
4. The plan had a Codex second review. The owner skipped it, because the model `gpt-6.1-sol` is not available with the current Codex login.
5. Four fix groups worked on the 40 findings that the frontend can fix: writes core, ticket money, proxies and data, and Lend and UI. Two findings stay open by design.

The reviewers did not open a browser for most checks. Each fix group ran the type check and the check scripts near its code. Section "Open follow-ups" lists what the fix groups could not finish.

## Confirmed findings

The "ID" column holds the area and the number that the reviewer gave. The number is not unique across areas. The column "Status" has two values. "Fixed" means the fix is in the code and the docs. "Open" means a follow-up remains.

| ID | Severity | Area | Finding | Status | Fix |
|---|---|---|---|---|---|
| SEC-F1 | Medium | Security | Each step of a plan signs with the wallet that is active at that moment, not the wallet of the plan. | Fixed | Each step pins its wallet and the signer refuses a mismatch. The wallet switch stays locked while a plan runs. |
| DAT-F1 | Medium | Data | Same root as SEC-F1: a wallet switch in the middle of a plan signs the rest from another wallet. | Fixed | Same fix as SEC-F1. `TxRequest.from` carries the wallet and `state/plans.ts` holds the lock. |
| MON-F1 | High | Money | An unclear broadcast failure reads "nothing was sent", and Retry signs a new nonce. | Fixed | `sendTransaction` computes the hash first and probes the node. An unknown result ends as `pending` with the hash. |
| SEC-F2 | Medium | Security | Retry after an unclear broadcast error can send the same order twice. | Fixed | Same fix as MON-F1. The `/api/rpc` proxy no longer sends a raw transaction to the fallback after a timeout. |
| SEC-F3 | Medium | Security | Short TTL proxy caches never expire under steady traffic, so quotes and prices stay stale. | Fixed | `setCached` takes `fixedExpiry`, so a read does not extend the life of an entry. The quote TTL is 2 s. |
| SEC-F4 | Low | Security | The CSP allows inline and eval scripts, so it limits no injected script. | Open | Kept by design. See "Open by design". |
| SEC-F5 | Medium | Security | The backend fallback quotes by symbol, so an unlisted token can get the price of a different token. | Fixed | The route refuses the symbol fallback for a token that only the client described. It answers 502. |
| SEC-F6 | Low | Security | No send lock for each wallet, so two plans can reuse a nonce. | Fixed | `withSendLock(address)` runs the sends of one address one at a time. |
| SEC-F7 | Low | Security | "Export needs a passkey" is a client choice only and gives no protection. | Open | Kept by design. See "Open by design". |
| SEC-F8 | Low | Security | A Lend symbol of `.` or `..` reaches a different backend path with the server API key. | Fixed | `SYMBOL_RE` needs a letter or a digit first. The route answers 400. |
| MON-F3 | Low | Money | Withdraw limits let the health factor land at about 1.00. | Fixed | `maxWithdraw` takes 99% of the room, the same margin as the adapter. The board values change by 1%. |
| MON-F4 | Medium | Money | Pro ticket Retry after a confirmed wrap and a failed swap wraps the MON a second time. | Fixed | `useTicket` keeps a `wrappedHeld` record. Retry and the next order pay from WMON. |
| MON-F5 | Medium | Money | Lend Max amounts go through JS floats and can exceed the wallet. Every plan build error shows a network error message. | Fixed | Supply Max sends the decimal string. Borrow Max cuts to 14 digits. A new `refused` state shows its own message. |
| MON-F6 | Low | Money | No quote age check at submit, so an old quote sets the minimum amount out. | Fixed | `submit()` replaces a quote older than 15 s with a fresh one. The adapter reads `quotedAt` from the quote response and falls back to `Date.now()` when the route omits it. |
| MON-F7 | Medium | Money | A `pending` result unlocks the ticket with the amount set, and receipt read errors reach `pending` in seconds. | Fixed | `waitForReceipt` does not count rate-limit refusals and stops early only after 6 other read errors in a row. After `pending` the Pro and Lite tickets and the faucet hold the order. The same pair and amount (or the same token on the faucet) cannot send again. "Check status" and the button resume on the known hash, with no new signature. |
| MON-F8 | Medium | Money | Native MON as the pay token: a fixed 0.01 MON reserve and no check of amount plus fee. | Fixed | `deriveTicketState` blocks the order when amount plus fee is above the MON balance. `planSwap` checks the amount and includes the fee of each step when it can read the gas price. |
| MON-F10 | Low | Money | "Min. received" rounds half up and can overstate the guaranteed amount. | Fixed | `fmtOut` floors to 2 decimals from 1 up and to 6 decimals below 1. |
| MON-F11 | Low | Money | The Withdraw dialog says "Nothing was sent" for a mined revert, and the review rounds the amount. | Fixed | A mined revert shows the fee and "View on explorer". The review shows the exact typed amount. |
| MON-F12 | Low | Money | The Lend form computes limits from cached prices with 4 decimals, not the oracle prices. | Open | The route sends 8 decimals. The form still reads `GET /api/lending` and accepts a stale cache. |
| MON-F13 | Low | Money | Any revert in a swap plan reads as a slippage failure, and the fee line shows when nothing mined. | Fixed | `failedCopy` takes the failed step. The slippage text shows for the swap step only. |
| DAT-F2 | High | Data | The logged in Watchlist syncs through `/api/favorites`. An unstar never persists and the login merge loses the device list. | Fixed | The adapter no longer calls `/api/favorites`. The list is the device copy, and the login merge is a union. |
| DAT-F3 | Medium | Data | Lend live mode shows zero rates from the fallback, and old data as current. | Fixed | The route keeps the original source header and read time. The adapter accepts only chain data and the stale cache. |
| DAT-F4 | Medium | Data | `/api/balances` returns and caches zero balances when the RPC read fails. | Fixed | A failed read answers 502 and is not cached. A failed token is unknown, and `failedTokens` names it. |
| DAT-F5 | Medium | Data | Balances stay stale after a swap, because the refetch hits a cache of up to 10 s. | Fixed | The route honours `fresh=1`. The adapter sends it on every balances read in the 15 s after a confirmed plan. Other polls and mounts keep the 10 s cache. |
| DAT-F6 | Medium | Data | Pair stats are USD prices, but the UI shows them as quote units. | Fixed | `getPair` returns price, high and low in quote units, or `null` with no quote price. |
| DAT-F7 | Medium | Data | A pair with no recent price data shows the Trade "pair not found" page. | Fixed | The stats route answers 200 with `NO_PRICE_DATA`. `getPair` returns the dash stats. |
| DAT-F8 | Low | Data | `usePlanRunner` is not locked while it builds a plan. | Fixed | `start()` and `retry()` call `track()`. It sets `isRunning` at once. |
| DAT-F9 | Low | Data | The network switch reloads the page even while a plan runs. | Fixed | `settings.setNetwork` refuses while a plan runs. `useNetworkSwitch.choose()` returns early and the network rows dim. A `beforeunload` guard is on during a plan. |
| DAT-F10 | Low | Data | An abort after the broadcast reports "nothing was sent", and a reset run overwrites the new state. | Fixed | An abort after the broadcast ends as `pending` with the hash. Each run has a generation and a stale run writes nothing. |
| DAT-F11 | Medium | Data | The quote fallback looks tokens up by symbol, so the quote of an off list token can come from another token. | Fixed | Same fix as SEC-F5. An unresolved token on Mainnet answers 502 `UNKNOWN_TOKEN`. |
| DAT-F12 | Low | Data | The Withdraw quote key has no sender address, so a wallet switch shows old values. | Fixed | The key holds the active address and the network. |
| DAT-F13 | Low | Data | The provider and the wallet adapter disagree on the active wallet for a second account on one device. | Fixed | The provider calls `readActiveAddress(main.address)` from `chain/turnkey`. |
| DAT-F14 | Low | Data | `useSession` writes a pushed session to a key that no observer reads. | Fixed | The listener uses `setQueriesData` with the key prefix. |
| DAT-F16 | Low | Data | Docs and code comments disagree with the code that a backend developer integrates against. | Fixed | `04-endpoints.md`, `03-data-layer.md` and two code comments now match the code. |
| UI-F1 | Medium | UI | The mobile shell ignores `safe-area-inset-top`, so the installed iOS app draws the header under the status bar. | Fixed | The page area and the full screen wrapper add `env(safe-area-inset-top)` below 1024 px. |
| UI-F2 | Medium | UI | Order book rows stay "Use price as limit price" buttons when the limit service is off. | Fixed | The rows are plain `div` elements when `isEnabled("limit")` is false. |
| UI-F4 | Medium | UI | `history.replaceState(window.history.state, ...)` leaves `useSearchParams` stale. | Fixed | Portfolio, Lend detail and the Trade account tables pass `null` as the state and skip the echo of their own write. |
| UI-F5 | Low | UI | The limit rate input has no visible keyboard focus ring. | Fixed | Both wrappers carry the `fu-well` class. Since 28 Nov the owner removed the focus ring of wells and text fields: the caret shows the place. |
| UI-F7 | Low | UI | Success toasts close after 5 s with no pause on hover or focus. | Fixed | The toast store has `pause` and `resume`. The stack calls them on hover and focus. |
| UI-F8 | Low | UI | The account pill name drops the visible wallet address. | Fixed | The label is "Account" and the short address. |
| UI-F9 | Low | UI | The mobile Trade switcher uses `role=tab` without the tab pattern. | Fixed | The switcher has ids, `aria-controls`, one `tabindex` stop, arrow keys and `tabpanel` wrappers. |
| UI-F10 | Low | UI | `01-architecture.md` describes the invalid `/trade/[base]` state wrongly. | Fixed | The doc now names `TradeInvalid` and says `ErrorView` kind `invalid` is the dev switch. |

The table has 42 findings. 39 have the status Fixed and 3 have the status Open. Two of the open findings stay open by design. One (MON-F12) has a follow-up in the Lend adapter.

## Rejected findings

The skeptics rejected 7 findings. The reason of each one follows.

| ID | Finding | Reason |
|---|---|---|
| MON-F2 | A health factor from 0.995 to 0.9999 shows "1.00 At risk". | Fixed for values below 1. `hfTier` returns liquidatable before it rounds, and `formatHf` floors the text, so 0.996 reads 0.99. Values of 1.00 and up round to 2 decimals as before. |
| MON-F9 | Lend plans send transactions whose simulation already reverted, and Withdraw ignores pool liquidity. | `sendTransaction` runs `eth_estimateGas` before it signs. The estimate of a transaction that the pool cannot pay reverts there. The app sends nothing and spends no fee. Withdraw now also caps the limit by the pool liquidity. |
| MON-F14 | The backend fallback quote prices a different route than the aggregator that runs the swap. | Not shown. The adapter applies the slippage again to the expected amount. An overstated quote makes the estimate revert before the broadcast. |
| MON-F15 | Repay Max in `exact` mode leaves up to 0.1% of the debt approved to the Pool. | The design intends it and the docs say so. The plan approves the debt plus a buffer and never `maxUint256`. |
| DAT-F15 | Withdraw and limit plans do not refresh the Lend wallet balances. | Not a practical defect. The query has a 5 s stale time and refetches on mount, so the next visit shows new values. |
| UI-F3 | The mock adapters and fixtures ship in the production bundle of every route. | This is a known open item in `03-data-layer.md`. The registry lets `NEXT_PUBLIC_FUSION_DATA` choose mock mode in a build. |
| UI-F6 | An amber `theme-color` meta tag overrides the dark theme colours. | It is the v1 brand colour. It matches the manifest `theme_color`. No contract rule sets the colour of the browser frame. |

## Open by design

Two confirmed findings stay open on purpose. The frontend cannot close either one alone. Both are in `90-open-items.md`.

1. SEC-F4: the CSP allows `'unsafe-inline'` and `'unsafe-eval'` for scripts. The TradingView widget and Next need both today. The path to remove them is in `05-turnkey.md`, part "Rules".
2. SEC-F7: "Export needs a passkey" is a client choice only. A Turnkey policy is the real control. The policy is in `05-turnkey.md`, part "Rules".

## Open follow-ups

These follow-ups come from the fix groups. Each one sits in a file that the fix group did not own. Each is also in `90-open-items.md`.

| Finding | File | Change |
|---|---|---|
| MON-F12 | `src/fusion/data/live/lend.ts` | Expose the oracle price of each reserve in `getPosition`. Treat `stale-cache` and `stale-cache-error` as unavailable for the limit math. |

Two more notes apply to the fixes.

- MON-F3 changes the boards by 1%. "Can withdraw" reads 247.50 and 61.88 where the boards show 250.00 and 62.50. Set `WITHDRAW_MARGIN` to 1 in `lend-math.ts` to restore the board values.
- Nobody changed the `/api/favorites` routes. They are in memory and have no auth. The adapter no longer calls them. The owner left the routes as they are.

## What was checked after the fixes

Each fix group ran the type check with its own `tsBuildInfoFile`. The ticket check script `derive.check.ts` passes 43 of 43 cases. The Lend check script `engine.check.cjs` passes with 20 form cards and 12 extra cards. Every touched doc is at 100% in the STE check.
A fake context test of `sendTransaction` and `runPlan` passed 8 cases. No live broadcast ran against a real RPC. `usePlanRunner` was type checked only and was not run in a browser.

## Production follow-up on 2026-11-28

- The main desktop pages start with their content and keep a screen reader heading. `/auth/return` keeps its visible state heading. The `/v1` layout calls `notFound()` in production.
- The page uses `--ground` (`#07070C`). Cards use `--panel` (`#101117`) and controls use `--chip` (`#1E1E26`). Rounded table header bars use the panel colour on the page and `--chip-faint` (`#17171E`) inside cards. Palette and table details are in `02-design-system.md`.
- The mobile tab bar floats above the bottom edge with 24 px blur and a 1 px white border at 10% opacity. It uses solid `#15151f` when blur is unavailable or the user requests less transparency. Its active item shows an amber pill with dark text and a label. Inactive items show only their icons. The shell reserves 72 px for the tab bar.
- Desktop Markets shows 5 cards with 20 px bold values. The labels are "24h volume", "24h swaps", "MON price", "Tokens listed" and "Trading pairs". Mobile shows 1 card for MON price, 24h volume and swaps. A watched token has a star next to its symbol. A 450 ms hold on a mobile token row opens its action sheet. The footer ticker shows up to 15 eligible tokens by 24h volume and applies `TICKER_DENYLIST`.
- The live book adapter supplies no levels or depth. Trade shows recent trades from the pair trades route and hides the book controls. Mock pairs with a book keep those controls. The desktop Trade account card is 180 px high. Portfolio and Trade show the history tabs only when `portfolio` is in mock mode.
- The desktop Pro order ticket uses one card. Both Lite fields, "You pay" and "You receive", use `--chip`. An empty Trade amount input shows "0". Trade shows High and Low in quote units and adds "$" for dollar quotes. The TradingView chart sets `paneProperties.topMargin` to 16.
- Production defaults to live Lend. The historical rate chart has a minimum span of 1 percentage point and a lower bound of 0. The mobile "Market rates" card uses 16 px of padding.
- A browser RPC POST from `http://localhost:3100` gets a 403 from `src/proxy.ts`. The development origin list adds `http://localhost:3000` and `http://localhost:3001`.

## UI follow-up on 2026-11-28, second round

- Lend: the health factor bar is full width under the stats. The scale is 0 to 3, and a red dot marks liquidation at 1.00 (16-lend.md).
- Lend detail: the chart section has text tabs (Rates, Interest model, Details) at one fixed height, with no scroll on mobile. Desktop renames "Market details" to "Details" and drops the header pills (17-lend-detail.md).
- All pages: text fields and amount wells show no focus ring. You cannot select labels, numbers or buttons. You can still select typed text (02-design-system.md).
- Token select and pair select sheets: the "What do the badges mean?" row is gone on mobile, and the lists run to the bottom edge (11-trade.md).
- Pro Limit: you pick any two tokens, as on Raydium and Jupiter. The arrow turns the order round, and the price box has quick prices. With no pool, the main button reads "Use Market" (11-trade.md rules 32 to 36, 12-ticket.md).
- The pair title is a label. We keep the pair select as deprecated code with no callers (11-trade.md rule 33).
- Open orders on Trade match the base and the quote token of the pair (`matchesPair` in `sections/limit/model.ts`). Two pairs with the same base do not mix their orders.
- Login: the saved account tile and rows sit on the content edge, and the blocks have a 16 px gap (19-login.md).
- Status bar: the footer ticker repeats its token list until the bar is full, and each token shows its 16 px logo (10-markets.md). The preset chip reads "Slippage 0.5%" and not the preset name (21-global.md).
- Presets: the "Preset name" field is gone from the dialog and from Settings. "Set active" sits next to the slippage field. The tabs read Preset 1, Preset 2 and Preset 3 (21-global.md).
- Status bar links: the four v1 footer icons always show. X and Discord link to the Gwei accounts. Telegram and Docs are not links until they get a URL. 21-global.md, "Change the status bar links", tells how to set each one. `.env.example` lists the four variables.
- Markets (desktop): the status line of the list moved into the table scroll area, so the rows run down to the bottom of the panel. The line "All 52 tokens loaded" is gone on desktop (10-markets.md).
- Portfolio (desktop): the history card has a Value / P/L switch. P/L takes out deposits and withdrawals when the history sends `flowUsd`. Until the backend sends it, P/L equals the value change. In P/L, the line is green above $0 and red below it (18-portfolio.md).
- Portfolio: new tab "Deposits & withdrawals" after Order history. It shows example rows in mock mode only, until `GET /api/portfolio/{address}/transfers` exists (18-portfolio.md).
- Lend market (desktop): the Trade account panel sits under the chart and opens on Lending. Its Withdraw and Repay links move the form (17-lend-detail.md).
- Trade (desktop): the chart controls are plain text, and TradingView's legend shows in the plot. The price line uses the last candle colour. The labels keep all decimals, and 1 empty bar follows the last candle. The grid stays. Mobile does not change (11-trade.md).
