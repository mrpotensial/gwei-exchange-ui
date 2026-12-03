# 18. Portfolio

The Portfolio section is the wallet page. It shows the net worth, the token breakdown, the net worth history and the account tables. It also owns the Deposit and Withdraw overlays. The Withdraw overlay holds the only review step in the app.
Linear ticket: STE-80. The board doc is `design-v2/docs/08-portfolio.md`. The logged-out gate is in `design-v2/docs/10-global.md`.

## Routes

| Route | File | Desktop board | Mobile board |
|---|---|---|---|
| `/portfolio` | `src/app/(fusion)/portfolio/page.tsx` | G-Portfolio | G-Portfolio-Mobile |
| `/portfolio?tab=` | Same file | N-Portfolio-Tables, N-Portfolio-Empty | N-Portfolio-Tables-Mobile, N-Portfolio-Empty-Mobile |
| `/portfolio?wallet=deposit` | Same file | N-Portfolio-Deposit | N-Portfolio-Receive-Mobile |
| `/portfolio?wallet=withdraw` | Same file | G-Transfer | N-Portfolio-Send-Mobile |
| `/portfolio` with no session | Same file | N-Global-LoggedOut-Portfolio | N-Global-LoggedOut-Portfolio-Mobile |

The route file wraps `PortfolioPage` in `<Suspense>`. The page reads `tab` and `wallet` with `useSearchParams()`. The values of `tab` are `balances`, `lending`, `open`, `fills`, `orders` and `transfers`. Mobile also accepts `breakdown`. Desktop shows Breakdown above the account tables, so `tab=breakdown` opens Balances on desktop.
The page keeps the tab in local state, so a tab shows at once when the user selects it. The page then writes `tab` to the URL with `history.replaceState(null, …)`. The state must be `null`, because Next 16 skips its URL sync for a state that carries `__NA`. When the URL changes from outside, for example with Back, the page takes the new value.
The `wallet` parameter opens the Deposit or Withdraw overlay once. Then the page removes the parameter from the URL.
Deposit and Withdraw are overlays, not routes. Any page opens them with `openDeposit()` and `openWithdraw()` from `src/fusion/state/overlays.ts`. The shell mounts them.

## Components

