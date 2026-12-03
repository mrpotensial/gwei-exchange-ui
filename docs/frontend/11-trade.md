# 11. Trade

The Trade section is the page where the user buys and sells tokens. It owns the route `/trade/[base]` in two views. Pro has the chart, the order book, the account tables, the token info and the order ticket. Lite has the swap card only. The ticket unit builds the order ticket and the swap card. The Trade section mounts them.
Linear ticket: STE-80. The board specs are in `design-v2/docs/02-trade.md`. N-Lend-Positions is in `design-v2/docs/07-lend.md`.

## Routes

| Route | File | Desktop board | Mobile board |
|---|---|---|---|
| `/trade` | `src/app/(fusion)/trade/page.tsx` | F-Trade | F-Trade-Mobile |
| `/trade/[base]` | `src/app/(fusion)/trade/[base]/page.tsx` | F-Trade, F-Trade-BookHidden, N-Trade-Depth | F-Trade-Mobile, N-Trade-Depth-Mobile |
| `/trade/[base]` with a bad address | `src/app/(fusion)/trade/[base]/page.tsx` | N-Trade-NotFound | N-Trade-NotFound-Mobile |

The route file reads `[base]`. A registry symbol redirects to its address. A text that is not an address shows `TradeInvalid`. The section reads the query with `useSearchParams()`. The legacy `/v1` layout returns Not Found in production.

| Query | Values | What it does |
|---|---|---|
| `quote` | address or symbol | Sets the quote token of the pair. The default is USDC, or WMON when the base is USDC. |
| `view` | `lite` or `pro` | Entry hint. The code writes it to the device store and removes it from the URL. |
| `from` | address | Sets the pay token of the Lite card. The receive token is the base token of the page. If both addresses match, the pay token is MON. |
| `tab` | `balances`, `lending`, `open`, `history` | Selects the account table. A hidden tab falls back to Balances. On mobile it opens the Tables section. |
| `hsub` | `orders` or `fills` | Selects the History list when the portfolio service uses mock mode. |

## Components

