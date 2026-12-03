# 10. Markets

The markets unit builds the Markets page, the search overlay, the quick buy flow and the footer ticker. The page lists the tokens with the price, the 24h change, the 24h volume, the liquidity and the market cap. The user finds a token, saves it to the Watchlist, or buys it with quick buy. The unit owns the route `/markets`. The shell mounts the search overlay and the footer ticker.
Linear ticket: STE-80. The board specs are in `design-v2/docs/01-markets.md`. The mobile logged-out board is in `design-v2/docs/10-global.md`.

The page title "Markets" uses an `sr-only` heading. The stats strip starts the desktop page below the top bar.

## Routes

| Route | File | Desktop board | Mobile board |
|---|---|---|---|
| `/markets` | `src/app/(fusion)/markets/page.tsx` | F-Markets | F-Markets-Mobile |
| `/markets?tab=watchlist` | `src/app/(fusion)/markets/page.tsx` | N-Markets-Watchlist | N-Markets-Watchlist-Mobile |
| `/markets` (logged out, mobile) | `src/app/(fusion)/markets/page.tsx` | None | N-Global-LoggedOut-Markets-Mobile |
| Search overlay | `src/fusion/sections/markets/overlays.tsx` | G-Search | N-Markets-Search-Mobile |

The page keeps its state in the URL query. Every value that equals its default stays out of the URL.

| Query key | Values | Default |
|---|---|---|
| `tab` | `all`, `trending`, `new`, `watchlist` | `all` |
| `sort` | `vol`, `price`, `chg`, `mcap`, `liq`, `name`, `swaps`, `age` | `vol` |
| `dir` | `asc`, `desc` | `desc`. `name` and `age` start with `asc`. |
| `mcap` | `lt100k`, `100k-1m`, `1m-10m`, `gt10m` | All |
| `liq` | `vlow`, `low`, `med`, `high` | All |
| `chg` | `pos`, `neg`, `up5`, `dn5` | All |
| `q` | Text of the "Filter tokens" field. 64 characters at most. | Empty |

A tab change and a sort in a column header add a history entry, so Back works. A change in the "Sort and filter" dialog replaces the current entry. Text in the filter field does the same. The replace call passes `null` as the history state, because Next.js 16 skips the sync with `useSearchParams()` for a state that carries its own marker. The columns and the quick buy amount are device values and are not in the URL.

## Components

| Component | File | What it does |
|---|---|---|
| `MarketsPage` | `src/fusion/sections/markets/index.tsx` | Reads the URL, builds the state of the page, and shows the desktop or the mobile layout. Mounts the amount sheet, the "Not enough MON" sheet and the "Sort and filter" overlay. |
| `DesktopMarkets` | `src/fusion/sections/markets/desktop.tsx` | Stats strip, tabs, toolbar and the token table on the page surface. The table has its own scroll area. |
| `MobileMarkets` | `src/fusion/sections/markets/mobile.tsx` | Header, stats card, group chips, toolbar and the token list. The list scrolls inside its area. |
| `MarketsStats` | `src/fusion/sections/markets/stats.tsx` | Shows the desktop stats strip and the mobile stats card. |
| `SortFilterOverlay` | `src/fusion/sections/markets/sort-filter.tsx` | The "Sort and filter" dialog (desktop) and sheet (mobile). Mobile has no "Columns" group. |
| `QuickBuyProvider`, `useQuickBuyController` | `src/fusion/sections/markets/quick-buy.tsx` | Hold the quick buy amount, the MON balance, the buy in progress and the result toasts. |
| `QuickBuyButton` | `src/fusion/sections/markets/quick-buy.tsx` | The button of a row: "Buy", "Buying" or "Low balance". MON and WMON have no button. |
| `QuickBuyBar`, `QuickBuyBarMobile`, `AmountForm`, `AmountSheet` | `src/fusion/sections/markets/quick-buy.tsx` | The toolbar chip, the amount popover and the amount sheet. |
| `NotEnoughMonPopoverBody`, `NotEnoughMonSheet` | `src/fusion/sections/markets/quick-buy.tsx` | The "Not enough MON" popover under a row (desktop) and the sheet (mobile). |
| `StaleBanner`, `ErrorPanel`, `WatchlistEmpty`, `GroupEmpty`, `NoMatch` | `src/fusion/sections/markets/states.tsx` | The inline states of the list. |
| `Star`, `starLabel`, `TokenStar` | `src/fusion/sections/markets/states.tsx` | The Watchlist star. `overlays.tsx` imports `Star` from here, so the lazy search overlay stays out of the page chunk. |
| `WatchedStar`, `RowActionsSheet`, `useRowActions` | `src/fusion/sections/markets/row-actions.tsx` | Show the mobile Watchlist mark and provide the sheet for mobile row actions. |
| `SearchOverlay` | `src/fusion/sections/markets/overlays.tsx` | The search dialog (desktop) and sheet (mobile). Cross-unit export. A result row shows the short contract address beside the symbol on both tabs. |
| `StatusTicker` | `src/fusion/sections/markets/ticker.tsx` | The footer ticker with the hover card. Cross-unit export. The status bar mounts it. |
| `useMarketsParams` | `src/fusion/sections/markets/params.ts` | Reads and writes the URL query. |
| `useMarketsView` | `src/fusion/sections/markets/use-markets.ts` | Gives the rows, the list state and the counts to both layouts. |
| `helpers.ts` | `src/fusion/sections/markets/helpers.ts` | Row links, quick buy rules, the sort and filter options and the column list. No React code. |
| `useEndReached` | `src/fusion/sections/markets/scroll.ts` | Loads the next page when the end of the list scrolls into view. |
| `MarketsUi` | `src/fusion/sections/markets/types.ts` | The type of everything the two layouts need. The page builds it once. |

