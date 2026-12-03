# 16. Lend

The Lend list shows every lend market and the totals of the active wallet. It owns the route `/lend`. Lend always runs on chain 143 (Monad Mainnet) with test tokens. On Testnet the page says that Lend is not available. The detail page for one market is in `17-lend-detail.md`.
Linear ticket: STE-80. Board doc: `design-v2/docs/07-lend.md` and `design-v2/docs/10-global.md` (N-Global-LoggedOut-Lend, N-Global-LoggedOut-Lend-Mobile).

## Routes
| Route | File | Desktop board | Mobile board |
|---|---|---|---|
| `/lend` | `src/app/(fusion)/lend/page.tsx` | L2-Lend, N-Lend-Debt, N-Lend-Risk, N-Lend-New, N-Lend-Loading | L2-Lend-Mobile, N-Lend-Debt-Mobile, N-Lend-Risk-Mobile, N-Lend-New-Mobile, N-Lend-Loading-Mobile, N-Lend-Sort-Mobile |
| `/lend` with no session | same file | N-Global-LoggedOut-Lend | N-Global-LoggedOut-Lend-Mobile |

The old route `/lend-market` redirects to `/lend` (see 01-architecture.md). The route file wraps `LendPage` in `<Suspense>`.

Each row links to `/lend/<symbol>`. The "Supply" button links to `/lend/<symbol>?action=supply`. The "Borrow" button links to `/lend/<symbol>?action=borrow`. The risk button "Repay tUSDC2" links to `/lend/tUSDC2?action=repay`. The detail page reads `action` (see 17-lend-detail.md). A row link has no `action`. The detail page then opens Repay when the wallet owes the token, and Supply in all other cases.

## Components
All files are in `src/fusion/sections/lend/`.

| Component | File | What it does |
|---|---|---|
| `LendPage` | `index.tsx` | Cross-unit export. No props. Shows the Testnet message or the list. Mounts `DesktopLend` and `MobileLend`. CSS shows one of them from 1024px. Holds the sort state for both. |
| `useLendList` | `use-lend-list.ts` | View model. Reads the markets, the position and the session. Mounts the live stream. Runs the refresh. |
| `buildRows`, `sortRows`, `deriveCard`, `riskText`, `marketHref`, `lettersOf` | `model.ts` | Pure functions for the market rows, the sort order, the "Your lending" card, the links and the monogram. |
| `DesktopLend` | `desktop.tsx` | "Your lending" card, risk alert and sortable table with row buttons. The toolbar above the table shows "Test tokens", the example data chip when applicable and the refresh button. |
| `MobileLend` | `mobile.tsx` | Takes `data`, `sort` and `setSort`. Shows the header, the "Test tokens" and "Example data" row, the "Your lending" card, the "Markets" bar, the rows and the sort sheet. The list scrolls inside its area. |
| `ExampleDataChip`, `TestTokensLine`, `MarketLogo` | `parts.tsx` | Parts that desktop and mobile share. |
| `UtilizationBar` | `util-bar.tsx` | The 64 x 6 utilization bar of a desktop row. |

The page uses the kit parts `HealthFactor` (mobile), `Button`, `IconButton`, `ErrorState`, `Sheet`, `Skeleton` and `TokenIcon`. The desktop card draws the health factor with `hfTier` and `formatHf` from `src/fusion/lib/hf.ts`. It uses `MobileTopBar` from the shell. It opens login only through `openLogin` from `src/fusion/state/overlays.ts`.

## Data
| Value or action | Service method | Mode today | Source |
|---|---|---|---|
| Market rows, "Example data" chip, "Updated" label | `lend.listMarkets()` (`useLendMarkets`) | live | `GET /api/lending` |
| Live rate pushes | WebSocket channel `lending` (`useLendStream`) | live | `src/lib/api/websocket.ts`. The stream merges rates and utilization by symbol. |
| "Your lending" card, "You supply" and "You borrow" lines | `lend.getPosition()` (`useLendPosition`) | live | Pool `getUserAccountData` and token balances |
| Session | `useIdentity()` | live | Turnkey session |
| Faucet link | `useFaucetAvailability()` | live | `NEXT_PUBLIC_FAUCET_ENABLED` |

The page never calls `fetch`. The "Example data" chip shows when `lend.listMarkets()` returns `isExampleRates: true`. Live mode never shows it. The page shows the live rates that the service returns.

