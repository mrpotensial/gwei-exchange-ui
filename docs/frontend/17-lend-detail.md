# 17. Lend detail

The Lend detail page shows one lend market. It has the market rates, the interest model, the market details, the wallet position in the market and the action form (Supply, Withdraw, Borrow, Repay). The page owns the route `/lend/[market]`. Lend always runs on chain 143 (Monad Mainnet) with test tokens, whatever the network chip says. On Testnet the page says that Lend is not available.
Linear ticket: STE-80. Board doc: `design-v2/docs/07-lend.md` and `design-v2/docs/10-global.md` (N-Global-LoggedOut-LendDetail).

## Routes
| Route | File | Desktop board | Mobile board |
|---|---|---|---|
| `/lend/[market]` | `src/app/(fusion)/lend/[market]/page.tsx` | L2-Lend-Detail | L2-Lend-Detail-Mobile |
| `/lend/[market]?action=supply` | same file | L2-Lend-Detail | L2-Lend-Sheet-Mobile |
| `/lend/tUSDC2?action=borrow` | same file | N-Lend-Detail-Borrow | N-Lend-Detail-Borrow-Mobile |
| `/lend/tWMON2?action=withdraw` | same file | N-Lend-Detail-Debt | L2-Lend-Sheet-Mobile (Withdraw tab) |
| `/lend/tUSDC2?action=repay` | same file | N-Lend-Detail-Repay, N-Lend-Detail-Risk | N-Lend-Repay-Mobile, N-Lend-Repay-Risk-Mobile |

`[market]` is a reserve symbol. The page also accepts a reserve address or a symbol in other case. It then changes the URL to the symbol. An unknown value shows the market not found state. The old route `/lend-market/[address]` redirects to this route (see 01-architecture.md).

`?action=` selects the action. On desktop it selects the tab. On mobile it opens a sheet: `supply` and `withdraw` open the Supply sheet, `borrow` and `repay` open the Borrow sheet. Without `?action=` the desktop tab is Repay when the wallet owes this token, and Supply in all other cases. The page writes the action back to the URL when the user selects a tab or a sheet.

## Components
All files are in `src/fusion/sections/lend-detail/`.

| Component | File | What it does |
|---|---|---|
| `LendDetailPage` | `index.tsx` | Cross-unit export. Takes `{ market: string }`. Shows the Testnet message, the skeleton, an error, not found or the page. |
| `DetailProvider`, `useDetail` | `controller.tsx` | Holds the form state, the chart tab, the sheets, the URL sync and the two transaction runners. |
| `deriveForm`, `derivePosition` | `engine.ts` | Pure form engine: button label, block notes, status line, health factor now and after, limits. |
| `rateChart`, `modelChart` | `charts.ts` | Pure chart math for the Rates chart and the Interest model chart. |
| `useDetailData` | `data.ts` | Reads the market, the market list, the position and the wallet balances through the hooks. |
| `DesktopDetail` | `DesktopDetail.tsx` | Market header with the market popover, chart card, position card and action panel. The action panel has one scroll area with no scrollbar. It holds the tabs, the well, the chips, the status line and the health factor meter. The risk box and the primary button stay under it and never scroll away. When the box appears, the form scrolls to its end. Under the chart card sits the Trade account panel (`AccountPanelDesktop` with `defaultTab="lending"`). |
| `MobileDetail`, `MobileNav` | `MobileDetail.tsx` | Mobile page, action bar, and the sheets: Supply or Borrow form, market picker and market info. |
| `RatesChart` | `RatesChart.tsx` | Supply and Borrow APY chart with hover tooltip, and the flat line mode. |
| `ModelChart`, `MarketDetails` | `ModelChart.tsx` | Interest model curve with legend chips and three rows. Market details tiles with copy and explorer. With `fit`, both fill the mobile chart section. The model shows the curve, the x axis and three stats in one row. The details show ten values in a two column grid. |
| `AmountWell`, `AmountChips`, `StatusBanner`, `CollateralSwitch`, `PrimaryButton`, `RiskAck`, `useOptimalUtilization` | `parts.tsx` | Form parts that desktop and mobile share. `RiskAck` is the checkbox "I understand this position could be liquidated". `useOptimalUtilization` reads the optimal utilization of the interest model (80 until it loads). |
| `DesktopLoading`, `DesktopMessage` | `states.tsx` | Desktop skeleton, error and not found views. |
| `ORDER_OF` | `order.ts` | Sorts markets in the order of the boards: tUSDC2, tUSDT, tWMON2, tWETH, tWBTC, tDAI. |
| `engine.check.cjs` | `engine.check.cjs` | Check script. It runs the 20 board cards of N-Lend-FormStates and 12 extra cards through the engine. It prints "OK: 20 board cards, 12 extra cards, 244 checks." |

