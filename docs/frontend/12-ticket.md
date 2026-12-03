# 12. Ticket

The ticket unit builds the order ticket (Pro) and the swap card (Lite) for desktop and mobile. One pure function, `deriveTicketState()`, decides the button, the hint and the details of every state. The Trade section mounts both components. The unit owns no page route.
Linear ticket: STE-80. The board specs are in `design-v2/docs/03-market-order.md`, `05-order-states.md` and the form boards of `04-limit-order.md`.
The Lite card uses the layout of "GWEI Lite Swap v2" (`SwapCard.dc.html`, `Main.dc.html` and `Mobile.dc.html`).

## Routes

The unit has one development page. The Trade page mounts the components.

| Route | File | Desktop board | Mobile board |
|---|---|---|---|
| `/trade/[base]` (order ticket, swap card) | `src/app/(fusion)/trade/[base]/page.tsx` | T-Buy-1-Ready, T-Sell-Ready, T-Limit-1-Form, Lite Swap v2 | TM-Limit, N-Order-Done-Mobile, Lite Swap v2 |
| `/dev/ticket` (development only) | `src/app/(fusion)/dev/ticket/page.tsx` | T-OrderStates, N-Order-States-More, G-Toasts | N-Order-States-Mobile |

## Components

| Component | File | What it does |
|---|---|---|
| `OrderTicket` | `src/fusion/sections/ticket/OrderTicket.tsx` | The Pro ticket. Market and Limit, Buy and Sell, desktop and mobile layouts. Props: `pair`, `layout`, `className?`. |
| `SwapCard` | `src/fusion/sections/ticket/SwapCard.tsx` | The Lite card and the two token cards under it. Desktop is a 440 px column with a "Pro" button in the card header. Mobile is the whole Lite screen. The Gwei mark is on the top row. The card and the token cards follow. On mobile the first row of the card shows the Lite and Pro switch in place of the "Swap" title. Props: `pair`, `layout`. |
| `useTicketLocked` | `src/fusion/sections/ticket/bridge.ts` | Returns true while an order submits. The Trade page locks the Lite view switch with it. |
| `openSlippagePopover` | `src/fusion/sections/ticket/bridge.ts` | Opens the slippage popover of the desktop ticket. |
| `deriveTicketState` | `src/fusion/sections/ticket/derive.ts` | Pure function. Returns the kind, the button label, the details mode, the hint and the impact mode (`none`, `warn`, `block` or `gap`). It also exports `impactOverMax(quote, maxBps)`. That function holds the one rule for an impact that blocks. |
| `derive.check.ts` | `src/fusion/sections/ticket/derive.check.ts` | Check script. 45 cases from the cards of T-OrderStates, N-Order-States-More and N-Order-States-Mobile, and the load state of N-Trade-Loading. It also checks `estimateImpactBps` and the cases "Estimate above the max warns, stays enabled", "Estimate at the max is a plain row" and "Route impact above the max blocks". |
| `useTicket` | `src/fusion/sections/ticket/useTicket.ts` | Holds the draft, reads the data hooks, runs the orders and raises the toasts. The components only draw. |
| `parts.tsx` | `src/fusion/sections/ticket/parts.tsx` | Holds the detail rows, the route bar, the skeleton and the progress block. Also the limit strip, the pay well (`PayAmountField`), the slippage gear, the Lite slippage button (`SlippagePill`) and the view button (`ViewSwitch`). |
| `copy.ts` | `src/fusion/sections/ticket/copy.ts` | Holds the toast copy and the swap step text for swap, wrap and unwrap. The words follow the view, the side and the layout. |
| `fmt.ts` | `src/fusion/sections/ticket/fmt.ts` | Holds the number formats of the ticket. The three label formats are in the Rules section. |
| `TicketDev` | `src/fusion/sections/ticket/dev.tsx` | Mounts the components alone on `/dev/ticket`. A production build returns 404. |

### Surfaces