The page decides "No supply yet" from the market size, not from the rate. A market with `totalSupplied` of 0 is idle. An idle market shows "No supply yet" and a dash, and its "Borrow" button is off. The accessible name of that button is "Nothing to borrow in tDAI".

"Earning" and "Paying" come from `LendPosition.earningApy` and `payingApy`. On desktop, "Updated" shows the time since the last market answer, for example "Updated 5m ago".

## States
Set the scenario in the browser console, then reload (see 06-run-and-test.md). Every example uses `{"*":"mock"}` for `fusion:data`.

| State | How to see it | Board |
|---|---|---|
| Supply, no debt (default) | `{"auth":"loggedIn"}` | L2-Lend, L2-Lend-Mobile |
| Safe borrow | `{"auth":"loggedIn","lend":"debt"}` | N-Lend-Debt, N-Lend-Debt-Mobile |
| At-risk borrow, risk alert | `{"auth":"loggedIn","lend":"risk"}` | N-Lend-Risk, N-Lend-Risk-Mobile |
| New user, one line | `{"auth":"loggedIn","lend":"empty"}` | N-Lend-New, N-Lend-New-Mobile |
| Collateral off | `{"auth":"loggedIn","lend":"collateral-off"}` | `pos: off` of L2-Lend |
| Loading | `{"auth":"loggedIn","lend":"loading"}`, or select the refresh button | N-Lend-Loading, N-Lend-Loading-Mobile |
| Error | `{"auth":"loggedIn","lend":"error"}`. The market reads retry once, so the error shows after about 2.4 seconds. The mock scenario rejects only the market reads, so the card keeps its numbers, as on the board. | `load: error` of L2-Lend |
| Sort by a column | Select a column header on desktop. Select the same header again to change the direction. | `sortKey` and `sortDir` of L2-Lend |
| Sort sheet | Select "Sort: Supply APY" in the "Markets" bar on mobile | N-Lend-Sort-Mobile |
| Logged out | `{"auth":"loggedOut"}` | N-Global-LoggedOut-Lend, N-Global-LoggedOut-Lend-Mobile |
| Testnet | Set `localStorage["gwei-selected-network"]` to `monad-testnet` | No board |

The `expired: true` state of the logged out boards is not part of this page. The shell opens the "Welcome back" dialog or sheet when a session ends.

## Backend integration
1. Keep `lend` in `live` mode. The list needs no new contract and no new endpoint.
2. Check `GET /api/lending` in production. The list shows the rates from the pool.
3. Check that `lend.getPosition()` returns `earningApy` and `payingApy`. The card shows a dash for "Earning" when `earningApy` is `null`.
4. Set `NEXT_PUBLIC_FAUCET_ENABLED=false` to hide "Test tokens" and the "Get more" link on desktop. On mobile, the row with "Test tokens" and "Example data" shows only when the faucet is on or the rates are example data. In production the faucet is off and the rates are live, so the row does not show and the card moves up.