| Component | File | What it does |
|---|---|---|
| `PortfolioPage` | `src/fusion/sections/portfolio/index.tsx` | Gates the page with `RequireSession`. Mounts the desktop tree from 1024px and the mobile tree below it. Owns the tab, the list or grid view and the chart range. |
| `WalletCard` | `cards.tsx` | Avatar, short address, copy button, network name, Deposit and Withdraw. The amber button follows the funds. |
| `NetWorthCard` | `cards.tsx` | The net worth and the hide button. |
| `BreakdownCard`, `BreakdownBody` | `cards.tsx` | The allocation bar and one row for each token. More than 4 tokens show the top 3 and an "Other" row. |
| `HistoryCard`, `MobileHistory` | `history.tsx` | The change line, the range chips, the line chart, the hover tooltip and the empty state. The desktop card also has the Value / P/L switch. |
| `AccountTables` | `account-tables.tsx` | The desktop section: tabs, list and grid switch, refresh button and the tab content. The section has a transparent background. Mobile has no list and grid switch. It always shows the list view. |
| `MobileTabs`, `MobileSection` | `account-tables.tsx` | The mobile section tabs and the section under them. `MobileTabs` scrolls the selected tab into view. |
| `TransfersTable` | `transfers.tsx` | The Deposits & withdrawals tab. Desktop has a table with Time, Direction, Amount, USD value and Transaction. Mobile has a card for each row. The table shows "In" in green and "Out" in red. |
| `OpenTab`, `FillsTab`, `OrdersTab`, `TransfersTab`, `LimitEmpty` | `account-tables.tsx` | Wrap the limit tables. They show the empty block of the tab when the list has no rows, and for Open orders when the `limit` service is off. |
| `BalancesList` | `balances.tsx` | The Balances list and grid, desktop and mobile. Shows "in orders" under the amount. Every row has a Withdraw action that opens the dialog with the token of the row. The desktop list has a "Withdraw" button beside "Trade". The desktop grid card has both buttons. The mobile list has a round icon button. The mobile grid card has a full-width "Withdraw" button at the bottom, because a header chip cuts the symbol at 375 px and 390 px. |
| `EmptyBlock`, `ErrorBlock`, `BalancesSkeleton` | `balances.tsx` | The empty block, the error block and the skeleton rows of a tab. The mobile skeleton rows keep the 44 px Withdraw chip column, so the USD column has the same place as in the loaded rows. |
| `LendingSection` | `lending.tsx` | The Lending summary, the "Your supplies" and "Your borrows" tabs and the rows. |
| `MobilePortfolio` | `mobile.tsx` | The mobile page: header, net worth, chart, Deposit and Withdraw buttons, section tabs and section. The net worth is 46px. The eye button is an 18px icon after "Net worth". Everything starts and ends on the 16px page edges, also the chart and the Balances and Breakdown content. |
| `DepositOverlay` | `overlays.tsx` | The Deposit dialog and sheet. |
| `WithdrawOverlay` | `overlays.tsx` | The Withdraw dialog and sheet. It mounts `WithdrawDialog`. |
| `WithdrawDialog` | `withdraw-flow.tsx` | The form, the review step, the results for the Sending, Sent and Failed steps, and the toast. `recipientProblem(to, own)` checks the recipient. |
| `DepositView` | `deposit-view.tsx` | The QR code, the address, "Copy address", "Get test tokens" and the network note. The note names the network. It says that every Monad asset arrives at this one address and that the user must keep some MON for fees. It warns that funds sent on another network can be lost. |
| `ModalShell` | `modal-shell.tsx` | One header for the 520px dialog and the bottom sheet. |
| `useHoldings`, `useRefresh` | `use-portfolio.ts` | The balances in the shape of the page, and the refresh button. |
| Helpers | `util.ts` | Dots for hidden amounts, the tab lists, the empty copy, the allocation colours and the chart model. |
| Withdraw draft | `withdraw-draft.ts` | Keeps the details for the toast "Retry" button. It never writes to storage. |

The open orders, fills and order history tables come from the limit section: `OpenOrdersTable` and `OrderHistoryTable` in `src/fusion/sections/limit/tables.tsx`. The Portfolio wrappers mount them with `chrome={false}`. The tables then take the Portfolio look. Rows are 56 px, the columns follow the board and each mobile row is a card. The wrappers draw the empty state of these tabs themselves, so the three tabs look the same as Balances and Lending. The mobile section adds no padding to the cards: each card carries the 16 px of the board. The limit section also owns `OrderFundsCard` in `limit/funds.tsx`. The Portfolio page does not mount it, because the Balances rows show "in orders" themselves.
The cross-unit exports of this section are `PortfolioPage` (`index.tsx`), `DepositOverlay` and `WithdrawOverlay` (`overlays.tsx`).

## Data

