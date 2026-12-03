# 13. Limit

The limit unit holds the limit order tables, the order funds card and the limit toasts. The Trade page, the mobile Tables tab and the Portfolio page mount the tables. The shell mounts the toasts once, so a fill shows on every page. The Gwei limit order service has no backend yet, so the service is `mock` in development and `off` in a production build. When the service is `off`, the limit surfaces hide: Open orders, the funds card and the limit toasts. Trade and Portfolio show their order and fill history tabs only in portfolio mock mode. Those tabs can show mock market rows when the limit service is off.
Linear ticket: STE-80. The board specs are in `design-v2/docs/04-limit-order.md` and N-Order-Toasts-Limit in `design-v2/docs/05-order-states.md`. The limit ticket (price box, "Place limit order") belongs to the ticket unit.

## Routes

The unit owns no page route. Other pages mount its components. The unit has one development page.

| Route | File | Desktop board | Mobile board |
|---|---|---|---|
| `/trade/[base]` (Open orders, History) | `src/app/(fusion)/trade/[base]/page.tsx` | T-Limit-4-Open, N-Limit-History | TM-Open-Orders, N-Limit-History-Mobile |
| `/portfolio` (Open orders, Fill history, Order history) | `src/app/(fusion)/portfolio/page.tsx` | N-Limit-OrderFunds-Portfolio | N-Limit-OrderFunds-Portfolio-Mobile |
| Every route (fill toasts) | `src/fusion/shell/FusionShell.tsx` | N-Limit-Filled-Markets | N-Limit-Filled-Mobile |
| `/dev/limit` (development only) | `src/app/(fusion)/dev/limit/page.tsx` | N-Order-Toasts-Limit | N-Limit-OrdersEmpty-Mobile |

## Components

| Component | File | What it does |
|---|---|---|
| `OpenOrdersTable` | `src/fusion/sections/limit/tables.tsx` | Shows the open orders with a one-click "Cancel". Shows "Cancelling", part fills, the Loading state, the Error state and the Empty state. Returns `null` when the limit service is off, so the parent hides its Open orders tab. |
| `OrderHistoryTable` | `src/fusion/sections/limit/tables.tsx` | Shows History. The `sub` prop selects "Orders" or "Fills". Limit rows and market rows show together. With the limit service off it shows the market rows only. |
| `OrderFundsCard` | `src/fusion/sections/limit/funds.tsx` | Lists each token that open orders hold. Returns `null` when no funds are in orders. |
| `InOrdersNote` | `src/fusion/sections/limit/funds.tsx` | Shows the grey note "100.00 in orders" for a balance row. |
| `LimitEventToasts` | `src/fusion/sections/limit/toasts.tsx` | Watches the order events of the wallet. Raises the part fill and fill toasts on every page. |
| `limitToast` | `src/fusion/sections/limit/notify.ts` | Holds every toast call for place, cancel and fill. The ticket calls it for the place toasts. |
| `useCancelOrder` | `src/fusion/sections/limit/hooks.ts` | Runs the cancel of one order and raises its toasts. |
| `useHistoryRows`, `useFillRows` | `src/fusion/sections/limit/hooks.ts` | Merge the limit rows with the market rows from the portfolio service. |
| `useExplorerHref`, `useCheckHistory`, `useRefreshOrders` | `src/fusion/sections/limit/hooks.ts` | Build an explorer link for a hash. Open Trade on the History tab. Refresh the order lists. |
| `model.ts` | `src/fusion/sections/limit/model.ts` | Holds the row models, the number formats and all toast copy. Has no React code. |
| `parts.tsx` | `src/fusion/sections/limit/parts.tsx` | Holds the side pill, the fill bar, the transaction link, the empty states and the skeleton rows. The transaction link has six variants: `desktop`, `icon` and `mobile` for Trade, and `inline`, `chip` and `plain` for Portfolio. A desktop row without a hash gets a span with the hidden text "Transaction not available yet", not a link. A mobile row without a hash links to the wallet page on the explorer. |
| `LimitHarness` | `src/fusion/sections/limit/harness.tsx` | Mounts the components alone on `/dev/limit`. A production build returns 404. |

### Props