`StatusTicker` takes an optional prop `live`. The status bar passes it. Without the prop, the component reads the connection itself.

### Market stats

On desktop, 5 separate cards show "24h volume", "24h swaps", "MON price", "Tokens listed" and "Trading pairs". Each card uses `--panel` and has a 56 px height. The strip has a 72 px height. Each value uses 20 px bold text. The MON price card also shows the 24h change badge if the pair stats have a change value.

On mobile, 1 `--panel` card shows "MON price" on the left. The price uses 22 px extra bold text. It has a change badge when the change value is available. The right side shows the volume with "24h vol" above the count with "swaps". Both layouts use skeletons for stats while their data loads.

## Data

| Value or action | Service method | Mode today | Source |
|---|---|---|---|
| Token rows, paged | `market.listTokens()` through `useMarketTokensInfinite()` | live | `GET /api/tokens/market` |
| Tab counts | `market.getTabCounts()` through `useMarketTabCounts()` | live | Derived from the full list |
| Filter field, 2 or more characters | `market.searchTokens()` through `useMarketSearchRows()` | live | `GET /api/tokens/search` |
| 24h volume, 24h swaps, token count and pair count | `market.getSummary()` through `useMarketSummary()` | live | `GET /api/market/summary`. The adapter returns `volume24h`, `swaps24h`, `tokenCount` and `pairCount`. The cards show a dash when a value is absent. |
| MON price and 24h change in the stats | `market.getPairStats()` through `usePairStats()` | live | WMON / USDC pair stats for the active network |
| Live price ticks | `market.subscribeTokens()` through `useMarketStream()` | live | WebSocket channel `market` |
| Sparkline column | `market.getSparklines()` through `useSparklines()` | live, empty | Endpoint needed: `GET /api/tokens/sparklines`. The adapter does not request it while the constant `SPARKLINES_ENDPOINT` in `src/fusion/data/live/market.ts` is false, so the console has no 404. Until then the column hides after the first finished read. |
| Footer ticker | `market.getTicker()` through `useTicker()` | live | Up to 15 eligible tokens by 24h volume |
| Watchlist, stars | `watchlist.list()`, `watchlist.toggle()` through `useWatchlist()`, `useToggleWatch()` | live (device copy) | Logged out: the device list in `localStorage`. Logged in: the account list on this device, under the Main wallet address. The device list merges into it at login and clears only after that write worked. The adapter does not call `/api/favorites`. Endpoint needed: authenticated `/api/watchlist`. |
| Quick buy amount | `settings.getPrefs()` through `useQuickBuyAmount()` | live (device) | `localStorage` key `gwei-quickbuy-amount` |
| Visible columns | `settings.getPrefs()` through `usePrefs()` | live (device) | `localStorage` key `gwei-market-columns` |
| MON balance | `portfolio.getBalances()` through `usePortfolioBalances()` | live | `GET /api/balances` |
| MON in USD ("per buy" line) | `market.getMonUsd()` through `useMonUsd()` | live | The WMON price of the token list |
| Quick buy | `swap.getQuote()` and `swap.plan()` through `useQuickBuyRun()` | live | `POST /api/swaps/quote`, then one swap transaction signed by the session key |
| Lend rows in search | `lend.listMarkets()` through `useLendMarkets()` | live | `GET /api/lending` |