Desktop and mobile both mount. CSS shows one of them at 1024px and wider. The sheets and the market popover mount only for their layout (`useIsDesktop()`).

The page has a screen-reader heading. For a known market, the heading includes the market symbol. The desktop market card and the mobile market header contain the picker for the current market.

## Data
| Value or action | Service method | Mode today | Source |
|---|---|---|---|
| Market and market list | `lend.getMarket()`, `lend.listMarkets()` (`useLendMarket`, `useLendMarkets`) | live | `GET /api/lending`, with bonus and reserve factor from `LENDING_RESERVES` |
| Rates chart | `lend.getRateHistory()` (`useRateHistory`) | live, partly | `GET /api/lending/rates`. The page always asks for `1w`. The chart labels the real span, for example "Past week". Fewer than 2 points show the flat line mode. |
| Interest model | `lend.getInterestModel()` (`useInterestModel`) | live | `GET /api/lending/model`. Falls back to the rate strategy in `src/config/lending.ts`. |
| Position, collateral state | `lend.getPosition()` (`useLendPosition`) | live | Pool `getUserAccountData`, `getUserConfiguration`, token balances |
| Wallet balance | `lend.getWalletBalances()` (`useLendWalletBalances`) | live | ERC-20 `balanceOf` |
| Allowance for "Approve and supply" | `lend.getAllowance()` (`useLendAllowance`) | live | ERC-20 `allowance(owner, Pool)` |
| Supply, Withdraw, Borrow, Repay | `lend.planSupply()`, `planWithdraw()`, `planBorrow()`, `planRepay()` (`useLendAction`) | live | Pool calls through the Turnkey session |
| Use as collateral | `lend.planSetCollateral()` (`useLendAction`) | live | Pool `setUserUseReserveAsCollateral` |

`lend.getAllowance()` is a new method in the contract `src/fusion/data/contracts/lend.ts`. The live and mock adapters both have it. `src/config/lending.ts` has two new entries in `POOL_ABI`: `getUserConfiguration` and `setUserUseReserveAsCollateral`.

The page reads Pool values on chain 143 only. It does not read the network chip. The "Example data" chip shows when `lend.listMarkets()` returns `isExampleRates: true`. Live mode never shows it.

## States
Set the scenario in the browser console, then reload (see 06-run-and-test.md). Every example uses `{"*":"mock"}` for `fusion:data`.