| Component | Props |
|---|---|
| `OpenOrdersTable` | `pair?: PairRef`, `layout: "desktop" or "mobile"`, `chrome?: boolean`. A `pair` hides the orders of other pairs and adds the units to the column names. It also lets the narrow layout drop the pair text. Trade passes it. |
| `OrderHistoryTable` | `pair?: PairRef` (reserved), `layout`, `sub: "orders" or "fills"`, `chrome?: boolean`, `onSubChange?`. On mobile the table has its own toggle. |
| `OrderFundsCard` | `layout`, `className?`. |

Desktop tables fill the parent panel. The parent must be a flex column. The parent owns the tab row, the "Orders" and "Fills" toggle and the refresh button. The refresh button of the Open orders and History tabs calls `useRefreshOrders()` from `src/fusion/sections/limit/hooks.ts`. Mobile tables bring their own panel, title row and refresh button.

### Desktop layouts

Each desktop table measures its own width and picks one of two grids. Header and rows use the same grid, so the columns line up. The full grid is the board layout. The narrow grid applies when the panel is narrower than the full grid needs. Trade at 1280 x 800 gives the table 576 px, at 1440 x 900 it gives 736 px.

The header bar is 36 px high with a 10 px radius. It sits above the row scroller. The row scroller uses `overscroll-contain`.

| Table | Full grid needs | Narrow grid needs | What the narrow grid drops |
|---|---|---|---|
| Open orders | 729 px | 548 px | The pair text (only with a `pair`), the side arrow. The percent of a part fill moves to the bar line. |
| History, Orders | 734 px | 536 px | The pair text, the side arrow, the "avg" note (a tooltip keeps it), the Tx hash text (the icon stays). |
| History, Fills | 720 px | 536 px | The Pair column, the side arrow, the unit of the fee (the header says "Fee (MON)"). |

The Open orders full grid follows the board tracks. On Trade at 1440, Size ends at 336 and Price at 459. On Portfolio they end at 672 and 928. The Cancel button is 65 x 28 on Trade and 73 x 32 on Portfolio (the table with units).

### Portfolio look

`chrome` is true by default and gives the Trade look. Portfolio passes `chrome={false}`, because its page owns the tabs. The tables then follow N-Portfolio-Tables and N-Portfolio-Tables-Mobile.