The unit added two hooks to `src/fusion/data/hooks/market.ts`. `useMarketSearchRows()` filters the loaded rows for 1 character and searches the server for 2 or more. `useQuickBuyRun()` runs one quick buy with the fixed 1% slippage and the 5% price impact limit. It stops before any signature when the quote measured a price impact above 5% (`priceImpactSource` is "quote"). A USD estimate never stops a buy. A quote with an estimate or an unknown impact does not stop the buy. The unit also added the optional `enabled` option to `useMarketTokens()` and `useMarketTokensInfinite()`. Both adapters supply the new `swaps24h` and `pairCount` fields in the market summary contract.

The default scenario of the mock `watchlist` service now holds WMON and USDC, as the boards show. Before, it held WMON, APR, CHOG and tWMON2.

## States

Use `localStorage["fusion:data"]` = `{"*":"mock"}` and `localStorage["fusion:scenario"]` = `{"auth":"loggedIn"}` for the board account. Add scenarios per service. Open `/markets?__overlay=search` in development to open the search overlay.

| State | How to see it | Board |
|---|---|---|
| Table, logged out | Scenario `{"auth":"loggedOut"}` | F-Markets |
| List, logged in | Scenario `{"auth":"loggedIn"}` at 390 x 844 | F-Markets-Mobile |
| Logged out, mobile | Scenario `{"auth":"loggedOut"}` at 390 x 844. The header shows "Log in". | N-Global-LoggedOut-Markets-Mobile |
| "Loading more tokens…" | Scroll the table to the end, or select "Load more" | F-Markets (`loading: true`) |
| End of the list | Load every page. Desktop ends on the last row with no line. Mobile shows "All 52 tokens loaded". | F-Markets (`count: 52`) |
| "Copied" for 2 seconds | Select Copy address on a row | F-Markets (`copied: APR`) |
| First load | Scenario `{"market":"loading"}` | N-Markets-Loading, N-Markets-Loading-Mobile |
| No data, market load error | Scenario `{"market":"error"}`. Select "Try again". | N-Markets-Error, N-Markets-Error-Mobile |
| Old prices, refresh error | Scenario `{"market":"stale"}`. Select the refresh icon. | N-Markets-Error (`cached: true`) |
| Filter field | Type in "Filter tokens" | N-Markets-Filter, N-Markets-Filter-Mobile |
| "Searching all tokens…" | Type 2 characters. The server search runs. | N-Markets-Filter (`searching: true`) |
| "No tokens match “text”" | Type text that no token has | N-Markets-Filter |
| Watchlist tab with tokens | Scenario `{"watchlist":"default"}`, select "Watchlist" | N-Markets-Watchlist, N-Markets-Watchlist-Mobile |
| Watchlist tab, empty | Scenario `{"watchlist":"empty"}`, select "Watchlist" | N-Markets-Watchlist (`empty: true`) |
| "Trending" and "New" in live mode | Select the tab in live mode. The adapter proposal in `market.logic.ts` gives the rows. | None |
| "Trending" and "New" with rows, mock | Scenario `{"market":"groups"}`, select "Trending" or "New". 5 tokens grow in volume and 5 tokens are 1 to 6 days old. The default scenario keeps both tabs empty, because the boards show no volume change and no young token. | None |
| Empty group tab | Select "Trending" or "New" in a mock scenario or in live mode when no token passes the proposal. | None |
| Sort and filter | Select "Sort and filter" | N-Markets-SortFilter, N-Markets-SortFilter-Mobile |
| "Show 0 tokens" | Select the liquidity filter "High" | N-Markets-SortFilter (`sf: nomatch`) |
| Extra columns | Select "Swaps", "Makers" and "Age" in "Columns" | N-Markets-SortFilter (`sf: columns`) |
| Quick buy amount | Select the chip "0.5 MON" | N-Markets-QuickBuyAmount, N-Markets-QuickBuyAmount-Mobile |
| Amount above the balance | Type 5000 in the amount field | N-Markets-QuickBuyAmount (`qa: above`) |
| Empty amount | Clear the amount field. "Done" turns grey on mobile. | N-Markets-QuickBuyAmount (`qa: empty`) |
| "Low balance" and "Not enough MON" | Scenario `{"portfolio":"lowmon"}`, or set the amount above the balance. Select "Low balance". | N-Markets-LowBalance, N-Markets-LowBalance-Mobile |
| Logged-out quick buy | Scenario `{"auth":"loggedOut"}`. Select "Buy". The login overlay opens. | N-Markets-QuickBuy-States, N-Markets-QuickBuy-States-Mobile |
| "Buying" and the success toast | Scenario `{"auth":"loggedIn"}`. Select "Buy". | T-QuickBuy, N-Markets-QuickBuy-Mobile |
| "Quick buy failed" with "Retry" | Scenario `{"swap":"fail-at-swap"}`. Select "Buy". | N-Markets-QuickBuy-Mobile (`qb: failed`) |
| "Quick buy cancelled" with "Retry" | Scenario `{"swap":"rejected"}`. Select "Buy". | None. The ticket unit says "Buy cancelled" for the same event. The owner must confirm the copy. |
| Ticker card | Move the pointer over a ticker token, or focus it | N-Markets-TickerCard |
| Search overlay | Select the top bar field, or type "/" | G-Search, N-Markets-Search-Mobile |
| Search, "Lend" tab | Select "Lend" in the overlay | G-Search (`tab: lend`) |
| Search, watchlist only | Select the "Watchlist" chip | G-Search (`favOnly: true`) |