| Component | File | What it does |
|---|---|---|
| `TradePage` | `src/fusion/sections/trade/index.tsx` | Resolves the pair and picks the layout. Picks the Loading, pair not found or unknown token state. |
| `TradeDesktop` | `src/fusion/sections/trade/TradeDesktop.tsx` | Builds the desktop Pro layout and the Lite layout. |
| `TradeMobile` | `src/fusion/sections/trade/TradeMobile.tsx` | Builds the mobile header, the three sections and the Lite layout. |
| `TradeRedirect` | `src/app/(fusion)/trade/TradeRedirect.tsx` | Sends `/trade` to the last pair of the device, or to WMON / USDC. |
| `lib.ts` | `src/fusion/sections/trade/lib.ts` | Pure helpers: pair identity, header number formats, book formats, tick ladder and `spreadText()`. |
| `hooks.ts` | `src/fusion/sections/trade/hooks.ts` | `useMediaQuery` and `useMounted`. |
| `PairHeader.tsx` | `src/fusion/sections/trade/PairHeader.tsx` | Also holds `usePairSwitcher`, the hook that opens the pair select and moves to the chosen pair. |
| `chart/settings.ts` | `src/fusion/sections/trade/chart/settings.ts` | Chart settings store and the TradingView overrides for it. |
| `LiteEmptyWallet`, `EmptyWalletNote` | `src/fusion/sections/trade/AccountTables.tsx` | The "No balances yet" note. It shows in the Balances table and under the Lite swap card. |
| `LoggedOutPanel` | `src/fusion/sections/trade/AccountTables.tsx` | The block that replaces the account tabs when there is no session. |
| `PairHeaderDesktop`, `PairHeaderMobile` | `src/fusion/sections/trade/PairHeader.tsx` | Show the pair, the price and the 24h values. Open the pair select. The mobile header has a star that adds or removes the base token from the Watchlist. |
| `ChartCardDesktop`, `ChartCardMobile` | `src/fusion/sections/trade/chart/ChartCard.tsx` | Draw the chart toolbar, the range bar and the Chart and Depth views. Depth shows only when the pair has an available order book. |
| `TradingChart` | `src/fusion/sections/trade/chart/TradingChart.tsx` | Loads the TradingView widget. Hides its own toolbars. Shows its legend on desktop only. Sets the theme. Formats the price labels. Fits the bars again after a resize. |
| `createFusionFeed` | `src/fusion/sections/trade/chart/datafeed.ts` | Gives candles to TradingView through the `market` service. |
| `IntervalMenu`, `ChartTypeMenu`, `IndicatorsDialog`, `SettingsDialog`, `GotoDialog` | `src/fusion/sections/trade/chart/menus.tsx` | The chart menus and dialogs of N-Trade-ChartMenus. |
| `DepthChart` | `src/fusion/sections/trade/DepthChart.tsx` | Draws bids and asks from the order book levels. It uses `spreadText()` from `lib.ts`, as the order book does. |
| `BookPanelDesktop`, `TransactionsMobile` | `src/fusion/sections/trade/OrderBook.tsx` | Show the order book when available and the Recent trades list. The mid price row has a second line "Spread" with the gap and its percent. The line shows a dash when a side is empty. A visible row at the price of an open limit order has a white dot. Desktop adds a chip fill. The code can add a level for the order within the visible range (T-Limit-4-Open). |
| `AccountPanelDesktop`, `TablesMobile` | `src/fusion/sections/trade/AccountTables.tsx` | Show Balances and Lending. Mount the limit tables. `defaultTab` sets the tab without `?tab=`: Balances on Trade, Lending on the Lend market page (17-lend-detail.md). |
| `TokenInfo` | `src/fusion/sections/trade/TokenInfo.tsx` | Shows the token about, links and "Token safety". A safety row, the "Token safety" heading and the description show only when they have a value. |
| `PairNotFound` | `src/fusion/sections/trade/NotFound.tsx` | Shows the "Pair not found" panel. |
| `PairSelectOverlay`, `TokenSelectOverlay` | `src/fusion/sections/trade/overlays.tsx` | Re-export the pair select and the token select. The shell mounts them. |
| `PairSelectOverlay` | `src/fusion/sections/trade/pairSelect.tsx` | The pair select: search, the Watchlist chip, the star and the list. |
| `TokenSelectOverlay` | `src/fusion/sections/trade/TokenSelect.tsx` | The token select: recent token chips, search and the token list. An unmatched address search shows "No listed token has this address." |
| `SelectSearch`, `TokenBadge`, `StarButton`, `ListStatus`, `KeyHints`, `SheetHeader`, `useListKeys` | `src/fusion/sections/trade/select-parts.tsx` | The parts that both selects share. |
| `useTradeUi` | `src/fusion/sections/trade/state.ts` | Holds the chart view, the panel tab, the book filter, the tick, the interval and the chart type. |

The ticket unit owns `OrderTicket` and `SwapCard`. The limit unit owns `OpenOrdersTable` and `OrderHistoryTable`. The alerts unit owns `AlertBell`.

### Surfaces