| Value or action | Service method | Mode today | Source |
|---|---|---|---|
| Balances, USD, share, "in orders" | `portfolio.getBalances()` through `usePortfolioBalances` | live | `GET /api/balances` and the chain. The hook adds the limit reserve when `limit` is on. |
| Net worth | `portfolio.getNetWorth()` through `useNetWorth` | live | The sum of the balance rows |
| Breakdown | Derived by `usePortfolioBreakdown` | live | The balance rows. The code leaves out test tokens. |
| Chart points and the change line | `portfolio.getNetWorthHistory()` through `useNetWorthHistory` and `useNetWorthChange` | live returns an empty list | Endpoint needed: see Backend integration |
| Open orders | `limit.listOpen()` | mock in development, off in production | Endpoint needed: the Gwei limit order service |
| Fill history, order history | `portfolio.listFills()`, `portfolio.listOrderHistory()` | live returns an empty list | Endpoint needed |
| Deposits & withdrawals | `portfolio.listTransfers()` through `useTransfers` | live returns an empty list | Endpoint needed: see Backend integration |
| Lending tab | `lend.getPosition()` and `lend.listMarkets()` | live | The pool on chain 143 |
| Deposit address and QR code | `useDepositAddress` | live | The active wallet |
| Fee and Max | `portfolio.getWithdrawQuote()` through `useWithdrawQuote` | live | A gas estimate over `/api/rpc` |
| Recipient is a contract | `useRecipientIsContract(address)` in `hooks/portfolio.ts`, which reads `eth_getCode` through `ctx.rpc` | live, in every mode | `/api/rpc` for the network of the chip. The query does not retry. A failed read shows nothing. |
| Withdraw | `portfolio.planWithdraw()` through `usePlanRunner` | live | A transfer signed with the session key |
| Hide balances | `settings.getPrefs()` through `useHideBalances` | live | A device store |
| Explorer link | `system.explorerTxUrl()` through `useExplorer` | live | `src/fusion/lib/constants.ts` |
| Faucet button | `useFaucetAvailability` | live | The `faucet` service mode. `NEXT_PUBLIC_FAUCET_ENABLED=false` turns the service off. |

The contract change of this build is additive. `WithdrawParams` has an optional `token` field. `getWithdrawQuote` takes an optional `token`. The live and mock adapters send an ERC-20 when `token` is set. The fee stays in MON. The dialog sends MON unless the overlay opens with a `token` prop.

## States

| State | How to see it | Board |
|---|---|---|
| Default | Scenario `{"auth":"loggedIn","limit":"empty"}` | G-Portfolio, G-Portfolio-Mobile |
| Open orders empty | Scenario `{"auth":"loggedIn","limit":"empty"}` and `/portfolio?tab=open` | G-Portfolio `tab: open` |
| Limit service off | Add `"fusion:data":"{\"*\":\"mock\",\"limit\":\"off\"}"` and open `/portfolio?tab=open`. The page shows Balances. Production turns `limit` off by default. | N-Portfolio-Empty `tab: open` |
| Tab Lending | `/portfolio?tab=lending` | G-Portfolio |
| Grid view | Select the grid icon | G-Portfolio |
| Hidden balances | Select the eye button | G-Portfolio |
| Range 1D, 1W, All | Select a chip | G-Portfolio |
| Empty wallet | Scenario `{"portfolio":"empty","lend":"empty","limit":"empty"}` | N-Portfolio-Empty, N-Portfolio-Empty-Mobile |
| Loading | Scenario `{"portfolio":"loading"}` | N-Portfolio-Loading, N-Portfolio-Loading-Mobile |
| Error | Scenario `{"portfolio":"error"}` | N-Portfolio-Loading, N-Portfolio-Loading-Mobile |
| Refreshing | Select the refresh button | N-Portfolio-Loading |
| Open order | Scenario `{"portfolio":"inorders"}` and `/portfolio?tab=open` | N-Portfolio-Tables |
| Funds in orders | Scenario `{"auth":"loggedIn"}` alone. USDC reads 312.40 with "100.00 in orders". | N-Limit-OrderFunds-Portfolio |
| Part fill, from the limit store | Scenario `{"limit":"partial"}` alone. USDC reads 272.40 with "60.00 in orders" and WMON reads 1,212.12. | N-Limit-OrderFunds-Portfolio `funds: partial` |
| Cancel | Select "Cancel" in Open orders. USDC reads 312.40, or 272.40 after a part fill. | N-Limit-Cancelled |
| History with the limit service off | Add `"fusion:data":"{\"*\":\"mock\",\"limit\":\"off\"}"` and open `/portfolio?tab=orders`. The market order shows. The `portfolio` service must be in mock mode. | None |
| Live Portfolio history | Set `portfolio` to `live`. With an empty history response, the chart area shows "Portfolio history is not available yet." Links to `fills` and `orders` open Balances. | None |
| Partial fill | Scenarios `{"portfolio":"partial","limit":"partial"}` | N-Portfolio-Tables `order: partial` |
| Cancelled order | Scenarios `{"portfolio":"cancelled","limit":"cancelled"}` | N-Portfolio-Tables `order: cancelled` |
| Many tokens | Scenario `{"portfolio":"many"}` | N-Portfolio-Tables `tokens: many` |
| No history | Scenario `{"portfolio":"nohistory"}` | N-Portfolio-Empty |
| Testnet | Set `gwei-selected-network` to `monad-testnet` | N-Portfolio-Empty `testnet: true` |
| Deposit | Select "Deposit" | N-Portfolio-Deposit, N-Portfolio-Receive-Mobile |
| Withdraw form | Select "Withdraw" | G-Transfer, N-Portfolio-Send-Mobile |
| Withdraw review, Sending, Sent | Fill the form and select "Review withdrawal" | G-Transfer, N-Portfolio-Send-Progress |
| Withdraw failed, cancelled | Scenario `{"portfolio":"rejected"}` | G-Transfer `reason: cancelled` |
| Withdraw failed, rejected | Scenario `{"portfolio":"fail-at-transfer"}` | G-Transfer `reason: rejected` |
| Withdraw toast | Close the dialog while it sends | N-Portfolio-Send-Progress |
| Zero balance | Scenario `{"portfolio":"zero"}` | N-Portfolio-Send-Mobile `zero: true` |
| Logged out | Scenario `{"auth":"loggedOut"}` | N-Global-LoggedOut-Portfolio, N-Global-LoggedOut-Portfolio-Mobile |