| State | How to see it | Board |
|---|---|---|
| Default, Supply tab | `{"auth":"loggedIn"}`, open `/lend/tWMON2`, type 100 | L2-Lend-Detail, L2-Lend-Detail-Mobile |
| Supply sheet | same scenario, open `/lend/tWMON2?action=supply` on mobile | L2-Lend-Sheet-Mobile |
| Borrow | open `/lend/tUSDC2?action=borrow`, type 50 | N-Lend-Detail-Borrow, N-Lend-Detail-Borrow-Mobile |
| Withdraw with a loan | `{"auth":"loggedIn","lend":"debt"}`, open `/lend/tWMON2?action=withdraw`, type 100 | N-Lend-Detail-Debt, N-Lend-Detail-Debt-Mobile |
| No test tokens | `{"auth":"loggedIn","lend":"empty"}`, open `/lend/tWMON2`, type 100 | N-Lend-Detail-New |
| First supplier | `{"auth":"loggedIn"}`, open `/lend/tDAI`, type 100. The mock wallet holds 1,000.00 tDAI. | N-Lend-FormStates "First supplier" |
| Repay all | `debt`, open `/lend/tUSDC2?action=repay`, select "Max" | N-Lend-Detail-Repay, N-Lend-Repay-Mobile |
| Repay at risk | `risk`, open `/lend/tUSDC2?action=repay`, type 75 | N-Lend-Detail-Risk, N-Lend-Repay-Risk-Mobile |
| Liquidation tier | `liquidatable`, open `/lend/tUSDC2?action=repay` | Health factor below 1.00 |
| Collateral off | `collateral-off`, open `/lend/tUSDC2?action=borrow`, type 50 | N-Lend-FormStates "Collateral switched off" |
| Large collateral, small market | `whale`, open `/lend/tUSDC2?action=borrow`, type 15000 | N-Lend-FormStates "Above available liquidity" |
| Approval needed | `needsapproval` (joined with `+`, for example `default+needsapproval`) | N-Lend-FormStates "Approval needed" |
| Transaction failures | `default+error-at-supply`, `debt+fail-at-repay`, `needsapproval+error-at-supply` | N-Lend-FormStates "Supply failed", "Failed on-chain", "Approved, then failed" |
| Transaction progress | Select the primary button in any mock scenario | N-Lend-FormStates "Approving", "Supplying", "Borrowing" |
| Loading | `{"lend":"loading"}` | N-Lend-Detail-Loading, N-Lend-Detail-Loading-Mobile |
| Error | `{"lend":"detail-error"}`. The error shows at the first failed read. "Try again" shows the skeleton until the next read ends. | N-Lend-Detail-Error, N-Lend-Detail-Error-Mobile |
| Not found | `{"lend":"notfound"}` | N-Lend-Detail-Error (`load: notfound`) |
| No rate history | `{"lend":"nohistory"}` | `hist: false` |
| Interest model, Details | Select the tab on desktop and on mobile. | L2-Lend-Detail |
| Market popover, picker | Select the market button | L2-Lend-Detail (`pairOpen`), N-Lend-Picker-Mobile |
| Logged out | `{"auth":"loggedOut"}` | N-Global-LoggedOut-LendDetail, N-Global-LoggedOut-LendDetail-Mobile |
| Testnet | Set `localStorage["gwei-selected-network"]` to `monad-testnet` | No board |
| Form cards | `node src/fusion/sections/lend-detail/engine.check.cjs` | N-Lend-FormStates, N-Lend-FormStates-Mobile |

## Backend integration
1. Keep `lend` in `live` mode. The page needs no new contract. The Pool, the oracle and the test tokens exist on chain 143.
2. Check `GET /api/lending/rates` for the `period` values `1d`, `1w` and `all`. The page has no range control now and asks for `1w`. Add the control again when the backend downsamples the longer ranges.
3. Check `GET /api/lending/model` in production. The page falls back to the rate strategy in `src/config/lending.ts` when the call fails.
4. Run the "Use as collateral" switch on chain 143 with a test wallet. Confirm that Pool `setUserUseReserveAsCollateral` works for a wallet with no debt.
5. Run a Withdraw "Max" and a Repay "Max" with a test wallet. Confirm the exact amounts against "Plans" in 05-turnkey.md. A Withdraw "Max" with debt must send the capped amount, never `maxUint256`. When the pool cash is below the supplied amount, a Withdraw "Max" sends the exact pool cash. A Withdraw "Max" from a pool with 0 cash stops as `lend_blocked` with "The pool has no X to pay out right now."
6. Set `NEXT_PUBLIC_FAUCET_ENABLED=false` to hide every "Get test tokens" link on this page.