Trade uses the page colour `--ground` (#07070C). The desktop chart, account tables, market activity and token info each use `--panel` (#101117).
The desktop pair header gives each stat its own 56 px card. The strip behind them has no fill. Mobile keeps the stats in a compact block on the page.
The desktop cards show "Price", "24h change", "24h low", "24h high" and "24h volume". Narrow desktop layouts hide the low and high cards.

The mobile header shows the 24px price and the change badge on one 32px line. The next line shows "High", "Low" and "24h vol". The labels use grey 12px text. The values use bold 13px text. The header has 8px of space under the top buttons and 6px above the section tabs.

The mobile chart has no card. It fills the full screen width on the page colour and is 222px high, with no bottom padding. The chart controls are one 32px row of text, the same as Jupiter. "Chart" and "Depth" are on the left. The alert bell, the interval and "MON / USD" are on the right. The selected item uses bold white text. The other items use grey text. The row keeps the 16px page inset. The plot is 180px high. The Buy / Sell and Market / Limit toggles under the chart use the 40px `mobile-sm` toggle. The plot starts 9px from the left screen edge, the same as Jupiter. The chart runs 3px past the right screen edge, and the page clips it. The price labels then end 8px from the edge and the price tag 9px from the edge. The mobile chart hides the default grid lines and draws no line between the plot and the price column. Its price line and price tag use the colour of the last candle, green or red. Every price on the chart gets one more decimal, for example "0.0400000" on the scale and "0.0343360" on the price tag. The labels and the price tag then have the same length, so their text ends at the same point. The chart keeps 1 empty bar after the last candle. The price scale collapses 3 or more zeros after the point into a subscript count. For example, 0.000066 shows as "0.0₄66", the same rule as the rest of the app.
The Trade route has a screen reader heading on the main page and in the load and error states. Mobile Lite shows the Gwei mark in place of a visible title.

The desktop account card is 180 px high and has room for 2 rows of 40 px. The column names sit in a 36 px bar with a 10 px radius.
The bar inside the card uses `--chip-faint` (#17171E). The order book keeps plain column labels and an unfilled midpoint row.
The chart uses #101117 for its default canvas and #9B9DA9 for secondary text. The depth chart tooltip uses `--chip` (#1E1E26).

The desktop pair select popover and token select dialog use `--panel`. The clear search button inside the field uses `--hover` and changes to `--press` on hover.

The mobile tab bar floats above the page. The pill uses a translucent dark fill, 24 px blur, a 1 px white border at 10% opacity and a shadow.
The solid fallback uses #15151f when blur support is absent or the user opts for less transparency.
Each item is 36 px high and at least 44 px wide. The active item uses an amber pill with a dark icon and label. The other items show only icons.
The Lite view and the Trade, Transactions and Tables sections reserve 72 px below their content. In Pro, select the active Trade item to cycle through its sections.

The desktop footer ticker shows up to 15 eligible tokens by 24h volume. A token needs a logo and price to qualify.
The ticker excludes tokens with "test" in the name or symbol, regardless of case. It skips the symbols in `TICKER_DENYLIST`.

## Data

| Value or action | Service method | Mode today | Source |
|---|---|---|---|
| Pair header values | `market.getPair()` through `usePairStats()` | live | `GET /api/pairs/{pairAddress}/stats` (same-origin proxy, new in this build) |
| Candles | `market.getCandles()` | live | `GET /api/datafeed/history` |
| MON price | `market.getMonUsd()` through `useMonUsd()` | live | WMON price from the token list |
| Order book and depth | `book.getOrderBook()`, `book.getDepth()` | live | The live adapter reports an unavailable book with empty levels and depth. Mock mode supplies levels for MON and WMON pairs. |
| Recent trades | `book.getTrades()` | live, no side | `GET /api/pairs/{pairAddress}/trades` (same-origin proxy). The backend gives no side, so the pressure bars stay hidden. |
| Balances | `portfolio.getBalances()` through `usePortfolioBalances()` | live | `GET /api/balances` |
| Lend positions and health factor | `lend.getPosition()` through `useLendPosition()` | live | `Pool.getUserAccountData` |
| Open orders, History | `limit.*` through the limit tables. History also reads `portfolio.listOrderHistory()` and `portfolio.listFills()`. | Limit orders use mock in development and off in production. The History tab needs portfolio mock mode. | See 13-limit.md for the limit service endpoints. |
| Token info | `market.getTokenMetadata()` | live | `GET /api/tokens/[address]/metadata` |
| Token safety | `market.getTokenSafety()` | live, not called | Endpoint needed: `GET /api/tokens/{address}/safety`. `TokenInfo.tsx` skips the call in live mode until `SAFETY_ENDPOINT_READY` is `true`. The Token safety block stays hidden until then. |
| Token lookup | `market.getToken()` through `useToken()` | live | `GET /api/tokens/search?q=<address>` |
| Pair list and search | `market.listTokens()`, `market.searchTokens()` | live | `GET /api/tokens/market`, `GET /api/tokens/search` |
| Watchlist star | `watchlist.toggle()` | live (device copy) | Logged out: the device list. Logged in: the account list on this device, under the Main wallet address. No call to `/api/favorites`. |
| Panel open flag, recent tokens, Lite or Pro | `settings.getPrefs()` | live | Device store |
| Lite pay and receive tokens | `useTicket` in the ticket unit | live | Without `from` the Lite card pays the quote token and receives the base token. With `from` it pays that token, or MON if `from` equals the base. |

## States

Use `localStorage["fusion:data"]` = `{"*":"mock"}` and `localStorage["fusion:scenario"]` = `{"auth":"loggedIn", ...}` for every row.

| State | How to see it | Board |
|---|---|---|
| Pro, order book open | Open `/trade/0x3bd359C1119dA7Da1D913D1C4D2B7c461115433A` at 1440 px | F-Trade |
| Book hidden | Select "Hide market activity". Below 1280 px the panel starts hidden. | F-Trade-BookHidden |
| Pair select | Select the pair name | T-PairSelect |
| Depth | Select "Depth" | N-Trade-Depth, N-Trade-Depth-Mobile |
| Chart menus | Select the interval, "Chart type", "Indicators", "Chart settings" or "Go to date" | N-Trade-ChartMenus |
| Lending tab | Select "Lending" with scenario `{"lend":"debt"}` | N-Lend-Positions, N-Trade-Lending-Mobile |
| Empty wallet | Scenario `{"portfolio":"empty","limit":"empty"}`. In Lite the note shows under the token cards of the swap card. | N-Trade-EmptyWallet, N-Trade-EmptyWallet-Mobile |
| Logged out (live) | Open the page with no session in the default dev mode. The ticket button reads "Log in to trade". | None (see rule 16) |
| Loading | Scenario `{"market":"loading","book":"loading","portfolio":"loading"}` | N-Trade-Loading, N-Trade-Loading-Mobile |
| No order book | Open the mock APR address `0x1ca7cabc7098074784a2bbb3f51be5386d95a6d6` or use scenario `{"book":"nobook"}`. Trade shows Chart and Trades. | N-Trade-NoBook, N-Trade-NoBook-Mobile |
| Pair not found | Scenario `{"market":"invalid"}` or a bad address in the URL | N-Trade-NotFound, N-Trade-NotFound-Mobile |
| Unknown token | Scenario `{"market":"unknown"}` with a token address that is not WMON, for example `0x9a3e000000000000000000000000000000007b21` | N-Trade-NotFound `kind: unknown` |
| Token select | Select the pay token chip | N-Trade-TokenSelect, G-TokenSelect-Mobile |
| Trades without a side | Scenario `{"book":"nosides"}` | F-Trade `tab: trades` |
| Lite | Select "Lite" in the Pro ticket header (desktop) or in the Lite and Pro switch (mobile). Select "Pro" in the Lite card to go back on desktop. | Lite Swap v2 (`Main.dc.html`, `Mobile.dc.html`) |

## Backend integration

1. The proxy `GET /api/pairs/{pairAddress}/stats` exists. Check that the backend realtime route returns a correct `low24h`.
2. Ask the backend to add `side` and `trader` to the trades of a pair. Update `GET /api/pairs/{pairAddress}/trades` to forward them. The Recent trades pressure bars show when the rows have a side.
3. Build `GET /api/tokens/{address}/safety`. Set `SAFETY_ENDPOINT_READY` to `true` in `TokenInfo.tsx`. The Token safety block then shows the rows that have values.
4. The proxy of `GET /api/tokens/market` forwards `sortBy` and `order`. The pair select still sorts the loaded rows on the client.
5. Connect `src/fusion/data/live/book.ts` to the Gwei order book when the service exists. The legacy Kuru proxy remains at `/api/orderbook`.
6. Set `limit` to `live` when the Gwei limit order service exists. The Open orders tab shows again in a production build.
7. Set `NEXT_PUBLIC_FUSION_DATA` only for a build that needs another mode.

## Rules

1. The page has one amber button. In Pro it is the order button. In the empty wallet state it is "Deposit". In the not found panel it is "Go to Markets".
2. Red and green show price direction. The Buy and Sell side tabs and the bids and asks of the depth chart are the two exceptions.
3. The health factor in the Lending tab uses `hfTier()` from `src/fusion/lib/hf.ts`.
4. The Recent trades pressure bars show only when the source knows the side of the trades.
5. A value with no data is the dash. An unknown token shows its short address in the pair label. A Token safety row with no value hides, and the "Token safety" heading hides when no row has a value. A token with no description shows no description line.
6. The MON and USD toggle is on the chart only. The order book price header follows it.
7. The Lite view switch locks while an order submits. `PairHeader.tsx` reads `useTicketLocked()`.
8. Select a book row. The code calls `useBookTap.getState().tap(price, side)`. The ticket opens in Limit with that rate. On mobile the Trade section opens after 0.3 s. This holds only while the `limit` service is on. When `limit` is `off`, a book row is a plain row with no button and no name. The ticket has no Limit tab to open.
9. Below 1280 px the order book panel starts hidden (from 1280 px it starts open). The toggle sets the choice for that visit. The device store keeps it.
10. When the limit service is `off`, the Open orders tab hides and `?tab=open` shows Balances. History shows only in portfolio mock mode. In other modes `?tab=history` shows Balances. The mobile Tables section follows the same rules.
11. The code never draws the "Chart theme tokens" panel. The values are in `THEME_TOKENS` in `TradingChart.tsx`.
12. The price in the header shows the digits the source gives, up to 6 decimals. The code cuts the zeros at the end down to 4 decimals, so 0.13691 stays 0.13691. The last 2 characters are grey. The `$` shows only when the quote token is a dollar stablecoin. A WMON quote uses the bare number. The desktop "24h low" and "24h high" and mobile "High" and "Low" use the same currency rule.
13. The unknown token shows `?` in the pair icon. In Pro, the chart card holds the empty state. The market activity panel or Transactions section offers Trades.
14. While the book loads, the filter chips and the tick stepper are not drawn. Desktop keeps the column headers. The mobile Transactions section shows one card of skeleton rows, with no chips, no stepper, no column header and no Live pill. With the book unavailable, the Trades view can still show the Live pill when the connection is live.
15. The mobile chart card is 222 px high and shrinks to 160 px when the form below needs the room. The Trade section then scrolls. The form starts 8 px under the chart card, because the mobile ticket has its own 8 px top padding.
16. A visitor with no session sees no amber button other than the ticket's "Log in to trade" on desktop. `LoggedOutPanel` replaces the account tabs with "Log in to see balances and orders". Desktop has no button there. The mobile Tables section carries one amber "Log in or sign up", because it has no other. The amber "Deposit" shows only for a session with an empty wallet. The "Get test tokens" button hides when the faucet is off.
17. The tick stepper goes finer with minus ("Decrease tick size", "Smaller tick size") and coarser with plus. The tick ladder starts at the finest tick of the source. The default is that finest tick. When the source tick is unknown, the ladder starts at 0.0001. The mock adapter uses a tick of 0.000001.
18. A pair without an available book shows Trades and Chart. The Orderbook and Depth controls hide. Mock pairs with a book keep both controls.
19. The chart price labels keep all their decimals and one more, so 0.045000 reads 0.0450000 and 0.034336 reads 0.0343360. The chart fits its bars again after the plot changes size (order book hidden, fullscreen, window resize). The volume label of the price axis is off. The TradingView option `paneProperties.topMargin` is 16.
20. The Lite token select lists both tokens of the swap card, with the current one selected. When the user picks the token of the other side, the ticket flips the two sides. In Pro, see rule 32.
21. The token info shows the Website, X, Telegram and Discord chips only for links in the token metadata. The X chip shows an icon with the accessible name "X". The N-Trade-NoBook board draws all of them. The code never invents a link, so the chips stay hidden when there is no link.
22. The Recent trades Size column grows to fit the value ("93,787.13") and the Price column gives way.
23. The chart is a keyboard stop only through its toolbar. The TradingView iframe leaves the Tab order (`tabindex="-1"`, set again when the widget redraws), because its hidden items trap Tab. The chart container is a group named "Price chart".
24. When the chart card is narrower than 640 px, the toolbar drops the word "Indicators". The icon button keeps its name. This lets the camera button fit at 1280 px. An unknown token has no range bar.
25. The three mobile sections (Trade, Transactions, Tables) are tabs in the ARIA tab pattern. The selected tab has `aria-controls` and the only tab stop. The arrow keys, Home and End move the focus and select the section. The section is a `tabpanel` named by its tab. The Orderbook and Trades switch uses the kit `Tabs` with the same panel.
25. The token select sheet starts 56 px under the top edge on mobile.
26. The book is late when its poll fails or its data is older than 6 s. Then the Orderbook tab dot turns grey, the panel header shows "Delayed" and the mid price turns grey. On mobile the Live pill reads "Delayed" with a grey dot. The red and green rows keep their colour. The error state does not show a green dot.
27. Desktop changes the view with one button. The Lite card has "Pro" and the Pro ticket header has "Lite". Mobile keeps the Lite and Pro switch in the screen header.
28. The Lite desktop view centres the swap card and its token cards in the free height (`my-auto` in `TradeDesktop.tsx`). A short window scrolls from the top.
29. The empty wallet note reads "No balances yet" with the buttons and no second line (owner rule: no helper sentences). The Balances table and the Lite view use the same note.
30. Deprecated with the pair select (rule 33). The mobile pair select (Spot) shows a "Recent" row between the search and the sort buttons, the same as the token select. Each chip shows the base token: every pair here is against USDC. The row lists the last 6 pairs you opened, newest first. A pick from the list or from a chip moves that pair to the front. The setting is `recentPairs` in the device prefs (key `gwei-recent-pairs`). The row hides on Lend, in the Watchlist and while the search has text.
31. The token select sheet has no "What do the badges mean?" row on mobile. Its list runs to the bottom edge of the sheet and scrolls its last row above the home indicator. Deprecated with the pair select (rule 33): the mobile pair select (Spot) has a "Paste" button in the search, the same as the token select. The sort row has no "Sort" label.
32. In Pro, the two token chips of the ticket open the full token select, the same as Raydium and Jupiter. "You pay" and "You receive" can be any token:
    - Buy receives the base token and Sell pays it. When you pick the token of the base box, Trade opens that token's pair with the same quote token.
    - In Limit, a pick in the other box opens the base token's pair with that quote token. A limit order belongs to a pair. In Market, that box keeps any token, because the swap routes any pair.
    - When you pick the token that the other box shows, the pair turns round.
    - The ticket keeps Buy or Sell when it opens the next pair.
    - A USDC quote leaves `quote` out of the link.
33. The pair title in the Trade header is a label and opens nothing. We keep the pair select (`pairSelect.tsx`, the `pairSelect` overlay and `usePairSwitcher`) as deprecated code with no callers.
34. Limit has no Buy and Sell tabs: "You pay" and "You receive" show which way you trade. The arrow between the two boxes changes Buy to Sell on the same pair. Market keeps the Buy and Sell tabs.
35. In Limit, the price box comes after the two token boxes:
    - It shows "Buy WMON at" (or "Sell"), the rate in "USDC per WMON", the market rate and four quick prices.
    - The quick prices are Market, −1%, −5% and −10% for Buy and Market, +1%, +5% and +10% for Sell.
    - A rate that fills now shows its warning in place of the market rate.
    - On desktop, the market rate is beside "Buy WMON at" and the quick prices have their own row.
36. When the two tokens have no limit market, the price box shows the dash and "No pool for CHOG / USDC". The main button reads "Use Market" and opens Market with the same tokens. It has no other note.
37. The desktop chart takes the look of the mobile chart and of Jupiter, but keeps its card and its grid lines. The controls are text with no fill. The selected item ("Chart", "USD", "auto") uses bold white text, and the other items use grey text. TradingView's legend shows in the plot: the pair, the open, high, low and close values, the change, and a "Volume" line. The chart settings "Title", "OHLC values", "Bar change values" and "Volume" control the legend. "Bar change values" is on by default. The price line and the price tag use the colour of the last candle, unless the user sets a line colour. The mobile chart has no legend.

## Open items

1. The ticket reads `useBookTap` in `src/fusion/state/bookTap.ts` and moves to Limit. The Trade section only writes to it.
2. The live token list has no badge. Only mock mode shows "Verified", "Known" and "Unknown" on a token select row (see 04-endpoints.md, "Verified badges").
3. The Token safety block stays hidden until the endpoint returns values.
4. The chart dialog no longer has the "Placement" row and the "Titles" and "Values" rows of the indicators, because they had no effect. "Countdown to bar close" works through `mainSeriesProperties.showCountdown`.
5. The chart in MON divides each bar by the WMON bar of the same time. Bars with no WMON bar use the nearest earlier one.
6. The mobile interval chip opens a sheet. The board shows no menu. The owner must confirm.
7. The desktop order book shows prices at the selected tick. The mock source starts at 0.000001 and shows 6 decimal places at that tick in USD mode.
8. The TradingView widget loads a blob stylesheet that the page CSP (`style-src` in `next.config.js`) blocks. The chart still works. Add `blob:` to `style-src` to clear the console error.
9. The recent token chips of the token select come from the device. In mock mode the default settings hold five recent tokens (USDC, MON, USDT0, CHOG, EURW). In live mode the chips show after the user has picked a token.
10. The TradingView widget draws its own "TV" mark at the bottom left of the plot. The library licence asks for it, so the code keeps it.
11. The order ticket reads `registrySymbol()` from `lib.ts` while the pair loads (N-Trade-Loading). The ticket shows the label "Loading". The pay input shows "0" and the receive estimate shows "0.00" when empty.
12. The token select ignores `exclude` in Lite. In Pro the ticket sends `exclude` only for the Market quote box (the base token).
13. `GET /api/tokens/{address}/safety` does not exist. `TokenInfo.tsx` does not call it in live mode, so the console stays clean and the block stays hidden. Remove the flag when the route ships.
14. The Lite card with `?from=X` pays X and receives the base token of the page. The Trade section passes the `from` token as the quote. `useTicket` pays MON when `from` equals the base token.
15. The F-Trade `view: lite` board shows USDC to WMON, the default for a WMON page without a `quote` or `from` override. F-Swap-Mobile shows MON to USDC. The owner decides.
16. In portfolio mock mode the mobile History rows show "View on explorer" white and underlined on the date row. A row with no hash links to the wallet page on the explorer.
17. The Lite screen draws its own 16 px side and 8 px top padding, so `TradeMobile.tsx` cancels the shell padding around it with `-mx-4 -mt-2`. Remove that when the ticket unit drops its padding.
18. The chart and the header price show the base token in USD. A chart of the base token in the quote token (for example CHOG in WMON) does not exist yet.

## New terms

- **unknown token**: a token that no source knows. The Pro view shows the short address in the pair label and a question mark in the pair icon.