Add `"fusion:data":"{\"*\":\"mock\"}"` to localStorage for every scenario in this table. Without a `limit` scenario the limit mock holds one open order, which the boards with an empty Open orders tab do not show. Join a data scenario and a transaction scenario with `+`, for example `inorders+rejected`.

## Backend integration
1. Build `GET /api/portfolio/{address}/history?range=1d|1w|all`. Return `{ success: true, data: [{ t, usd, flowUsd }] }` from a snapshot job. `flowUsd` is the net deposits up to that time: the USD sent into the wallet minus the USD sent out. Without it, the P/L view shows the value change. Verify the Turnkey session on the route.
2. Set `HISTORY_ENDPOINT_READY` to `true` in `src/fusion/data/live/portfolio.ts`. The chart then replaces the empty state.
3. Build the swap execution log, then `GET /api/orders/{address}/history` and `/fills`. Set `ORDERS_ENDPOINT_READY` to `true` in the same file. Update `visibleTabs` in `util.ts` to show the history tabs in live mode when the endpoints are ready.
4. Build `GET /api/portfolio/{address}/transfers`. Return `{ success: true, data: TransferRow[] }`, newest first. Read the transfers from an indexer or an explorer API. The public RPC reads only 100 blocks for each request, and it cannot list MON transfers. A deposit is a transfer in with no transfer out in the same transaction. A withdrawal is a transfer out with no transfer in. Leave out swaps. Use the price at the time of the transfer for `usd`. Set `TRANSFERS_ENDPOINT_READY` to `true` and show the tab in live mode in `visibleTabs`. The same data gives `flowUsd` for step 1.
5. Build the Gwei limit order service. Set `NEXT_PUBLIC_FUSION_DATA="limit=live"`. The Open orders tab and the "in orders" lines then show real rows.
6. Decide if the net worth counts lend supply and debt. Today it counts wallet tokens only.
7. Test the Withdraw flow on Mainnet with a small amount. Send the first transaction alone and check `receipt.status`.