## Rules
1. The page has no primary button. The amber "Log in" button of the top bar is the only amber item. The row buttons and the card buttons are secondary buttons.
2. The health factor colours and tiers come from `src/fusion/lib/hf.ts`. Below 1.00 the tier is liquidatable before the code rounds, and the text floors the value. From 1.00 up, the code rounds to 2 decimals before it picks a tier. No debt is white. Red here is correct, because it is a health factor.
3. The risk alert shows when the wallet has a debt and `hfTier(...).atRisk` is true, which means a health factor below 1.20. The text names the largest supply and the largest debt. From 1.00 to 1.19 it reads "Your tWMON2 can be liquidated if the health factor falls below 1.00." Below 1.00 it reads "Your health factor is below 1.00, so your tWMON2 can be liquidated now." Both end with "Repay tUSDC2 or supply more."
4. The sort on desktop starts with "Supply APY", highest first. A new header starts in its own direction: "Asset" from A to Z, all other headers highest first. The same header again changes the direction. Equal values keep the order of the boards, so a list of equal live rates does not jump.
5. The sort on mobile is highest first only. A desktop only sort (Asset or Max LTV) shows as "Supply APY" on mobile.
6. A row shows the amounts of the wallet in place of the token name: "You borrow 100.00" comes first, then "You supply 500.00". Mobile adds the symbol and shows the market size when the wallet has no amount.
7. The refresh button and "Try again" load the markets and the position again. The skeleton shows for at least 600 ms, so the reload is visible. The market reads retry once before the error state shows.
8. A failed background refresh keeps the rows on screen. The error state shows only when the list never loaded.
9. The "Example data" chip shows only with mock data. Live mode shows the real values and no chip. While the list has not arrived, the chip follows the mode of the `lend` service: shown in mock mode, hidden in live mode. The page reads the mode after it mounts, so the server and the browser draw the same markup.
10. Logged out: the card shows "Log in to supply and borrow. Your positions show here." The "Supply" and "Borrow" buttons open login. A row still opens the market. The page shows no health factor.
11. Lend runs on Mainnet. On Testnet the page shows an unavailable state with "Switch to Mainnet".
12. Below 1280px the desktop card puts the suffix ("Paying 3.80%", "Collateral off", "Caution") under the value, so no value runs into the next block. From 1280px it sits beside the value, as on the board. The card values use letter spacing -0.01em, as on the boards.
13. Each sort button takes its name from the column label in its own case: "Sort by Supply APY". The error state of the table sits outside the table roles. The mobile sort sheet is a list box: the arrow keys, Home and End move the focus, Enter or Space picks. The picked option takes the focus when the sheet opens. The "Test tokens · Get more" link of mobile keeps its 24px look and has a 44px hit area.
14. The desktop row text uses the line height of the boards (normal), so the numbers sit on the same pixel row. "No supply yet" never wraps. A mobile row has no `aria-label`, so a screen reader reads the symbol, the line below it and both rates.
15. Desktop and mobile both mount. CSS shows one of them at the 1024px breakpoint. The desktop table rows and the mobile list each have a scroll area with `overscroll-behavior: contain`. The mobile list has 72 px of bottom padding for the tab bar.
16. The page has a screen-reader heading. Desktop starts with "Your lending". Mobile has no visible title, because the tab bar names the page. Mobile shows no chevrons. The amounts in the card are 28 px at weight 800 on desktop and mobile. On mobile, 13 px lines sit under them. The market rates are 16 px at weight 600 on desktop and mobile. "Test tokens · Get more" is 13 px. The card shows `LiquidationRiskBar`: under the stats on desktop, under the health factor row on mobile. It is an 8 px bar with a red 16 px dot and no labels. On mobile it sits 8 px under the health factor row. The bar shows the health factor from 0 to 3.00 (`hfScale`): 2.00 fills two thirds and 3.00 and up fills the bar. The red dot marks 1.00, a third of the way in. Left of the dot, liquidation starts. The fill takes the health factor tier colour. With no debt the bar is full and green. Screen readers read it as a meter named "Health factor". "Get more" is white and bold. The sort button reads "Sort:" and the sort name. A token name starts 72 px from the screen edge, 16 px after the logo, the same as Portfolio. A market with your supply or borrow shows it in a white line under the name. The other lines are grey. Its logo also has a 14 px dot (`MarketLogoWithDot`) on desktop and mobile: green for a supply, amber for a borrow. When a market has both, the dot is amber.
17. The desktop table sits on the page surface (`--ground`, `#07070C`). The column header bar uses `--panel` (`#101117`). It is 36 px high with a 10 px radius. The sort buttons fill the height and centre their labels vertically. The header stays above the scroll area.
18. Desktop market rows are 72 px high. Mobile market rows are 64 px high. The rows use the page surface at rest and `--panel` on hover. Mobile also uses `--panel` while the user selects a row.
19. The "Example data" chip uses `--chip` (`#1E1E26`) with `--text-2` (`#9B9DA9`).

## Open items
1. Placeholders: none. The boards have none on this page.
2. The page shows a position error with "Try again" when the position call fails. The boards have no state for this.
3. The boards have no state for the Testnet message. Lend and Lend detail use the same text.
4. The mobile card does not show "Collateral off". The mobile board has no copy for it. The desktop card shows it.
5. A market with supply that the pool does not lend out keeps its "Borrow" button off, with the accessible name "Borrowing is off for X". The boards have no copy for it.
6. The doc of the board asks to confirm the source for "Updated" and "Earning". See "Data" for the sources.
7. "Updated" stays hidden until the first market answer, because the time is not known before. The boards for the first load show a clock time. The page shows none, and this stays as a deliberate difference, because no truthful time exists before the first answer. The same holds for the error board.