## Rules
1. One amber button in a view. Desktop: the action button. Mobile: "Supply" in the action bar, and in a sheet only the form button. A blocked action is grey and its label says why (`deriveForm` in `engine.ts`).
2. No confirm step. One select runs the approval and then the action. The button shows "1 of 2 · Approving tWMON2" and then "2 of 2 · Supplying…". Inputs lock while a transaction runs.
3. The status line is one slot. The first match wins (`deriveBanner`). First, transaction progress or result. Then the block note. Then "You have no X" or "You need N X more" with "Get test tokens". Then the risk text for a wallet that is liquidatable now. Then the low health factor warning, the risk text and the first supplier hint. From 1.00 to 1.19 the risk text reads "Your X can be liquidated if the health factor falls below 1.00." The Lend list banner uses the same two sentences. It adds "Repay Y or supply more." A wallet below 1.00 now sees "Your health factor is below 1.00, so your X can be liquidated now." even when the action lifts the health factor to 1.00 or more. The "small price drop" warning is for a wallet that is above 1.00 now and ends below 1.20.
4. Block order: borrow a token you supply, nothing to borrow, collateral off, no collateral, supply a token you borrow, repay with no debt. Then the amount checks.
5. Health factor colours and tiers come from `src/fusion/lib/hf.ts`. Below 1.00 the tier is liquidatable before the code rounds. The text floors the value, so 0.996 reads 0.99. From 1.00 up, the code rounds to 2 decimals before it picks a tier. Above 100 the text is ">100". Aave v3.0: liquidatable below 1.00. The close factor is 50% down to 0.95 and 100% below 0.95. The close factor is a fact for the docs. The form does not use it.
6. The form blocks a withdraw or borrow that takes the health factor to 1.00 or below. With debt, the Withdraw limit is 99% of the amount that takes the health factor to 1.00 (`WITHDRAW_MARGIN` in `src/fusion/data/lend-math.ts`). A typed amount at the limit keeps the health factor above 1.00. The label changes to "Can withdraw". The pool liquidity also caps the limit. A typed amount above the cap reads "Only X <sym> available". The block label for a withdraw that takes the health factor too low is "Health factor would be too low". The board shows the 1.00 amount, so the card shows 1% less than the board: "Can withdraw 247.50" where the board has "250.00". The adapter Max sends the same 99% (`maxSafeWithdraw`), so the limit and the sent amount match.
7. Repay "Max" is the smaller of the debt and the wallet balance. The adapter sends "max" only when the wallet covers the debt. The adapter never approves `maxUint256` when `APPROVAL_MODE` is "exact".
8. "Use as collateral" has no confirm step. The switch shows a spinner while the transaction runs. While the wallet has debt, the switch ignores input and shows "Backing your 100.00 tUSDC2 borrow. Repay it to turn this off."
9. "Variable rate only" shows in Borrow and Repay. The form has no Supply APY, Borrow APY or Utilization rows on desktop, because the header shows them. The mobile sheet has the APY row of the board.
10. Each value shows once on a screen, except in the account panel. The page shows no "Example data" chip and no "Test tokens" pill. The Lend list shows them.
11. Mobile uses `more: true` as the production default: the market name is a picker button. The N-Global-LoggedOut-LendDetail-Mobile board shows `more: false`.
12. The mobile chart section has no card, like the Trade chart. It has one 32 px row of text tabs: "Rates", "Interest model" and "Details". The open tab is bold and white. The other tabs are grey. All three tabs fill the same height: a 230 px plot and a 20 px date row. When you change the tab, the position card does not move and the page does not scroll. The plot and the dates start and end on the 16 px page edges. The end dots finish on the right edge. The desktop market header uses a 16 px inset, the same as the chart card and the position card. The desktop chart card keeps its pill tabs, the same as Trade desktop. The third tab reads "Details" on desktop and on mobile.
13. Logged out: "Your position" shows "Log in to see your position." The form has no chips, no status line and no health factor. The button reads "Log in to supply" and follows the tab. On mobile, the action bar has one button: "Log in to supply or borrow".
14. After a success the code refetches the position, clears the amount and shows the result with a Monadscan link. The chart card shows "Rate update pending, about 5 minutes" until the user starts the next action or after 5 minutes.
15. The empty amount input shows "0". The amount input shows thousands separators ("15,000"). State keeps the raw decimal string. The mock plan skips the approval step unless the `needsapproval` scenario is on, the same rule as `getAllowance`.
16. A blocked form (a note on the card) disables the amount input and the four chips, so the keyboard cannot reach them. Each chip has its visible text as its name ("25%", "50%", "75%", "Max").
17. "Optimal N%" and the utilization tick read `optimalUtilization` from the interest model. The Interest model tab reads the same value. The fallback is 80 while the model loads.
18. The Rates chart drops a repeated axis date (a history of about 2 days shows "6 Oct, 7 Oct, 8 Oct"). On mobile, a line near the date row gets its end label above the line, and the upper label lifts clear. Both rates use the same vertical scale. With history, the scale spans at least 1 percentage point and starts at 0% or higher. A rate with no change shows "0.00 pts" with no arrow on desktop. With no history, the flat lines share a scale and equal rates meet at its midpoint.
19. A toast shows only when the transaction ends while the form is not on screen: the page closed, or the mobile sheet closed.
20. Supply "Max" sends the wallet balance as the decimal string that the service gave (`walletText` in `data.ts`). The balance never goes through a JS number, because a number can round above the real balance at 18 decimals. Borrow "Max" comes from a number, so `floorFloatText` cuts it to 14 significant digits.
21. The form writes `?action=` with `history.replaceState(null, …)`. The state must be `null`: Next 16 skips its URL sync for a state that carries `__NA`, and `useSearchParams()` then keeps the old query. The controller remembers the value it wrote, so the echo from `useSearchParams()` does not move the tab or the sheet again.
22. The adapter can refuse a plan before the wallet signs. Three codes have their own status line. Each line ends with "Nothing was sent." The codes are `insufficient_balance`, `health_factor` and `lend_blocked`. The text is the message of the error. Other build errors show a network error and say that no transaction went out.
23. A withdraw or a borrow needs the checkbox "I understand this position could be liquidated" when its health factor after the action is below 1.20 (unrounded) and lower than now. This includes a borrow from No debt. The button keeps its action label and stays grey until the user ticks the box. Any change to the amount, the chips, "Max", the tab, the sheet or the wallet clears the tick. The box shows on desktop and in the mobile sheet, and ignores input while a transaction runs. Supply and Repay never need it. The "Max" limits do not change.
24. The meter shows "Collateral can fall about X% before liquidation" with debt and a health factor of 1.00 or more. X is the whole percent of 1 minus 1 / HF, or the text is "less than 1%". The line shows under the meter caption on desktop. It also shows in the health factor row of the mobile sheet and of the mobile position card. `liquidationDropText` in `hf.ts` gives the text. There is no price per asset.
25. Transaction errors have their own lines. The code `insufficient_gas` reads "<Verb> failed. Not enough MON for the network fee.". A cancelled passkey prompt reads "Signature cancelled, so the <action> was not sent.". A revert at the estimate has no fee and reads "<Verb> failed. Nothing was sent.". After an approval it reads the approved-then-failed line. Only a mined revert says "Only the network fee was spent." The toast follows the same text.
26. The desktop header reads "Total supplied $X · Max LTV · Liquidation". Mobile has no info line: the "Details" tab shows these values. Below 1280 px the desktop header hides the separate "Optimal N%" label, and the tick of the bar marks the optimal value. The Market details tile reads "Liquidation threshold". The Interest model caption reads "Above optimal utilization, the borrow rate rises steeply."
27. On mobile, the "Market rates" card and its skeleton use `--panel` (`#101117`) with 16 px of padding. The rate history and position each have a separate card. A 1 px line divides the supplied and borrowed values in the position card.
28. Desktop has the Trade account panel under the chart card, 180 px high. It opens on Lending, and `?tab=` keeps another tab. The live site shows Balances and Lending, because Open orders needs the limit service and History needs example data. Withdraw and Repay in a row link to `/lend/{market}?action=withdraw` or `repay`. A row of this market moves the form to that action. A row of another market opens that market. The panel shows "Can borrow" and the health factor only on its Lending tab, so the position card keeps its "Can borrow" line. The chart card gets shorter. All three chart tabs fit at 1280 x 800. Mobile has no panel.
28. The market picker uses `--panel` on desktop and mobile. The selected row uses `--hover` (`#272730`). The other rows use `--chip` (`#1E1E26`) on hover. The Rates chart tooltip on desktop also uses `--chip`. The Rates chart uses `--text` for supply and `--series-2` for borrow. The note for an empty history sits directly on the chart card.
29. The amount well uses `--chip` and shows a ring on focus. The token label in the amount well uses `--hover`. The status line and the form health factor meter sit directly on the desktop action card or mobile sheet.
30. The collateral switch uses `--bar-1` when on and `--chip` when off. The health factor arrow in the mobile sheet uses `--text-2`.