## Rules
1. One amber button in a view. An empty wallet makes Deposit amber. A funded wallet makes Withdraw amber. The order is always Deposit left, Withdraw right. `WalletCard` and `MobilePortfolio` enforce it.
2. Withdraw keeps its review step. Cancel on an open order has no confirm step. A trade has no confirm step.
3. The block labels of the form follow the board code: "Enter amount", "Insufficient MON", "Enter a recipient", "Invalid address". `WithdrawDialog` builds `blockLabel` in this order. "Invalid address" covers four causes. They are a bad format, a mixed-case address with a wrong EIP-55 checksum, the zero address and the active wallet. The hint under the field names the cause. An address in all lowercase or all uppercase is valid.
4. Max is the balance less the network fee, rounded down to 4 decimals. The service returns it in `max`. The review step shows the amount you typed, to the last decimal of the token, and the Total row adds the fee to it. The review never rounds the amount.
5. The recipient is never prefilled. The placeholder uses the network name.
22. The review step shows the full EIP-55 recipient address. The first 6 and the last 4 characters are bold, and the middle keeps full contrast. The toasts and the Sent line keep the short address.
23. A contract recipient gets a warning, not a block, because exchange deposit addresses and smart wallets are contracts. The warning reads "This is a contract. Make sure it can receive {symbol}." It shows as the form hint and as a note on the review step.
6. Close the dialog while it sends: the transaction continues. A toast tracks it. "Retry" opens the dialog again on the review step.
7. Red and green show only direction: the change line and the buy and sell sides. The failed withdrawal shows a white cross, as the boards do. The load error uses a grey icon.
8. The hide button replaces every amount with dots. This includes the chart ticks, the change line and the top bar pill.
9. Live mode shows no invented data. An empty history response shows "Portfolio history is not available yet." on desktop and mobile. Mock mode uses "History builds from your first day of activity."
10. The APY column of Balances is empty. No source gives a true APY.
11. "Get test tokens" needs the `faucet` service. The Deposit overlay also hides the link on `/faucet`.
12. The page has no Positions tab, no Holdings PnL, no Import wallet and no Export wallet. Settings holds the last two.
13. Open orders needs the `limit` service. Fill history, Order history and Deposits & withdrawals need the `portfolio` service in mock mode. A link to a hidden tab opens Balances. An available tab with no rows shows its own empty block, for example "No open orders".
14. A dialog or sheet gives the focus back to the control that opened it. `ModalShell` stores the opener when it mounts.
15. The range chips stay live while the history loads. They show no selection until the data arrives.
16. The balances query retries once after 500 ms. The error state shows within about 1.5 seconds.
17. The example history starts at the same value for every scenario. It ends at the net worth cut down to the cent, as the boards do. A wallet with no value (scenario `zero`) has no example history. Its dates use UTC, as the boards do. Real history uses the device zone.
18. Max waits for the fee quote. While the quote loads, Max does nothing and looks dimmed, so the field never takes the full balance without the fee.
19. The refresh icon spins while the first load runs as well as while a refresh runs.
20. In mock mode the balances follow the shared limit store. "in orders" is what the open orders reserve, so the row total never counts it twice. A cancel frees the reserve and removes "in orders". A new order reserves funds. A fill moves the totals by the fill. The scenarios `partial`, `funds-partial`, `partial-cancelled` and `funds-filled` hold a fill already, so pair each with the same limit scenario. With `limit` off the rows are the scenario totals and nothing is in orders. A sell order shows "in orders" only when the wallet holds the token: pair `limit=sell` with `portfolio=wmon`.
21. A failed withdrawal has two causes. A rejected transaction never reaches the chain. The text says "Nothing was sent." A transaction that reaches the chain and fails spends the fee. The text says "The transaction failed on the network. The network fee was spent." It also shows "View on explorer" with the hash. The toast has the same link.
24. The desktop history card has a Value / P/L switch next to the range chips. Value draws the net worth. P/L draws the profit and loss since the start of the range, so the dashed line is $0 and the ticks read "+$5" or "−$5". The change line reads "profit" or "loss" before the period. P/L is the value change minus the change in net deposits (`plPoints` in `util.ts`), so a deposit is not profit. The line is green above $0 and red below it, and the area fills the space between the line and $0. The $0 tick always shows. The percent uses the Modified Dietz method. Its base is the start value plus each deposit, weighted by the time that the deposit was in the wallet. The switch starts on Value and resets when the page loads again. Mobile has no switch.
25. Deposits & withdrawals lists the money that came into the wallet ("In") and went out of it ("Out"), newest first. The amount has a + or − sign. The tab leaves out swaps, because Order history shows them. The example rows add up to the example balances: 2,480 MON in, 332.40 USDC in and 20 USDC out.