## Backend integration

1. The proxy `src/app/api/tokens/market/route.ts` forwards `sortBy` and `order`. Ask the backend to sort the full list. The adapter can then drop its client sort.
2. `GET /api/market/summary` returns `volume24h`, `totalSwaps`, `uniquePairs`, `tokenCount`, `period` and `updatedAt` in `data` on success. The route gets volume, swaps and pairs from `/api/analytics/market/volume`. The route gets the token count from the token directory. The adapter maps `totalSwaps` to `swaps24h` and `uniquePairs` to `pairCount`.
3. Build `GET /api/tokens/sparklines?addresses=0x..,0x..&range=7d`. It returns one array of closes for each address. The "7d" column shows when the response has data. Add the key to `NEXT_PUBLIC_FUSION_DATA` when the endpoint is ready.
4. Define "Trending" and "New" with the owner. The adapter `src/fusion/data/live/market.logic.ts` holds a proposal: New is 7 days old or less. A "Trending" token has a volume that grows and at least $1,000 of volume. A stablecoin is never Trending. The `type` field of the backend has no such values.
5. Build an authenticated `/api/watchlist` that keys the list on the Main wallet address. Then the Watchlist syncs between devices. See `src/fusion/data/contracts/watchlist.ts`.
6. Return a real `priceImpactBPS` from `POST /api/swaps/quote`. The 5% quick buy limit stops a buy only on a measured impact (`priceImpactSource` is "quote"). The USD estimate of the adapter never stops a buy. Until the route measures the impact, the limit does not fire on live data.

## Rules