## Open items
1. Placeholders: none. The boards have none on this page.
2. The `Example data` chip, the example rates and the example positions are mock data. Live data replaces them.
3. A market with supply but no cash to borrow shows "All X is borrowed right now, so there is nothing to borrow." The boards have no copy for this case.
4. The page shows a position error with "Try again" when the position call fails. The boards have no state for this.
5. On Testnet the page shows an unavailable state with "Switch to Mainnet". The boards have no state for this.
6. Rule 21 lists the refusals, and rule 24 lists the gas, cancel and revert texts. The boards have no copy for them. The mock has no scenario that throws `insufficient_gas` or reverts at the estimate, so only the engine cards and a harness prove those texts.
7. The boards have no copy for the checkbox, the drop line or the "Signature cancelled" line.
8. A withdraw or a borrow below 1.20 needs the checkbox (rule 22), as Aave does. The owner can still choose a hard block.
9. The mock keeps an allowance: an approve step that confirms makes `lend.getAllowance()` return `sufficient`, and a supply or repay spends it in "exact" mode. After an approval and a failed supply the button reads "Supply 100 tWMON2", as the board does.
10. The mobile page body is a scroll area with 144 px of bottom padding. The action bar is 52 px high and sits 92 px above the bottom safe area. The mobile sheets rely on the Sheet primitive for the focus trap. The foundation owns that primitive.
11. The market popover rows show "Supply APY" and the market logo from the market list. A market with no supply shows "0.00%" in the popover and a dash in the mobile picker, as the boards do.

12. Owner to confirm: the board N-Global-LoggedOut-LendDetail-Mobile has `more: false` (no picker chevron). The build keeps `more: true` (rule 11), so the logged out screen differs from that board by the chevron. The owner decides if the board changes to `more: true`.
13. Foundation values, not patched here. The open mobile sheets sit about 2 pixels lower than the boards and bleed 4 to 6 pixels below the viewport. On desktop the right column text and the top bar text sit 1 pixel higher than the boards. The boards use `line-height: normal`. The type tokens use fixed values.
14. The form takes prices from `GET /api/lending`, not from the oracle read of the position. The route now sends 8 decimals, the same as the oracle. It can still serve a cached answer for up to 5 minutes (`x-data-source: stale-cache`), and the adapter accepts it. The health factor on this page can then differ from the on-chain value on the Lend list. The pool simulation still guards the send. The fix needs the oracle prices from `lend.getPosition()` in `live/lend.ts`, which this page does not own.

## New terms
- **action bar**: the two buttons "Supply" and "Borrow" above the mobile tab bar.
- **chart section**: the mobile section with the "Rates", "Interest model" and "Details" tabs. It replaces the market info sheet.