| Part | Trade look | Portfolio look |
|---|---|---|
| Desktop row | 40 px, radius 8, 8 px gap below the header | 56 px, radius 14, no gap below the header |
| Desktop header fill | `--chip-faint` (#17171E) inside the account card | `--panel` (#101117) on the page |
| Desktop row hover | `--chip` (#1E1E26) | `--panel` (#101117) |
| Open orders grid | The full and narrow grids above | `minmax(220px,1.5fr) 1fr 1fr 1.2fr 144px`, gap 16 |
| Order history grid | The full and narrow grids above | `112px minmax(220px,1.5fr) 1.1fr 1fr 0.6fr 0.8fr 144px`, gap 16 |
| Fill history grid | The full and narrow grids above | `112px minmax(120px,1fr) 88px 1.2fr 1fr 1fr 1fr 40px`, gap 16 |
| Size cell | Grey decimals, no unit with a `pair` | Plain digits and the token symbol |
| Filled cell | Part fills show the text over the bar | The bar (272 px at 1440) and one grey line: "1,212.12 / 3,030.30 · 40%" |
| History cells | Time at 13 px, "avg" in grey, Tx pill | Time at 14 px, "0.034439 avg" as one value, Tx link with no pill, 32 px explorer chip on a fill |
| Mobile | One panel with a title row and a divider between rows | One card for each row, labelled "Size", with the footer "6 Oct 02:04 · Filled 100%" and the plain link "View on explorer" |

Open orders cards on mobile use the label "Amount" in both looks, as both boards do. The page that mounts the tables adds no padding of its own: each Portfolio card carries the board padding of 16 px.

The mobile Trade History toggle uses `--chip` for the group and `--hover` for the selected option. Hover changes only the text colour on the other option.
The order funds card uses `--panel` as its only card fill.

Check a layout with `[role=table]`: `scrollWidth` must equal `clientWidth` at 1280 x 800, 1440 x 900 and 1100 x 800. Open `/dev/limit?panel=open&w=608` to see the 1280 panel alone. A blank panel is a defect: with `{"*":"mock","limit":"off"}` open `/portfolio?tab=orders` and `/portfolio?tab=fills`. Both must show the market rows or an empty state.

## Data

| Value or action | Service method | Mode today | Source |
|---|---|---|---|
| Open orders | `limit.listOpen()` through `useOpenOrders()` | mock | Endpoint needed: `GET /api/limit/orders?status=open,partial` |
| Cancel | `limit.planCancel()` through `useCancelLimit()` | mock | Endpoint needed: `DELETE /api/limit/orders/{orderId}` |
| Past limit orders | `limit.listHistory()` through `useLimitHistory()` | mock | Endpoint needed: `GET /api/limit/orders?status=partial,filled,cancelled` |
| Limit fills | `limit.listFills()` through `useLimitFills()` | mock | Endpoint needed: `GET /api/limit/fills` |
| Funds in orders | `limit.getReserved()` through `useReservedFunds()` | mock | Endpoint needed: `GET /api/limit/reserved`, or derive from open orders |
| Fill and cancel events | `limit.subscribeEvents()` through `useLimitEvents()` | mock | Endpoint needed: WebSocket channel `orders` |
| Market rows in History | `portfolio.listOrderHistory()` and `portfolio.listFills()` | live | The legacy endpoint returns an empty list. The rows come when the portfolio service gets a source. |

The list reads retry once after 500 ms (`LIST_RETRY` in `src/fusion/data/hooks/limit.ts`), so the Error state shows about 1 second after a failed read. The list reads stay idle while the service is `off`. The live adapter in `src/fusion/data/live/limit.ts` makes no request. It returns empty lists and rejects `planPlace` and `planCancel` with `limit_unavailable`.

## States

Use `localStorage["fusion:data"]` = `{"*":"mock"}` and `localStorage["fusion:scenario"]` = `{"auth":"loggedIn","limit":"<scenario>"}`. Open `/dev/limit?panel=open|history|funds|toasts` with `sub=orders|fills` and `layout=desktop|mobile`. The parameters `w` and `h` set the size of the desktop panel in pixels (default 768 x 168). The parameter `fire=placing|placed|placeFailed|cancelFailed|filled` shows that toast through the shell toaster at its real position.

| State | How to see it | Board |
|---|---|---|
| One open order, 0% filled | Scenario `default`, panel `open` | T-Limit-4-Open, TM-Open-Orders |
| "Cancelling" on the row | Select "Cancel" on the order | T-Limit-5-Cancelling |
| Cancel done, funds back (full) | Select "Cancel" on scenario `default`. The toast says "100.00 USDC is back in your wallet". | N-Limit-Cancelled |
| Cancel done after a part fill | Select "Cancel" on scenario `partial`. The toast says "60.00 USDC is back in your wallet". | N-Limit-Cancelled (`cancel: partial`) |
| Cancel failed | Scenario `default+fail-at-cancel`, select "Cancel". Select "Retry". | N-Limit-Failed (`err: cancel`) |
| Place failed | Scenario `maxsize`. The ticket raises `limitToast.placeFailed`. To see the toast alone, add `fire=placeFailed`. | N-Limit-Failed (`err: place`), N-Limit-Failed-Mobile |
| Part filled order | Scenario `partial`. The row shows "1,212.12 / 3,030.30" and 40%. | N-Limit-Filled |
| Filled order | Scenario `filled`. Open orders is empty. | N-Limit-Filled (`fill: full`) |
| Fill toast on any page | Scenario `fill` on `/markets`. The toast shows after 4 seconds. | N-Limit-Filled-Markets |
| Part fill toast | Scenario `partfill`. | N-Limit-Filled |
| History, Orders and Fills | Panel `history`, `sub=orders` or `sub=fills` | N-Limit-History |
| History, loading | Scenario `loading` | N-Limit-History (`load: loading`) |
| History, empty | Scenarios `limit=empty` and `portfolio=empty` | N-Limit-History (`load: empty`) |
| History, "Partly filled" | Scenario `partial` | N-Limit-History (`order: partial`) |
| Open orders, empty | Scenario `empty` or `cancelled` | N-Limit-OrdersEmpty |
| Sell order lifecycle | Scenarios `sell`, `sellpartial`, `sellfilled`, `sellcancelled` | N-Limit-SellOrder |
| Order funds | Panel `funds` with scenario `default` | N-Limit-OrderFunds |
| "in orders" on a balance row | Scenario `limit=default` alone. USDC reads 312.40 with "100.00 in orders". | N-Limit-OrderFunds, N-Limit-OrderFunds-Portfolio |
| Balance rows after a part fill or a fill | Scenario `limit=partial` or `limit=filled` alone. A part fill gives USDC 272.40 with "60.00 in orders" and WMON 1,212.12. A fill gives USDC 212.40 and WMON 3,030.30. | N-Limit-Filled |
| Balance rows after a cancel | Select "Cancel" on the default order: USDC reads 312.40 and the note goes. With `limit=partial`: USDC reads 272.40. | N-Limit-Cancelled |
| "Your open order" dot in the book | Scenario `limit=default` (buy at 0.033000) or `limit=sell` (sell at 0.035700) on Trade. | T-Limit-4-Open |
| Load error | Scenario `error`. The table shows "Try again" after about 1 second. | None |
| Limit service off | Data `{"*":"mock","limit":"off"}`. History shows market rows on Trade, on Portfolio and in the mobile Tables section. Open orders hides. | None |
| Toast gallery | Panel `toasts` | N-Order-Toasts-Limit |

Scenarios `cancelledpartial`, `filled`, `sell`, `sellpartial`, `sellfilled` and `sellcancelled` are new. The mock adapter header and `src/fusion/data/fixtures/limit.ts` list them.

## Backend integration

1. Build the endpoints in the Data table. Keep the shapes in `src/fusion/data/contracts/limit.ts`.
2. Include the status `partial` in the history endpoint. The History board shows "Partly filled" rows.
3. Add the optional field `txHash` to `limitEventSchema`. The toast link then opens the fill transaction.
4. Write the live adapter in `src/fusion/data/live/limit.ts`. Parse every response with the zod schemas.
5. Open the WebSocket channel `orders` for the wallet. Call the listener with `placed`, `partial`, `filled`, `cancelled` and `failed` events.
6. Set `NEXT_PUBLIC_FUSION_DATA="limit=live"` for the build. The tables, the toasts and the funds card start without a code change.
7. Return the market fills through `portfolio.listOrderHistory()`. `OrderHistoryTable` already merges them.

## Rules

- One select on "Cancel" cancels. No dialog opens. `useCancelOrder` starts the plan at once.
- A fill or a cancel returns the funds to the wallet at once. The code has no "Return to wallet" step.
- A success toast closes after 5 seconds and always has "View on explorer". It has a close button on desktop too (doc 04 rule). A progress toast has no close button. An error toast has "Retry".
- On mobile, a cancel error also has "Check History". It opens Trade with `?tab=history&hsub=orders` and closes the toast. Trade shows Balances if History is unavailable.
- A cancelled passkey prompt closes the progress toast and shows no error.
- Green and red mark the side pill only. Error toasts use the error style of the kit.
- A part fill row shows "filled / size" and the percent. A row at 0% shows the bar and "0%".
- `OpenOrdersTable` returns `null` when `isEnabled("limit")` is false. `LimitEventToasts` does the same. The parent hides the Open orders tab then. The parent checks the portfolio mode for the history tabs.
- The wallet balance row of a token updates after a place, a fill or a cancel. The plan runner and `useLimitEvents` invalidate the limit and portfolio queries. The mock portfolio reads the limit store on every read, so a mock place, fill or cancel changes the row. The funds in orders never count twice: the row total includes them.
- For a pair with a mock order book, Trade marks the visible levels that match open orders. The code adds a row if the order has no level and fits in view. The new row shows the order size and raises the totals below it. It has a white dot. Desktop adds a chip fill.
- The limit service has its own contract. The live Trade book adapter reports no levels, so the order markers currently appear only with a mock book.
- Toast copy is in `model.ts` only. Change copy there.

## Open items

Copy and style conflicts between boards. No owner answer exists yet, so the build applies one rule. The toast board N-Order-Toasts-Limit (table in `05-order-states.md`) sets the words. The limit boards of doc 04 set the toast chrome. Each answer goes to `design-v2/brief/FEATURES.md` and to this doc.

| Question | Boards | Code today |
|---|---|---|
| Title after a part fill and a cancel | N-Order-Toasts-Limit: "Order cancelled, 40% filled". N-Limit-Cancelled: "Order cancelled". The portfolio doc: "Order cancelled · 40% filled". | "Order cancelled, 40% filled" (`cancelledCopy`) |
| Amount format of a sell cancel | N-Limit-SellOrder: "1,000 WMON". N-Order-Toasts-Limit: "1,000.00 WMON". | "1,000.00 WMON is back in your wallet" |
| Line of a full fill on Trade | N-Limit-Filled: "3,030.30 WMON for 100.00 USDC". N-Order-Toasts-Limit and N-Limit-OrderFunds-Portfolio: "is in your wallet". | "is in your wallet" on Trade and Portfolio, "for 100.00 USDC" on other pages (`fillCopy`) |
| Dismiss icon on a desktop success toast | Doc 04 boards show it. N-Order-Toasts-Limit shows none. | Shown: the place, cancel and fill toasts pass `dismissible`. The gallery at `/dev/limit?panel=toasts` follows N-Order-Toasts-Limit and shows none. |
| Dismiss icon on a progress toast | N-Limit-SellOrder-Mobile shows one while it cancels. The doc 04 rule says none. | None |
| Time zone of History | The boards show 6 Oct 02:09, which is UTC. | A mock source shows UTC, so every viewer sees the board times. A live source shows the device zone (`historyTimeZone()` in `model.ts`). |
| Label of the balance note | The owner plan says "Reserved for open orders". The boards say "in orders". | "in orders" |

Open items.
- Placeholders. `[max]` and `[min]` stay in the place error line when the service sends no size limit. The history rows keep `[0x…]` while a row has no transaction hash. The placeholder is plain text with hidden text "Transaction not available yet", and it is not a link.
- Fill toast on Markets follows N-Limit-Filled-Markets. `limitToast.fill` passes `layout: "stacked"`, `placement: "top-centre"`, `detail` ("WMON / USDC · 0.033000") and `dismissible` when the page is not Trade or Portfolio. The kit draws a 360 px card, 72 px from the top. The link and the detail share one row. It has a close icon and the countdown bar.
- Trade and Portfolio send hidden tabs to Balances. Open orders needs an enabled limit service. Trade "History" and Portfolio "Order history" and "Fill history" need portfolio mock mode.
- Mobile toast cards with one link are 98 px tall, as in N-Order-Toasts-Limit. The link keeps a 44 px target and takes 28 px of height. A card with a button row is 118 px tall.
- The order funds card is not on a board. It shows one row for each token with "in orders". `OrderFundsCard` has no mount yet: the Portfolio balance rows show the note themselves. Trade and Portfolio can use `InOrdersNote`, so the format lives in one place.
- The mock portfolio reads the limit store (`limitOrdersStore()`). The scenarios `portfolio=partial`, `funds-partial`, `partial-cancelled` and `funds-filled` already hold a fill, so pair each with the same limit scenario. The mock takes off the fill it holds first. A reserve needs a wallet row: a sell order of WMON shows "in orders" only when the wallet holds WMON, so pair `limit=sell` with `portfolio=wmon`.
- The History cards and rows that have no hash keep a grey `[0x…]` on desktop. On mobile they link to the wallet page on the explorer, because the board shows the link on every row.
- The Portfolio tables ignore the list and grid switch. The boards draw a grid of cards for each table. The limit section does not build them yet.
- `OrderHistoryTable` shows every pair of the wallet. History rows carry a pair label and no token addresses, so the `pair` prop stays reserved. The narrow grids drop the pair text. They keep it as a tooltip and as hidden text on the row, so a list of mixed pairs stays readable.
- The open orders error state has "Try again" and has no board. Its copy comes from the kit pattern.
- Custody. The boards show that funds leave the available balance. `planPlace` may need an approve step before the place step. The plan model supports it.
- The first mobile History card has a divider above it. N-Limit-History-Mobile has the same line (checked in every state), so it stays.

## New terms

None.