- One amber button in a view. Logged out, the top bar "Log in" is the one. Logged in with no data, "Try again" is the one. The "Deposit" button of the "Not enough MON" panel, the "Show N tokens" button and the "Done" button each own their dialog or sheet. `ErrorPanel` takes `primary` from `MarketsUi.tryAgainPrimary` in `src/fusion/sections/markets/index.tsx`.
- The bolt glyph of quick buy is amber.
- Quick buy has no confirm step. One select of "Buy" sends the buy. `useQuickBuyController` in `quick-buy.tsx` enforces it. Only one buy runs at a time.
- MON and WMON have no quick buy. `canQuickBuy` in `helpers.ts` enforces it.
- When logged out, "Buy" opens the login overlay with the reason `quickBuy`.
- "Low balance" shows when the amount is more than the MON balance. The button opens the "Not enough MON" popover or sheet. A scroll of the table closes the popover.
- Red and green show price direction only. A 24h change of `null` shows a grey dash. The live adapter sets absurd values to `null`.
- "Trending" and "New" in live mode use the proposal in `src/fusion/data/live/market.logic.ts`: New is 7 days old or less. A token is in the Trending group when its volume rises, is at least $1,000 and is not a stablecoin. The check covers type `stablecoin`, the USD symbols and the symbols EURM, GBPM and EURW. The rows are real, but the definition has no owner sign-off yet. A group with no row shows its empty state. The code never shows invented rows.
- The 7d column shows unless a finished read returned no series. It also hides below 1152px of width to keep the sideways scroll short. The Token cell and the "Buy" cell are sticky (`STICKY_LEFT` and `STICKY_RIGHT` in `desktop.tsx`). Extra columns ("Swaps", "Makers", "Age") can make the table wider than its scroll area. Then the table scrolls sideways. These two cells stay in view, so the token name and the "Buy" button never leave the screen. The column and its skeleton bar stay while the list loads. A row with no series leaves the 7d cell blank. The code never draws a random line.
- On desktop, the 40 px refresh control and the update time sit before the quick buy control in the toolbar.
- The desktop table header uses one 36 px bar with a 10 px radius and a `--panel` fill. Its sticky Token cell and right edge use the same fill. The sticky body cells use `--ground` and change to `--panel` on row hover. The table uses `overscroll-behavior: none`.
- On desktop the status line of the list is the last item in the table scroll area. It shows "Showing 26 of 52 tokens" with "Load more", or a filter count with "Clear filter" or "Clear all". Thus the rows use the full height of the panel. When you load every token with no filter, desktop shows no line. The "All" tab shows the count.
- The footer ticker is one row that scrolls to the left in a loop. It moves at 3.5 s for each token. The ticker requires a logo and a price. It excludes names and symbols that contain "test" and symbols in `TICKER_DENYLIST`. Both checks ignore letter case. Each token shows its 16 px logo before the symbol. One copy of the row repeats the token list until the copy is as wide as the bar. Thus a short list also fills the bar. The loop time grows with each repeat, so the speed stays the same. Only the first list is in the tab order. The row stops under the pointer or the keyboard focus. It also stops while a token card is open and while the connection is not live. When the system asks for reduced motion, the row does not move. While the first attempt runs, it shows skeleton pills. After the first attempt fails, the ticker shows nothing, so it does not pulse next to a finished error panel.
- A swap count at the backend cap of 1,000 reads "1,000+" (`swapsText` in `helpers.ts`). The cap is a lower bound, not a count. The backend must confirm what it means.
- The amount field of quick buy takes 9 integer digits and 6 decimals at most (`cleanAmountText` in `helpers.ts`).
- A cancelled passkey prompt shows the toast "Quick buy cancelled" with "Retry". Other failures show "Quick buy failed".
- "Try again" shows "Trying again" with a spinner for at least 600 ms. A retry after a failure keeps the error panel on screen, so the skeleton rows do not replace it.
- The "Sort and filter" dialog and sheet return the focus to the button that opened them.
- The search dialog and sheet use one `--panel` surface with a `--chip` search field. Search results use `--chip` on hover. The quick buy amount field uses `--chip`, and its MON pill uses `--hover`.
- The mobile rows use the same number formats as the desktop table (`src/fusion/lib/format.ts`). The mobile boards show shorter numbers, for example "$1.00", "$0.002498" and "Vol $747", and the desktop boards show "$0.9999", "$0.0025" and "$746.85". The boards disagree, and the code keeps one formatter. The owner must decide.
- The market cap filter uses the owner ranges. A token with no market cap shows only under "All".
- The Security filter has no data. Its chips are off and the note says "No security scores yet". The Security column is off by default.
- One character in "Filter tokens" filters the loaded rows. Two or more characters search the server.
- A row opens Trade with `/trade/<address>`. A token that is the quote side of its main pair (USDC) opens with that partner as the `quote`. Trade then does not show WMON data under a USDC title. `tradeHref` in `helpers.ts` does it.
- The name is "Watchlist" everywhere. Stars on search rows, on desktop Markets rows and on Trade add and remove items. Starred items go first in search.
- The star leads the sticky Token cell on desktop. It stays away from the quick buy bolt, because the bolt buys with one select.
- The page does not scroll. The table and the list have their own scroll areas. Mobile uses 8 px of side padding and negative 8 px side margins so row hover fills stay in view. The mobile list reserves 72 px at the bottom (`TABBAR_SPACE`).