The desktop order ticket and the Lite swap card use `--panel` (#101117). The 2 Lite token cards use the same fill.
The pay and receive wells and the Pro rate field use `--chip` (#1E1E26). The editable wells keep their focus outline.
The token chips and the "Paste" button of the token search use `--hover` (#272730). The enabled controls use `--press` (#30303A) on hover.
The balance and receive amount skeletons use the default kit fill. The progress block has no separate fill.

## Data

| Value or action | Service method | Mode today | Source |
|---|---|---|---|
| Quote, refreshed every 10 s | `swap.getQuote()` through `useSwapQuote()` | live | `POST /api/swaps/quote`. The route gives no measured impact yet. The adapter estimates the gap to the market price: 1 minus (out x USD out) / (in x USD in), in basis points, fees included. The value has a sign and no floor. It is negative when the trader receives more USD than the order costs. The estimate is `null` when a USD price is absent or has fewer than 3 significant digits. It uses the token directory prices and makes no request. `priceImpactSource` is "quote", "estimate" or `null`. Only "quote" can block an order. |
| Allowance | `swap.getAllowance()` through `useAllowance()` | live | ERC-20 `allowance` for the aggregator. Decides "Approve and buy". |
| Network fee | `swap.estimateFee()` through `useSwapFee()` | live | Gas price times the gas limit. The row shows a dash when the app cannot estimate it. |
| Run a swap, wrap or unwrap | `swap.plan()` through `useSwapRun()` | live | Plan steps `wrap`, `approve`, `swap`. `plan.meta.receives` names the token the wallet gets. |
| Fresh quote for Retry | `swap.getQuote()` through `useFetchSwapQuote()` | live | Same source as the quote. The unit added this hook to `hooks/swap.ts`. |
| Balances | `portfolio.getBalances()` through `usePortfolioBalances()` | live | `GET /api/balances`. The ticket reads `available`, not the total. |
| Pair and tokens | `market.getPair()` through `usePairStats()` | live | Pair header source. |
| Token price and 24h change (Lite) | `market.getToken()` through `useToken()` | live | The token directory of the live adapter. The USD lines under the amounts and the token cards read `price` and `change24h`. The mobile token cards also read `spark7d` for the mini chart. |
| Limit market, size limits | `limit.getMarket()` through `useLimitMarket()` | mock | Endpoint needed: `GET /api/limit/markets/{pairAddress}` |
| Place a limit order | `limit.planPlace()` through `usePlaceLimit()` | mock | Endpoint needed: `POST /api/limit/orders` |
| Limit rate reference, best bid and best ask | `book.getOrderBook()` through `useOrderBook()`, with `market.getPair()` through `usePairStats()` for the rate fallback | live | The live adapter returns no best bid, best ask or mid price. If the limit ticket is active, it uses the pair price when the book has no mid price. |
| Slippage seed | `settings.getTradeDefaults()` through `useTradeDefaults()` | live | Device store. The active preset gives the slippage. The max price impact is 5%. |
| Lite or Pro, order type | `settings.setPrefs()` through `useTradeView()` and `usePrefs()` | live | Device store. |

## States

Set the data scenarios in `localStorage["fusion:scenario"]` before you load the page. Join a data scenario and a transaction scenario with `+`. Example: `{"auth":"loggedIn","portfolio":"wmon","swap":"needsapproval+fail-at-swap"}`.

| State | How to see it | Board |
|---|---|---|
| Ready, approval needed | Scenario `{"swap":"needsapproval"}`. Type 100 in "You pay". | T-Buy-1-Ready |
| Ready, allowance enough | Default scenario. Type 100. The button reads "Buy 2,903.70 WMON". | T-OrderStates |
| Enter amount | Open the page with no amount. | T-Buy-4-Done |
| Getting quote | Scenario `{"swap":"loading"}`. Type 100. | T-OrderStates |
| Insufficient | Type 500 in "You pay". | T-OrderStates |
| No route found | Scenario `{"swap":"noroute"}`. | T-OrderStates |
| High price impact | Scenario `{"swap":"highimpact"}`. Type 140. | T-OrderStates |
| Above max price impact | Scenario `{"swap":"overmax"}`. Type 200. The mock wallet has 212.40 USDC available, so 300 gives "Insufficient USDC". | T-OrderStates |
| Submitting | Select the primary button. The progress block shows the steps. | T-Buy-3-Submitting |
| Failed, retry | Scenario `{"swap":"needsapproval+fail-at-swap"}`. Select the primary button. | N-Order-Failed |
| Signing cancelled | Scenario `{"swap":"rejected"}`. | N-Order-Toasts-Errors |
| Still confirming | Scenario `{"swap":"slow"}`. | N-Order-Toasts-Errors |
| Wrap, unwrap | Choose MON as the pay token on a WMON pair. On a sell, choose MON as the receive token. | N-Order-States-More |
| Not enough MON for fees | Scenario `{"portfolio":"lowgas"}`. It gives 0.00 MON. The scenario `lowmon` gives 0.10 MON, which still pays the fee. | N-Order-States-More |
| Order form crash | Open `/dev/ticket?crash=1`. A child throws inside `TicketBoundary`. "Try again" shows the card again. | N-Order-States-More, N-Order-States-Mobile |
| Lite, three steps | Open `/dev/ticket?mode=lite`. Scenario `{"swap":"needsapproval"}`. Pay MON, receive USDC. | N-Order-Lite-Submitting |
| Lite, partial | Scenario `{"swap":"needsapproval+fail-at-swap"}`. The wrap succeeds and the swap fails. | N-Order-Partial |
| Lite, details open | Type 100 in the Lite card. Select "Fee". | Lite Swap v2 |
| Lite, warning card | Scenario `{"swap":"overmax"}`. Type 200 in the Lite card. The card reads "Price impact 6.40%" with "Adjust". | Lite Swap v2 |
| Token search, paste | Copy a token address, for example the mock APR address `0x1ca7cabc7098074784a2bbb3f51be5386d95a6d6`. Open the token select and select "Paste". The search field takes the address and shows APR. | Lite Swap v2 |
| Lite, two steps | Scenario `{"swap":"needsapproval+slow"}`. Type 100. Select "Approve and swap 100 USDC". The steps show under the button. | Lite Swap v2 |
| Limit form | Select "Limit". The limit service is `mock` in development. | T-Limit-1-Form |
| Limit order sent, placed | Select "Place limit order". | T-Limit-2-Processing |
| Limit unavailable | Scenario `{"limit":"unavailable"}`. The price box shows the dash and "No pool for WMON / USDC". The main button reads "Use Market" and opens Market. | N-Order-States-More |
| Limit, pick a token | Select "Limit". Select the "You receive" chip and pick CHOG. Trade opens CHOG / USDC. In the mock, CHOG has no limit market, so the ticket shows the unavailable state. | Owner decision, 2026-11-28 |
| Limit, turn the order round | Select "Limit". Select the arrow between "You pay" and "You receive". The ticket changes to Sell and the price box reads "Sell WMON at". | Owner decision, 2026-11-28 |
| Limit, quick price | Select "Limit" and select "−5%". The rate is the market rate less 5%, and "−5%" shows as on. | Owner decision, 2026-11-28 |
| Book row fills the rate | Select a price in the order book. On mobile the ticket mounts after you select the row and still shows the selected rate. On `/dev/ticket` run `window.__ticketBookTap("0.033000", "bid")` in the console. The note "Rate set from order book" stays 2 s, then the hint reads "3.9% below market". | N-Limit-BookTap-Mobile |
| Toast catalogue | Open `/dev/ticket?toast=reverted`. Add `&layout=mobile` for the mobile copy. Keys: `pending`, `success`, `reverted`, `nogas`, `cancelled`, `slow`, `retrying`, `buying`, `selling`, `litemobile`, `buyfailed`, `sellfailed`, `buycancelled`, `wrap`, `wrapdone`, `unwrap`, `unwrapdone`, `placing`, `placed`, `placefailed`, `stack`. The generic keys use the Lite text of G-Toasts. | G-Toasts, N-Order-Toasts-Errors |

### Check script

Run the check from the repository root. It prints one line for each case and ends with the count of passed cases.

```
pnpm exec tsc src/fusion/sections/ticket/derive.check.ts --outDir /tmp/ticket-check --module commonjs --target es2020 --moduleResolution node --skipLibCheck --strict --types node
node /tmp/ticket-check/sections/ticket/derive.check.js
```

## Backend integration

1. Build the limit order service endpoints in 04-endpoints.md. Set `limit=live` in `NEXT_PUBLIC_FUSION_DATA`. The ticket needs no code change.
2. Make `POST /api/swaps/quote` return a real `priceImpactBPS` with `priceImpactSource: "quote"`. Until it does, the ticket never blocks an order for impact, and the row shows the gap to the market price.
3. Make the backend quote return `route.splits`. The route bar stays hidden until it does. The quote route already answers 422 `NO_LIQUIDITY` in about 1 s, and the ticket shows "No route found".
4. Change `APPROVAL_MODE` and `NATIVE_OUT` in `src/fusion/lib/constants.ts` if the owner decides on another value. They are "exact" and "wmon" today. The ticket reads `plan.meta.receives` and the allowance, so it follows the constants.
5. Add `/dev/ticket` to the check list of the release. A production build returns 404 for the route.

## Rules

1. The ticket has one amber button. Logged out, the button reads "Log in to trade" or "Log in to swap" and opens the login overlay. `PrimaryAction` in `parts.tsx` draws it.
2. There is no confirm step. The primary button starts the order. `useTicket.submit()` runs it.
3. Details show only when a quote exists. An empty amount shows no rows. `deriveTicketState()` returns `details: "none"` for it.
4. A swap quote always shows the price impact row. A measured impact (`priceImpactSource` is "quote") reads "Price impact" with the percent. Above 1% the Pro detail row shows a warning. Desktop Pro adds "Above 1%" until the impact exceeds the max. Above the max the button reads "Price impact above 5% max" and "Adjust" opens the slippage settings. Only a measured impact blocks the order. An estimate (`priceImpactSource` is "estimate") reads "Vs market price" with a signed percent: "−12.04%" when the trader gets less, "+0.07%" when the trader gets more. Up to the max it is a plain row. Above the max it shows the warning "You get about 12.0% less than the market price". The Pro warning has no separate card fill. The button stays enabled. When neither source can say, the row reads "Price impact" with "Unknown", and no warning and no block show. `useTicket` sets all this copy.
5. Minimum received comes from the slippage of this order. The adapter computes it. Output amounts round down, so the text never shows more than the quote guarantees (a minimum of 1.235 reads "1.23"). `fmtOut()` in `fmt.ts` does it for the minimum, the receive well, the Buy label and the toast lines.
6. The slippage set in the popover or the sheet applies to this order only. The active preset seeds it. `useTicket` resets it when the preset changes.
7. The quote line reads "Quote updated Ns ago" and "Quote locked" while an order submits. Mobile Pro and the Lite card read "Updated Ns ago".
8. The Network fee shows a dash when the app cannot estimate it.
9. While an order submits, the wells, the side tabs, the Market and Limit tabs and the gear ignore input. The Lite and Pro switch, the "Lite" and "Pro" buttons and the Lite slippage button also ignore input. `useTicketLocked()` gives the same lock to the Trade page.
10. A retry gets a new quote first. `useTicket.retry()` calls the new plan, so a finished approve step drops out. The Retry button of a toast calls the latest `retry()` through a ref, because the toast stays after the code that built it has run. In the mock, an approve step that confirmed keeps the allowance, so the retry button reads "Buy 2,903.70 WMON".
11. `APPROVAL_MODE` is "exact", so a short allowance adds an approve step. The label reads "Approve and buy 2,903.70 WMON". With a native MON pay token, the wrap step comes first and the label stays "Swap 1,000 MON".
12. `NATIVE_OUT` is "wmon", so a swap to MON delivers WMON. The receive chip, the minimum received, the route and every toast name WMON. The unwrap of WMON to MON is a separate order.
13. The ticket owns the text of the swap step, because it knows the view and the side. Pro Buy reads "Buying WMON", "Bought WMON" and "Buy failed". Pro Sell reads "Selling WMON", "Sold WMON" and "Sell failed". Lite reads "Swapping to USDC", "Swapped to USDC" and "Swap failed". `swapStepText()` in `copy.ts` builds them and `stepRows()` in `useTicket.ts` applies them to the plan steps. The data adapters send the neutral text "Swapping to X".
14. Label formats: Buy uses the receive amount with 2 decimals. Sell and Lite use the pay amount as typed. Wrap and unwrap use 2 decimals. `readyLabel()` in `derive.ts` builds them.
15. Max on a MON pay token keeps 0.01 MON for fees and shows "0.01 MON kept for network fees". When twice the estimated fee of the plan is more than 0.01 MON, Max keeps that amount and the hint keeps its text. A new amount or a new pay token (flip, Buy and Sell) clears the hint. With a MON pay token, `deriveTicketState()` also checks the amount plus the network fee against the MON balance. When it does not fit, the button reads "Not enough MON for fees" and the hint line shows the real MON balance ("You have 2,480.00 MON"). The wrap would otherwise confirm and the approve or the swap fail for lack of gas.
16. Toasts: the success toast follows the owner decision. The title is "Swap complete", the line is "Received X for Y" and the hash is only behind "View on explorer". Every other toast follows the boards by view and side. The progress toast reads "Buying WMON" (Pro Buy), "Selling 1,000 WMON" (Pro Sell), "Swapping 1,000 MON for USDC" (Lite desktop) and "Swapping 1,000 MON" with "For USDC, waiting for confirmation" (Lite mobile). A retry reads the same. The error and cancel titles read "Buy failed", "Sell failed", "Swap failed" and "Buy cancelled" by view and side. The desktop error line reads "Price moved past your 0.5% slippage" and the slippage text is a link to the settings. The mobile Pro line adds "Only the network fee was spent." and the toast has a "Slippage" action. The mobile Lite line stops at "slippage.", because a Lite order can fail after the wrap. The slippage text shows only when the swap step reverted. When a wrap, approve or unwrap step reverts, the line reads "The transaction reverted", or "This step would fail, so it was not sent." if the chain mined no transaction. The sentence "Only the network fee was spent." shows only when a fee was spent. If the swap fails before the app sends it, the line reads "The swap was not sent." instead. `copy.ts` holds the text.
17. Limit mode shows only when `isEnabled("limit")` is true. The price box reads "Buy WMON at [rate] USDC per WMON" under "You receive". Limit mode has no Buy and Sell tabs, no quote age and no refresh icon. Rules 32 to 36 of 11-trade.md give the token picks, the arrow, the quick prices and the unavailable state.
18. The limit place toasts come from `limitToast` in `src/fusion/sections/limit/notify.ts`. The ticket shows "Limit order placed" with the size at 2 decimals ("Buy 3,030.30 WMON at 0.033000"), while the order keeps 8 decimals. The limit unit does not repeat it for the same order. A rate that the user types takes 6 decimals when the field loses focus.
19. The Pro order ticket uses one 556 px card on desktop. On mobile the form sits directly on the page. Hint lines replace text in place.
20. The crash card replaces the ticket after a component error. It shows no error detail. The desktop title is 16 px with a 13 px line. The mobile title is 18 px with a 15 px line.
21. The pay well shows the raw text while it has focus. After blur it shows the amount grouped. Pro reads "100.00" and "1,000.00". The Lite mobile screen reads "1,000". The draft keeps the raw text. `PayAmountField` in `parts.tsx` does it, because the shared well has no blur format.
22. An empty pay input shows "0" in Pro and Lite. An empty Limit rate input shows "0" in Pro. The empty receive estimate stays grey and shows "0.00".
23. Balance labels use two decimals from 1 up ("1,480.00 MON") and up to six below 1. `fmtBalance()` in `fmt.ts` builds them.
24. Desktop close button: the Lite progress toast and the Pro success toast have it. The Lite success toast and the wrap and unwrap toasts have none. `copy.ts` sets `dismissible` for every desktop toast, because an update keeps the value of the toast it replaces. Mobile toasts always have the button.
25. Mobile toast copy: the success line reads "Received 2,903.70 WMON" so the toast stays on two lines. Wrap done reads "Received 100.00 WMON" with "Wrapped MON". Unwrap done reads "Received 1,000.00 MON" with "Unwrapped WMON". The "Still confirming" line and the "No MON for the network fee" line end with a period.
26. A limit order that goes out keeps the tabs, the gear, the price box and the wells at full opacity. `inert` blocks input. Market submit fades them. A strip with an unfaded spinner and "Placing limit order" replaces the button (`PlacingStrip`).
27. The mobile Pro price impact details sit directly below the receive well. The warning row replaces the "Impact · Rate" line. For an estimate the line reads "Vs market −X% · Rate". Above the max, the warning row reads "Vs market price −X%" with the quote age, and the note follows it. The right side shows the quote age, or "Adjust" above the max for a measured impact.
28. The Lite mobile screen draws its own 16 px side gutter and 8 px top pad. The Trade page cancels the shell padding around it (`-mx-4 -mt-2` in `TradeMobile.tsx`), so there is one gutter.
29. Lite pair rule: the Lite card pays `from`. Without `from` it pays the quote token of the page. It receives the base token of the page. The Trade page passes `from` as the quote of the Lite pair, so `useTicket` reads `pair.quote`. `/trade/WMON?view=lite` pays USDC and receives WMON. `from` equal to the base pays MON. The dev page `/dev/ticket?mode=lite` uses the pair USDC (base) and MON (quote), so it still shows MON to USDC as F-Swap-Mobile.
30. Pair load (N-Trade-Loading, N-Trade-Loading-Mobile): `usePairStats()` has no answer yet (Lite: a token of the card loads). Then `deriveTicketState()` returns the kind `loadingPair` with the label "Loading" and no spinner. It wins over "Loading balances" and loses to "Log in to trade". The pay well is read only. The balance line is a skeleton bar (`BalanceSkeleton`). The amount chips go off. The receive chip has no lock. Mobile Pro adds skeleton rows under the receive well (`LoadingRows`). The registry symbol and logo of USDC and WMON show while the pair loads.
31. Amount chips dim at 40% opacity while the pair or the wallet loads and when the logged in wallet holds none of the pay token. The kit well disables its chips together with the input, so `PayAmountField` draws these chips itself (`chipsOff`) with the kit sizes. The input stays open. The Lite card draws "Half" and "Max" in the label row and turns them off with the same `chipsOff`.
32. An unknown token shows its short address in the token chip. `toView()` in `useTicket.ts` maps it and sets `unknown`. The Pro `TicketTokenChip` and `MiniChip` show a "?" icon.
33. The mobile Pro form pins the button at the bottom with a spacer that keeps 8 px under the last row (N-Order-States-Mobile, N-Trade-EmptyWallet-Mobile). A state with details pushes the button down as before.

34. Sometimes a wrap confirms and a later step then fails or the user cancels it. The wallet then holds WMON. `useTicket` keeps a record (`wrappedHeld`) in Pro and Lite. Retry and the next order pay from that WMON, so the MON does not wrap twice. Lite also shows the partial note. The record clears on a pair change, a token change, a flip and a successful order.
35. An order replaces a quote that is older than 15 seconds before it starts, because a hidden tab does not refresh the quote. The order uses the new minimum received. If no new quote arrives, a toast says so and the app sends nothing.
36. The desktop Pro header shows the slippage value ("0.5%") as an underlined button beside the gear. The button and the gear open the same popover. Select the value a second time to close it. The gear is 24 px. The button hides in Limit mode, as on mobile. It ignores input during a ticket lock. It shows the value only, because "Slippage 0.5%" does not fit beside the Market and Limit tabs. A value of 5 or more characters is cut short, for example "12.2…". The label for assistive tools keeps the full value.
37. The stale quote check: `useTicket.submit()` can refetch a stale quote, and Retry gets a new quote. When the new quote is a measured impact above the max, the app sends nothing. The toast reads "Price impact above 5% max" with the line "The new quote moved past your max. Nothing was sent." On submit, the button also changes to the block state. `blockedByImpact()` in `useTicket.ts` does this.
38. On mobile the Lite card has no panel, so the wells sit on the 16 px page edges. The refresh button is 44 px. "Half" and "Max" are 13 px text with a 44 px touch area. The screen centres the card and the token cards between the top row and the tab bar. While the card has no rate row, a 38 px space stays under the button. Thus the token cards do not move when a quote arrives. The Lite card has one layout for desktop and mobile. The card shows, from the top, the header row, the pay well, the flip button and the receive well. Then come the summary row, the warning card, the primary button and the step list. Two token cards follow the card.
39. The header row has the title "Swap" on the left. On the right it has the slippage button (the sliders icon and "0.5%"), the refresh button and, on desktop, the "Pro" button. The slippage button opens the slippage popover on desktop and the slippage sheet on mobile. The refresh button is off while no quote can load. Its icon turns while the quote refetches.
40. Lite has no Market and Limit tabs. `useTicket` sets the order type to "market" in Lite, and a limit order belongs to a pair and a side. The limit unit has no Lite flow.
41. The pay well shows the balance with "Half" and "Max" at the right of "You pay". `onShortcut("half")` and `onShortcut("max")` fill the amount. The USD value of the amount is under it. With no amount it reads "$0.00". When the market has no price for the token, the line is empty.
42. The receive well has the same borderless fill as the pay well. Its balance has the same wallet icon as the pay balance. The receive well has no paste control. The token select search says "Search name or paste address" and has a "Paste" button while the field is empty. "Paste" puts the text from the clipboard into the field. A blocked clipboard does nothing.
43. Under the receive amount, the line shows the USD value and the signed gap to the market price in brackets, for example "(−0.29%)". The gap comes from the impact row: the estimate ("Vs market price") or the route impact. The gap is grey below 1%, amber from 1%, and red when `deriveTicketState()` returns the impact `gap`, `warn` or `block`.
44. The summary row shows when a quote is ready. The rate at the left reads "1 WMON = 0.03444 USDC". Select the rate to turn it round. "Fee" with the chevron at the right opens and closes the details. The details start closed. The card keeps the details and the rate direction while a new quote loads.
45. The details are the impact row, "Min. received", "Slippage", "Network fee", "Route" and "Quote" (the quote age). On "Insufficient", the line "You need X more" replaces "Min. received".
46. The warning card shows for an estimate above the max (`gap`) and for a route impact above the max (`block`). It has one line and no explanation. The estimate reads "You get about 12.0% less than the market price". The route impact reads "Price impact 6.40%" with "Adjust", and "Adjust" opens the slippage settings.
47. The primary button is a 56 px amber pill with the labels of `deriveTicketState()`. While a plan runs, the button reads "Submitting". The step list under it shows each step with its status (`StepsBlock` size `lite`).
48. Two token cards follow the Lite card, one for the pay token and one for the receive token. Each card has the logo, the symbol, the short address with `CopyButton`, the price and the 24h change. The symbol is a link to the Trade page of the token in the Pro view (`proHref()`). MON opens WMON. When the market has no price, the price and the change hide.
49. Desktop shows the token cards in two columns and mobile in one. A mobile card shows the symbol and the address on the left. The 7 day mini chart of Markets is in the middle. The price and the 24h change are on the right. The change is green, red or grey. In a 216 px card the address keeps 4 characters at each end, for example "0x8b…576d". The address then fits beside a change of 7 characters.
50. Desktop has one button for each view change. The Lite card has "Pro" and the Pro ticket header has "Lite" (`ViewSwitch`). Mobile keeps the Lite and Pro switch in the screen header.
51. The Lite card has no helper sentences (owner rule). It shows labels, numbers and one line warnings only.
52. On mobile the two amounts are 28 px. The design draws 34 px, but next to the 44 px token chip a 390 px screen cuts "2,903.70" at 36 px.

## Open items

1. The boards write "Buy complete", "Bought 2,903.70 WMON" and "Paid 100.00 USDC · 0x7c1e…a94b". The decided pattern replaces them: the success title reads "Swap complete" for Buy, Sell and Lite. The owner decision names only the success title. The progress, error and cancel toasts follow the boards ("Buy failed", "Sell failed", "Swap failed", "Buy cancelled", "Buying WMON"). G-Toasts draws the generic Lite text "Swapping 100 USDC for WMON". The owner must confirm this split.
2. The partial note differs on the boards. Desktop reads "Your 1,000 MON is now 1,000 WMON". Mobile reads "1,000 MON is now WMON". The code keeps each text as drawn.
3. A swap to MON delivers WMON because `NATIVE_OUT` is "wmon". The owner answered "nothing yet" on 2026-10-08, so this stays until the owner asks for an unwrap. The receive chip names WMON for that order.
4. In Limit mode the token chip of the quote token opens the token list. Select a token. The app opens the Trade page of that pair, because a limit order belongs to one pair.
5. A quote failure that is not "no route" has no board. The ticket shows "Quote unavailable" and a hint line.
6. T-Buy-1-Ready draws "Approve and buy" with a fee of 0.0021 MON for one transaction. The code shows 0.0042 MON, because an approve step and a swap step are two transactions.
7. The rate on the boards is 0.03434. The mock quote gives the inverse of 29.037, which is 0.03444. The boards use the market price. The live quote gives the real rate.
8. Lite with a short allowance for a token that is not MON has no board. The code derives "Approve and swap 100 USDC".
9. The order book selection on desktop keeps the side. A selection on mobile opens Buy. The owner must confirm that an ask row opens Buy.
10. The trades list does not mark the new fill with "You" yet. The trades feed needs the `trader` field.
11. The state after a reload is not designed. After a failed Lite swap that followed a wrap, only the WMON balance remains.
12. The "failing" phase of the Lite card shows the failed steps for 1.6 s. The boards show no timer.
13. The desktop Market and Limit tabs lock while an order submits. The board does not fade them. The Lite and Pro switch and the side tabs fade for a market order. They stay bright for a limit order, as the boards draw them.
14. The mock does not move balances after an order. The boards show 212.40 USDC and 2,903.70 WMON after a buy. The fix is in `mock/portfolio.ts`, which the ticket does not own (see the requests of the verifier reply). The mock swap service keeps the allowance after a confirmed approve step.
15. The stacked toast shows a plain plate behind the newest toast. The boards draw the older toast at 0.96 scale. The Toaster belongs to the global unit.
16. The Lite "failing" phase keeps the old pay token and the old details for 1.6 s. The WMON state starts when the phase ends.
17. The live market list leaves USDC without a logo (it drops the wrong Monad logo). The ticket takes the logo of `src/config/tokens.ts` for the tokens the app ships.
18. The mobile success toast is 112 px high with the "View on explorer" link. The board draws 98 px. The link row of the shared toast has a 44 px touch target. The global unit owns `src/fusion/ui/toast.tsx`.
19. The desktop success toast line "Received 2,903.70 WMON for 100 USDC" wraps to two lines. The board line is shorter. The owner decision keeps the long line on desktop.
20. The boards disagree on the Lite default for a WMON page. F-Swap-Mobile and N-Order-Lite-* draw MON to USDC. The F-Trade `view: lite` board draws USDC to WMON. The code follows the URL rule (rule 29), so a plain `/trade/WMON?view=lite` pays USDC. The owner decides.
21. The boards of the load state show grey circles in the token chips. Those come from the board renderer, which replaces every image with a grey disc. The real boards use the token logos, so the ticket shows the registry logo and symbol of USDC and WMON while the pair loads.
22. The mobile Pro button sits 4 px lower (694) than on F-Trade-Mobile (690) in a state with details. The empty state boards pin it at 694.
23. The Lite card differs from the design in four points. The amounts are 36 px on desktop and 28 px on mobile, because the type scale has no 34 px size. The token card logo is 28 px, not 32. Mobile shows the token cards in one column, not two. The token card address keeps 4 characters at each end. The owner must confirm them.
24. The phone design has a network button in the screen header. The Lite screen header keeps "Trade" and the Lite and Pro switch only. The shell owns the network controls.
25. The "Route" row shows the token path ("USDC → WMON"). The design draws a venue ("Kuru order book"). The quote gives venue names only in `route.splits`, and the live route has no splits today.
26. The mock quote measures every impact (`priceImpactSource` is "quote"). The estimate warning card therefore shows only with live data.
27. `PayAmountField` has an older issue in Pro and Lite. After "Max", a Tab into the pay well selects the text. The focus then swaps the grouped text ("212.40") for the raw text ("212.4"), and the selection clears. Typed digits then go after the old amount.
28. Some helper sentences remain outside the Lite card. They are the Pro hints "Try a smaller amount or another pair." and "Could not get a quote. Try again in a moment.", and the rate note "Or click a price in the book". The mobile Pro line "Same value, so there is no route" and the token select line "Pick the token you receive" are also helper sentences. The owner rule asks to remove them. `derive.check.ts` tests the text of the no route hint.

## New terms

- **catalogue card**: one state card of T-OrderStates, N-Order-States-More or N-Order-States-Mobile.
- **ticket lock**: the state of the ticket while an order submits. The wells and the switches ignore input.