### Layout and surfaces

- Desktop starts with the wallet card. Both layouts have a screen reader heading. The logged-out gate keeps its visible mobile title.
- The wallet, net worth and history cards on desktop use `--panel` (`#101117`). Each Breakdown row also uses `--panel`. The Breakdown section has a transparent background on both layouts. The chart tooltip uses `--chip` (`#1E1E26`).
- The desktop Balances list and limit tables have a 36 px header bar with a 10 px radius and `--panel` fill. The desktop Lending list has a plain 24 px header. Desktop Balances list rows are 64 px high. Mobile Balances list rows are 72 px high and use `--panel` on hover. The token name starts 72 px from the screen edge, in line with the wallet address. The value lines up with the token name. The row Withdraw button is 36 px with a 44 px touch area. Each grid card uses `--panel` on both layouts.
- Deposit puts the address in a `--chip` field. The QR tile shows a skeleton labeled "Loading QR code" while the address is absent.
- The Withdraw amount and recipient fields use `--chip`. "Max" and "Paste" use `--hover` (`#272730`) at rest and `--press` (`#30303A`) on hover or activation. The asset pill uses the same rest and hover colours. The review places its details directly on the dialog or sheet.

## Open items
1. The Lending summary shows "Example data" when the rates carry `isExampleRates`. This can occur in all-mock mode. Open orders shows the chip when `portfolio` is live and `limit` is mock. The history tabs never show this chip, because they need `portfolio` in mock mode.
2. The board shows no test tokens in Balances. The page lists claimed test tokens last, with the tag "Test token", a Withdraw action and no Trade button. The owner must confirm.
3. While the quote loads, the fee row shows a dash. When the quote ends with no fee, the row reads "Unavailable". The review adds the note "Network fee unavailable. You need some MON to send." with a "Retry" link. On mobile, Retry keeps its inline text look and has a 44 px by 44 px hit area. Withdraw stays enabled. The mock has no scenario for this state.
4. The mobile board N-Portfolio-Tables-Mobile has no Breakdown tab. The page keeps the Breakdown tab on mobile, as G-Portfolio-Mobile shows.
5. Withdraw sends MON by default. The overlay prop `token` sends an ERC-20. The Balances rows open it that way. On the Testnet chip, a test token withdrawal ends at "Nothing was sent.", because the quote runs on the network of the chip.
6. The desktop title of the dialog is "Transfer" on the form and in the Deposit view, as the board shows. The mobile title is "Withdraw".
7. The Deposit overlay opens the Deposit view with no switch, as N-Portfolio-Deposit shows. The Withdraw dialog has the switch.
8. The net worth includes funds in orders. Lend supply and debt are not added.
9. The Open orders, Fill history, Order history and Deposits & withdrawals tabs ignore the list and grid switch. The boards draw a grid of cards for each table. The limit section does not build the grid yet.
10. The mobile Withdraw progress toast can wrap and shows a dismiss button. The shell owns this board difference.

## New terms
- **action button**: the Deposit and Withdraw buttons of the mobile page. Each is 48 px high and takes half the page width.
- **draft**: the withdrawal details that the toast "Retry" button keeps for the dialog.