### Mobile row actions

Each mobile token row is 64 px high and sits on the page surface. A watched token has a filled 12 px amber star after its symbol. The star marks Watchlist status. The row actions sheet changes that status.

Hold a row for 450 ms with a finger or the primary mouse button. Movement of more than 8 px cancels the hold. The sheet title shows the token symbol. The sheet offers "Add \<SYMBOL> to Watchlist" or "Remove \<SYMBOL> from Watchlist", plus "Open \<SYMBOL>". If the token supports quick buy, it also offers "Quick buy \<amount> MON". The sheet uses `--panel`, and its action rows use `--chip` on hover.

## Open items

- "Trending" and "New" use the adapter proposal in live mode (volume growth and 7 days of age). It awaits the owner definition. The empty states "Nothing is trending now" and "No new tokens now" show only when no token passes. These two texts are not on a board.
- The live list sends a 24h change of about -97.4 to -97.9 for almost every token. This looks like a baseline defect of `GET /api/tokens/market`. The adapter sets every change at or below -90 to `null`, so the column shows a dash. Backend ticket: return a correct `priceChange`, then remove the limit in `repairChange` in `src/fusion/data/live/market.dir.ts`.
- The desktop toast of a failed quick buy shows up to 3 lines of the reason (`lines: 3`). The sentence about the network fee is readable.
- The desktop success toast follows T-QuickBuy: `layout: "stacked"`, `placement: "top-centre"`, `dismissible` and a mono `detail` with the short hash ("0x7c1e…a94b") beside "View on explorer". The hash shows on desktop only. Mobile keeps the card without it. This differs from the Swap rule that keeps the hash behind the link, so the lead must confirm it.
- On mobile the amount field takes the focus when the sheet opens. Check the system keyboard on a device: "Done" must stay in view.
- The empty state of the "All" tab with no rows shows "No tokens to show". This text is not on a board.
- The "Updated 4s ago" text and the "Prices from 2m ago" text are real values. They count from the last good read.
- The liquidity ranges follow the old store: High above $1M, Medium above $500K, Low above $100K. Most live tokens fall into "Very low". The owner must confirm the values.
- The "Slippage 1%" and "Max price impact 5%" rows are read-only. The owner must say if they link to the slippage settings.
- The desktop quick buy error toast has no board. The code uses the mobile text and "Retry".
- The mobile row shows the grey line "Vol", "Liq", "MC" or "Swaps" only. FEATURES.md lists a security chip. The owner must confirm.
- The toast of a quick buy has two layouts: one line on desktop and "Paid ... MON" on a second line on mobile. The owner must confirm.
- The search overlay on the Lend tab opens `/lend/<symbol>`. The Lend unit owns the path.
- The "Updated" text hides while the list shows old prices. The banner shows the age instead.

## New terms

- **stale banner**: the bar over the table that shows the refresh error, the age of the prices and "Retry".
