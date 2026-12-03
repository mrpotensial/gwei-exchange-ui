# 04. Endpoints

This document lists every HTTP endpoint that the Fusion frontend calls, and every endpoint that the backend must build. The frontend calls same-origin routes only. The backend does not send CORS headers for localhost, so a browser call to `api.gwei.exchange` fails in development.
The first part is for the frontend developer: what works, what the build fixed and which routes are new proxies. The second part is for the backend developer: one section for each endpoint to build, with a proposed request and response.
Linear ticket: STE-80. The contract schemas are in `src/fusion/data/contracts/`. The route files are in `src/app/api/`.

## Routes

None. This document owns no page route. It owns the API routes in `src/app/api/` and the shared helpers in `src/app/api/_lib/`.

## Components

| Part | File | What it does |
|---|---|---|
| Backend client | `src/app/api/_lib/backend.ts` | Calls the backend from the server. Holds `backendGet`, `proxyError` and `badRequest`. |
| Network names | `src/app/api/_lib/network.ts` | Reads `monad-mainnet`, `mainnet`, `monad-testnet`, `testnet`, `monad` and `sepolia`. |
| Prices | `src/app/api/_lib/prices.ts` | Reads USD prices from the backend market list. Used by `/api/tokens/prices` and `/api/balances`. |
| Lend proxies | `src/app/api/_lib/lending.ts` | Holds the handlers of the Lend rate, model and market routes. |
| On-chain quote | `src/app/api/_lib/quote.ts` | Reads the aggregator and tells "no route" from "RPC down". |

## Endpoint table

Status values: "works" means the route needed no change. "fixed" means this build repaired the route. "new proxy" means this build added a same-origin route for a backend endpoint. "needed" means the backend must build it.
Mode values for a service are in `03-data-layer.md`. A schema name in the fourth column is the contract schema that the live adapter parses after it repairs the data.

### Routes in the Next app

| Method | Path | Query or body | Contract schema | Status |
|---|---|---|---|---|
| GET | `/api/tokens/market` | `limit`, `offset`, `sortBy`, `order` | `marketTokenPageSchema` | fixed |
| GET | `/api/tokens/search` | `q`, `limit` | `marketTokenSchema` | works |
| GET | `/api/tokens/[address]/metadata` | none | `tokenMetadataSchema` | works |
| GET | `/api/tokens/prices` | `addresses` | none (price map) | new proxy |
| GET | `/api/market/summary` | none | `marketSummarySchema` | new proxy |
| GET | `/api/pairs/[pairAddress]/stats` | none | `pairStatsSchema` | new proxy |
| GET | `/api/pairs/[pairAddress]/trades` | `limit` | `bookTradeSchema` | new proxy, no side |
| GET | `/api/datafeed/config` | none | `resolutionSchema` | fixed |
| GET | `/api/datafeed/history` | `symbol`, `resolution`, `from`, `to`, `countback` | `candleSchema` | works |
| GET | `/api/datafeed/time` | none | none (integer) | works |
| GET | `/api/orderbook` | `symbol`, `pair` | none in Fusion | Legacy Kuru route. Fusion has no live order book source. |
| POST | `/api/swaps/quote` | `tokenIn`, `tokenOut`, `amountIn`, `slippageBPS`, `maxPriceImpactBPS`, `network` | `swapQuoteSchema` | fixed |
| POST | `/api/rpc` | `network`, `method`, `params` | none (JSON-RPC) | works |
| GET | `/api/balances` | `address`, `network`, `tokenAddresses`, `fresh` | `balanceListSchema` | fixed |
| GET | `/api/lending` | none | `lendMarketListSchema` | works |
| GET | `/api/lending/markets` | none | `lendMarketSchema` | new proxy |
| GET | `/api/lending/rates` | `symbol`, `period`, `limit` | `ratePointSchema` | new proxy |
| GET | `/api/lending/model` | `symbol` | `interestModelSchema` | new proxy |
| GET | `/api/orders/[address]/[kind]` | `offset`, `limit`, `pair`, `side`, `status` | `orderHistoryRowSchema`, `fillRowSchema` | new proxy, empty data |
| GET | `/api/health` | none | `healthSchema` | works |
| GET, POST, DELETE | `/api/favorites` | `userAddress`, then the item | none (device list shape) | v1 route, no auth: see "Insecure routes" |
| POST | `/api/web-push/subscribe` | The push subscription | none | v1 route, always 401: see "Insecure routes" |

The build added two aliases that use the backend names: `/api/lending/markets/[symbol]/rates` and `/api/lending/interest-model`. They call the same code as `/api/lending/rates` and `/api/lending/model`.
The v1 routes `/api/transactions/[address]` and `/api/blockchain/balances/[address]` also accept the network names now. The v2 frontend does not call them.

### Other sources

| Method | Source | Used for | Contract schema | Status |
|---|---|---|---|---|
| WS | `wss://api.gwei.exchange/ws` | Channels `market`, `lending`, `spot` | `tokenPatchSchema` | works, partly |
| RPC | `/api/rpc` then Monad | Chain reads and `eth_sendRawTransaction` | none | works |
| Chain | ERC-20 `mint` on chain 143 | Faucet | `faucetRowSchema` | works |
| Turnkey | Turnkey SDK | Login, wallets, passkeys, signatures | `sessionSchema` | works |

The channels `subscribe_candles` and `subscribe_orderbook` reject every parameter shape tried. Fusion polls for candles and recent trades. The `trades` channel does not exist.

### Endpoints the backend must build

| Method | Path | Contract method | Status |
|---|---|---|---|
| GET, POST, DELETE | `/api/limit/*` (7 routes) | `limit.*` | needed |
| GET, POST, DELETE | `/api/alerts*` (4 routes) | `alerts.*` | needed |
| PUT | `/api/user/wallets/{address}/name` | `wallet.rename` | needed |
| GET | `/api/portfolio/{address}/history` | `portfolio.getNetWorthHistory` | needed |
| POST, GET | `/api/swaps/executions`, `/api/orders/{address}/history` | `portfolio.listOrderHistory` | needed |
| GET | `/api/pairs/{pairAddress}/trades` with `side` | `book.getTrades` | needed |
| GET | `/api/tokens/{address}/safety` | `market.getTokenSafety` | needed |
| GET | `/api/tokens/badges` | `Token.badge` | needed |
| GET | `/api/tokens/trending`, `/api/tokens/new` | `market.listTokens` tabs | needed |
| GET | `/api/tokens/sparklines` | `market.getSparklines` | needed |
| GET, PUT, DELETE, POST | `/api/watchlist*`, `/api/settings/presets*` | `watchlist.*`, `settings.*` | needed |
| GET | `/api/session` | Session check for every route above | needed |

## Fixes in this build

| Route | Fix |
|---|---|
| `/api/tokens/market` | Forwards `sortBy` and `order`. Accepts the 8 backend sort keys. Clamps `limit` to 100. A bad number uses the default. |
| `/api/datafeed/config` | Lists `240` (4H), `D` and `W`. Drops `30` and `1M`, because the backend answers "Unsupported resolution". |
| `/api/balances` | Reads prices from the market list. The old call went to `/api/tokens/prices`, which the backend does not have. Uses exact bigint text for amounts. Adds `priceUsd`. |
| `/api/balances`, `/api/transactions`, `/api/blockchain/balances` | Accept `monad-mainnet`, `monad-testnet`, `mainnet`, `testnet`, `monad` and `sepolia`. An unknown name returns 400. |
| `/api/swaps/quote` | Returns 422 `NO_LIQUIDITY` in about 1 s when the aggregator has no route. Returns 422 `UNSUPPORTED_NETWORK` when the network has no aggregator. |
| `/api/swaps/quote` | Adds `priceImpactSource`. The on-chain path sends `0` and `"unknown"`. The old code sent the slippage as impact. |
| `/api/swaps/quote` | Computes `minAmountOut` from the `slippageBPS` of the request. Applies token decimals to `pricing.price`. Skips the backend fallback outside mainnet. |

The cache of the quote route kept each answer for 5 ms, not 5 s. The unit of `setCached` is milliseconds. The route now keeps a quote for 2 s with a fixed expiry. `setCached(key, value, ttl, { fixedExpiry: true })` makes a read leave the entry age alone. Without it the cache resets the age on every read, so an entry that is read more often than its TTL never expires. Every short-TTL proxy (quote, pair stats, pair trades, orders, prices, rates, market summary) uses it.
The quote route sends the backend fallback only for tokens it knows by address. The backend prices by symbol, and a symbol is not unique. So a token that only the client described gets 502 `RPC_ERROR` when the RPC fails. A token it cannot resolve gets 502 `UNKNOWN_TOKEN`.
`/api/balances` answers 502 `RPC_ERROR` when the native read or the batched token read fails, and never caches that. The route leaves out a token whose own call fails and lists it in `failedTokens`. The query `fresh=1` skips the 10 s cache. The live adapter sends it on each balances read in the 15 s after a confirmed plan. The answer is `private, no-store`.
`/api/lending` sends the real source in `X-Data-Source` on a hit too: `on-chain`, `stale-cache`, `stale-cache-error` or `fallback`. `X-Data-Updated-At` is the time of the chain read in ms. A `fallback` body is never cached for the CDN, and the adapter rejects it.

## Rules for the new proxies

1. Every proxy calls the backend from the server with a timeout of 10 s or less. The market price loader waits up to 25 s.
2. Every proxy keeps a cache in the process and sends `Cache-Control` for the CDN. The TTL is in the file header.
3. Every error has the shape `{ "success": false, "error": "...", "code": "..." }`. The code is one of `INVALID_INPUT`, `NOT_FOUND`, `BACKEND_REJECTED`, `BACKEND_ERROR`, `TIMEOUT`, `INTERNAL`.
4. A backend 404 returns 404. A backend 4xx returns 422. A backend 5xx or a bad body returns 502. A timeout returns 504.
5. A proxy never invents data. A value without a truthful source is `null`.
6. The backend allows 60 requests per minute for each IP. The cache keeps the server under that limit.

## Details of the new proxies

### `GET /api/tokens/prices`

Query: `addresses` is a comma list of up to 200 token addresses. Native MON is the zero address. The route answers with the 100 tokens that have the most volume when `addresses` is empty.
Response: `{ "success": true, "data": { "prices": { "<lower-case address>": 0.026 }, "updatedAt": 1791388597697 } }`. A price is a USD number or `null`.
The source is the backend market list, 8 pages of 100 at most, cached 30 s. Native MON takes the WMON price, because the backend row for native MON reads 0.000004. A stablecoin outside 0.5 to 1.5 becomes `null`, because the backend lists AUSD at 32.44.
A token with a thin pool can have a price that is not real. The adapter must hide any value that the UI cannot trust.

### `GET /api/lending/rates`

Query: `symbol` (a reserve symbol such as `tWMON2`), `period` (`1d`, `1w` or `all`, default `1w`), `limit` (default and maximum 500).
Response: the backend body. `data.chartData` holds points 5 minutes apart: `timestamp` (seconds), `supplyAPY`, `borrowAPY`, `stableBorrowAPY`, `utilization`, `totalSupply`, `totalBorrow`, `priceUSD`.
The route maps `1w` to the backend value `7d`. The backend treats `1w` as `1d`. A symbol that is not a reserve returns 404, so the adapter must return an empty list.

### `GET /api/lending/model`

Query: `symbol`. Response: the backend body. `data` holds `utilizationPoints` (21 values), `supplyRates`, `borrowRates`, `currentUtilization`, `optimalUtilization` and `parameters`. Rates are percent.

### `GET /api/lending/markets`

Response: the backend body `{ "success": true, "data": Reserve[] }`. It has `liquidationBonus` and `reserveFactor`, which `/api/lending` does not have. The live lend adapter does not call this route: it takes both values from `LENDING_RESERVES`. Wire it in to take the config values from the backend.

### `GET /api/orders/[address]/[kind]`

The `kind` is `open`, `history`, `fills` or `stats`. The route forwards `offset`, `limit` (maximum 100), `pair`, `side`, `status`, `startDate` and `endDate`.
The legacy backend order service answers with empty lists. It is not the Gwei limit order service. The proxy exists so the History tables have a source when the backend fills it.
The live Portfolio adapter leaves the order and fill history reads off. Trade and Portfolio show those tabs only in mock mode for `portfolio`.

### `GET /api/pairs/[pairAddress]/stats`

Response: the backend body of `GET /api/price-feed/realtime/{pairAddress}?priceFormat=usd`. It has `price`, `priceChange24h`, `high24h`, `low24h`, `volumeUSD24h` and `swapCount24h` as decimal strings, and `quoteTokenUsdPrice`.
Unit: `price`, `high24h` and `low24h` are USD. The adapter returns them in QUOTE units: it keeps USD for a dollar stablecoin quote and divides by `quoteTokenUsdPrice` for any other quote. Without a quote price they are unknown.
The backend sends `low24h` as `"0"` when it has no low. The adapter must read that as unknown.
A valid pair with no recent swaps answers 200 `{ "success": false, "code": "NO_PRICE_DATA", "data": null }`, and the adapter returns dashes. 404 means the backend does not know the pair.

### `GET /api/pairs/[pairAddress]/trades`

Response: `{ "success": true, "data": { "pair": { "token0Symbol": "WMON", "token1Symbol": "USDC", "dex": "Uniswap-V3" }, "trades": [ ... ] } }`.
Each trade has `id`, `txHash`, `timestamp` (seconds), `price`, `amount0` and `amount1` (raw integers), `volumeUsd`, `side` and `trader`. The last two are always `null`.
The source is `recentSwaps` of `GET /api/pools/{pairAddress}`, 20 rows at most. The backend gives no side, so the route does not guess it. The adapter uses the pair symbols to find the base amount. It scales that amount by the base token decimals.

### `GET /api/market/summary`

Response: `{ "success": true, "data": { "volume24h": "4145796.31", "totalSwaps": 25523, "uniquePairs": 331, "tokenCount": 664, "period": "24h", "updatedAt": 1791388601887 } }`.
The route reads the volume, swap count and pair count from `/api/analytics/market/volume`. The token count comes from the pagination total of the backend market list. If the backend has no swap count or pair count, the route uses 0 for that count. If the route has no token count, it uses `null`. The Fusion adapter maps `totalSwaps` to `swaps24h` and `uniquePairs` to `pairCount`.
The parent route `/api/market` returns random numbers and has no caller. Do not use it.

### `GET /api/orderbook` in the legacy app

The route still reads Kuru for legacy callers. It pins MON / USDC to the Kuru market `0x065c9d28e428a0db40191a54d33d5b7c71a9c394`. It caches that market from `/api/v2/markets/{address}` for 5 minutes. If that read fails and the cache is empty, the route returns 500. Other pairs use the first 100 rows of the Kuru `/api/v1/markets` list by ticker.

The Fusion book adapter reports that levels and depth are unavailable. Fusion reads recent trades through `/api/pairs/[pairAddress]/trades`.

### `POST /api/swaps/quote`

Body: `tokenIn`, `tokenOut` (addresses), `tokenInSymbol`, `tokenOutSymbol`, `tokenInDecimals`, `tokenOutDecimals`, `amountIn` (raw integer text), `slippageBPS`, `maxPriceImpactBPS` (the backend fallback only, default 500), `network`.
Response: `expectedAmountOut`, `minAmountOut`, `priceImpactBPS`, `priceImpactSource`, `slippageBPS`, `quotedAt` (server time in ms), `estimatedGas`, `route`, `pricing`. The adapter reads `priceImpactBPS` only when `priceImpactSource` is `"quote"`. Otherwise the adapter estimates the gap to the market price from USD prices. The adapter sets `priceImpactSource` to `"estimate"` for the result. The estimate has a sign and can be negative. It is `null` when a price is absent or has fewer than 3 significant digits. Only `"quote"` can block an order or stop a quick buy. The route has no debug logs and no TODO comments.
Error 422 has `code` `NO_LIQUIDITY` or `UNSUPPORTED_NETWORK`. Error 502 has `code` `RPC_ERROR`, `UNKNOWN_TOKEN` or `BACKEND_ERROR`. Error 504 means the backend fallback timed out.
The adapter must treat `route.splits` as unavailable. The route sends no venue split. The backend must add `splits`, `priceImpactBPS` and `estimatedGas` to its quote.

## Backend sections

The backend sections use these conventions. Each endpoint of the Gwei backend must follow them.

- Auth: `Authorization: Bearer <Turnkey session JWT>`. The server calls `verifySessionJwtSignature` from `@turnkey/crypto`, checks `exp`, and trusts `organization_id` and `user_id`. See `GET /api/session` below.
- Account key: the Main wallet address of the account. Watchlist, alerts, presets and wallet names belong to the account key, not to the active wallet.
- Amounts: decimal strings. Time: seconds since 1970. Addresses: lower case.
- Envelope: `{ "success": true, "data": ... }`. Error: `{ "success": false, "error": "...", "code": "..." }` with a 4xx status.
- Rate limit: send `ratelimit-limit`, `ratelimit-remaining` and `ratelimit-reset` (seconds).
- CORS: send `Access-Control-Allow-Origin` for the app origins. The frontend calls through a same-origin route, so CORS is a convenience for tests.

### Limit order service

Gwei does not use Kuru limit orders. The custody model is an open owner question. The boards show "in orders", which implies escrow, so `place` can need an approve step first.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/limit/markets/{pairAddress}` | Availability and size limits of a pair |
| POST | `/api/limit/orders` | Place an order |
| DELETE | `/api/limit/orders/{orderId}` | Cancel an order |
| GET | `/api/limit/orders` | List orders of an address |
| GET | `/api/limit/fills` | List fills of an address |
| GET | `/api/limit/reserved` | Funds held by open orders |
| WS | channel `orders` | Order events for one address |

```json
GET /api/limit/markets/0x659b...a9da
{ "success": true, "data": { "available": true, "minSize": "1", "maxSize": "100000", "tickSize": "0.000001" } }

POST /api/limit/orders        (auth)
{ "pair": "0x659b...a9da", "side": "buy", "rate": "0.033000", "size": "3030.30", "signature": "0x..." }
{ "success": true, "data": { "orderId": "ord_01", "txHash": "0x..." } }

DELETE /api/limit/orders/ord_01   (auth)
{ "success": true, "data": { "txHash": "0x..." } }

GET /api/limit/orders?address=0x...&status=open,partial&offset=0&limit=50
{ "success": true, "data": [ { "id": "ord_01", "pair": "0x659b...a9da", "pairLabel": "WMON / USDC", "side": "buy",
  "rate": "0.033000", "size": "3030.30", "filledSize": "0", "filledPercent": 0, "status": "open", "createdAt": 1791388000,
  "placeTx": "0x...", "cancelTx": null, "reserved": "100.00", "reservedToken": "0x754704bc059f8c67012fed69bc8a327a5aafb603" } ] }

GET /api/limit/fills?address=0x...&offset=0&limit=50
{ "success": true, "data": [ { "id": "fill_01", "orderId": "ord_01", "time": 1791388100, "pairLabel": "WMON / USDC", "side": "buy",
  "size": "1000", "price": "0.033000", "total": "33.00", "fee": "0.0021", "txHash": "0x..." } ] }

GET /api/limit/reserved?address=0x...
{ "success": true, "data": { "0x754704bc059f8c67012fed69bc8a327a5aafb603": "100.00" } }
```

Error codes for `POST`: `limit_unavailable`, `below_min_size`, `above_max_size`, `insufficient_balance`, `unauthenticated`. Error code for `DELETE`: `not_found`, `already_filled`.
The WebSocket channel sends `{ "kind": "placed" | "partial" | "filled" | "cancelled" | "failed", "order": { ... }, "received": "3030.30 WMON", "returned": null }`.
Contract schemas: `limitMarketSchema`, `limitOrderSchema`, `limitFillSchema`, `reservedFundsSchema`, `limitEventSchema`.

### Price alerts

An alert fires once, then turns off. The limit is 20 alerts for each account, active and triggered together. The price unit is the quote token of the pair.

```json
GET /api/alerts   (auth)
{ "success": true, "data": [ { "id": "alt_01", "pair": "0x659b...a9da", "pairLabel": "WMON / USDC", "condition": "above",
  "price": "0.036053", "status": "active", "createdAt": 1791388000, "triggeredAt": null, "firedPrice": null } ] }

POST /api/alerts   (auth)
{ "pair": "0x659b...a9da", "condition": "above", "price": "0.036053" }
{ "success": true, "data": { "id": "alt_02", ... } }

DELETE /api/alerts/alt_02   (auth, soft delete)
{ "success": true, "data": { "id": "alt_02", ... } }

POST /api/alerts/alt_02/restore   (auth)
{ "success": true, "data": { "id": "alt_02", ... } }
```

`POST` returns 422 with `alert_wrong_side` and `{ "now": "0.034336" }` when the price is on the wrong side of the latest price. It returns 422 with `alert_limit` at 20 alerts.
The server checks each price on a timer, sends a Web Push message and marks the alert `triggered` with `firedPrice`. The push body is "Now 0.036110. Tap to trade." The title is "WMON is above 0.036053 USDC".
Web Push needs a push subscription route that verifies the session (see the security table) and the key pair `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`.
Contract schemas: `priceAlertSchema`, `alertListSchema`.

### Wallet names

Names are per account and unique. The device store keeps names today. This endpoint shares them across devices.

```json
PUT /api/user/wallets/0xabc.../name   (auth)
{ "name": "Trading" }
{ "success": true, "data": { "address": "0xabc...", "name": "Trading" } }

GET /api/user/wallets   (auth)
{ "success": true, "data": [ { "address": "0xabc...", "name": "Main" } ] }
```

Rules: 1 to 24 characters, unique in the account, not the Main wallet. Errors: `name_invalid`, `name_taken`, `invalid_input` (Main wallet), `not_found`. The server must check that the address belongs to the account of the JWT.
Contract method: `wallet.rename`.

### Net worth history

The backend needs a snapshot job. It writes the USD value of each wallet at a fixed step, 4 hours.

```json
GET /api/portfolio/0xabc.../history?range=1d|1w|all
{ "success": true, "data": [ { "t": 1791388000, "usd": "1243.50" } ] }
```

Point counts: `1d` has 7 points, `1w` has 43 points, `all` has 72 points. A wallet with no snapshot returns an empty list. Today the live card shows "Portfolio history is not available yet."
The endpoint is public by address, as the balances route is. If the owner wants it private, add auth. Contract schema: `historyPointSchema`. Note the schema uses `time` in ms, and the adapter converts `t`.

### Swap history

Two options give the data. Choose one.

1. The client reports each confirmed swap: `POST /api/swaps/executions` with `{ "txHash": "0x...", "tokenIn": "0x...", "tokenOut": "0x...", "amountIn": "1", "amountOut": "25.9", "address": "0x..." }` (auth). The server must verify the receipt on chain before it stores the row.
2. An indexer reads the `SwapExecuted` event of the aggregator. This option needs no client call and has no fake rows.

```json
GET /api/orders/0xabc.../history?offset=0&limit=50
{ "success": true, "data": [ { "id": "0x...:0", "time": 1791388000, "kind": "market", "side": "buy", "pairLabel": "WMON / USDC",
  "size": "1000", "price": "0.026", "filledPercent": 100, "status": "filled", "txHash": "0x..." } ] }

GET /api/orders/0xabc.../fills?offset=0&limit=50
{ "success": true, "data": [ { "id": "0x...:0", "time": 1791388000, "pairLabel": "WMON / USDC", "side": "buy",
  "size": "1000", "price": "0.026", "total": "26.00", "fee": "0.0021", "txHash": "0x..." } ] }
```

The legacy service returns `{ "data": { "orders": [], "total": 0, "hasMore": false } }` today. The new shape must be the array above, or the proxy must map it. Contract schemas: `orderHistoryRowSchema`, `fillRowSchema`.

### Recent trades with side

The route `/api/pairs/{pairAddress}/trades` exists as a proxy, but the side and the trader are `null`. The backend must add them to `GET /api/pools/{pairAddress}`, or serve this route itself.

```json
GET /api/pairs/0x659b...a9da/trades?limit=50
{ "success": true, "data": [ { "id": "0x...:0", "timestamp": 1791388476, "side": "buy", "price": "0.025912",
  "amount": "956.81", "trader": "0x...", "txHash": "0x..." } ] }
```

Side rule: `buy` when the swap gives the base token to the trader. Send the amount scaled by the token decimals. Support `limit` up to 50. Support `before` (a timestamp) to load older trades.
The WebSocket event `dex_pool_price` has `amount0`, `amount1` and `txHash`. It can feed the live list when the backend adds `side` to it. Contract schema: `bookTradeSchema`.

### Token safety

```json
GET /api/tokens/0x754704bc.../safety
{ "success": true, "data": { "topHolders": 41.2, "devHolding": 3.5, "freezeAuthority": "none", "mintAuthority": "renounced", "dexPaid": "yes" } }
```

`topHolders` and `devHolding` are percent. The text fields use short status words. A field with no data is `null`, and the UI hides its row. Contract schema: `tokenSafetySchema`.
The backend list endpoint `/api/tokens/list` has a `security` score 0 to 100 for some tokens. The market list sends `null` for all 200 rows tested. The backend must fill it in the market list.

### Verified badges

The `Token.badge` field is `verified`, `known` or `unknown`. No source exists. The owner must define the rule. Proposal: `verified` is a token that Gwei reviewed, `known` is a token on a public token list, `unknown` is the rest.

```json
GET /api/tokens/badges?addresses=0x...,0x...
{ "success": true, "data": { "0x754704bc...": "verified", "0xe4f6e757...": "unknown" } }
```

The better option is a `badge` field on every row of `/api/price-feed/tokens/market`, so the list needs no second call. Contract schema: `tokenBadgeSchema`.

### New and Trending data

The Markets tabs "New" and "Trending" need a rule. The adapter has this proposal today: New is a token with an age of 7 days or less. The Trending tab shows the highest `volumeChange24h` above a volume floor.
Compute the rule on the server, because the client sees 100 rows for each request.

```json
GET /api/tokens/trending?limit=100&offset=0
GET /api/tokens/new?limit=100&offset=0
{ "success": true, "data": { "tokens": [ ...same row shape as /api/price-feed/tokens/market ] }, "pagination": { "limit": 100, "offset": 0, "total": 38 } }
```

The tab count comes from `pagination.total`. The `age` unit must be days in every endpoint. Today the market list sends days, `/api/tokens/list` sends seconds and search sends `null`.
The backend must also repair `priceChange`. In the market list, 124 of 200 rows are exactly 0, and 9 rows have values above 100 percent such as 2169078.02 for USDC. Use the 24h change of the main pair.

### Token sparklines

```json
GET /api/tokens/sparklines?addresses=0x...,0x...&range=7d
{ "success": true, "data": { "0x754704bc...": [1.0001, 1.0002] } }
```

Each array has about 42 closes with a 4 hour step. A token with no data has no key. The other option is a `spark7d` array on each market row. Until then the table hides the Sparkline column. Contract method: `market.getSparklines`.

### Authenticated watchlist and presets

The backend favorites API takes `userAddress` with no auth, so any caller can read or write any list. The `watchlist` live adapter does not call `/api/favorites` today. The flag `SERVER_SYNC_READY` in `live/watchlist.ts` is `false`. The route cannot remove what it stored, so a sync would lose unstars. A logged-in list lives on the device under the account key, and the login merge moves the device list into it. Build the authenticated endpoint below, then set the flag.

```json
GET /api/watchlist   (auth)
{ "success": true, "data": [ { "id": "spot:0x754704bc...", "kind": "spot", "address": "0x754704bc...", "addedAt": 1791388000000 } ] }

PUT /api/watchlist/spot:0x754704bc...   (auth, idempotent)
{ "success": true, "data": { "id": "spot:0x754704bc...", "addedAt": 1791388000000 } }

DELETE /api/watchlist/spot:0x754704bc...   (auth, idempotent)

POST /api/watchlist/merge   (auth)
{ "items": [ { "id": "spot:0x754704bc...", "addedAt": 1791388000000 } ] }
{ "success": true, "data": [ ...merged list ] }
```

The server keys the list by `organization_id` from the JWT. A request must never carry `userAddress`. The merge keeps the earliest `addedAt` for an id that exists in both lists.

```json
GET /api/settings/presets   (auth)
{ "success": true, "data": { "active": 0, "presets": [ { "name": "Preset 1", "slippageBps": 100, "bribe": "0", "priority": 1, "autoFee": true } ] } }

PUT /api/settings/presets/1   (auth)
{ "name": "Fast", "slippageBps": 300, "bribe": "0.01", "priority": 5, "autoFee": false }

PUT /api/settings/active-preset   (auth)
{ "active": 1 }
```

Ranges: `slippageBps` 0 to 5000, `priority` 1 to 10. The device store keeps presets today. Move them to the account when this endpoint exists. Contract schemas: `watchlistItemSchema`, `tradingPresetSchema`.

### Session verification

Every `(auth)` endpoint needs one shared check. The Turnkey session JWT proves that Turnkey issued the session. It does not prove that the sender holds the session key.

```json
GET /api/session   (auth)
{ "success": true, "data": { "organizationId": "...", "userId": "...", "expiresAt": 1791389000, "accountKey": "0xabc..." } }
```

1. Read the JWT from `Authorization: Bearer`.
2. Verify the signature with `verifySessionJwtSignature` from `@turnkey/crypto` (version 2.4.0 exists in the repo).
3. Check `exp`. Reject an expired token with 401 and `code` `session_expired`.
4. Map `organization_id` and `user_id` to the account record. Map the account to the Main wallet address.
5. For a sensitive write, such as a wallet name or an order, also ask for a stamped request. The client sends `httpClient.stampGetWhoami()` and the server forwards it to Turnkey.

Never use the Turnkey parent organization API key on this server. The 2026-10-07 fix removed it on purpose. See `docs/security/2026-10-07-turnkey-server-actions.md`.

## Insecure routes (no change made)

The owner decides on these routes. The build did not delete or lock any of them. Each row has the risk and the proposed fix.

| Route | Risk | Proposed fix |
|---|---|---|
| `GET /api/rpc/ws` | Returns a `wss` URL with `ALCHEMY_API_KEY` to any caller. No code reads it. | Delete the route. Remove `webSocketUrl` from `src/config/network.ts`. Rotate the Alchemy key. |
| `POST /api/web-push/send` | No auth. An empty `walletAddress` notifies every subscriber. Errors echo the raw error object. | Delete it. A test page is the only caller. Alert delivery must run from the backend job, with a server secret. |
| `POST /api/web-push/sendlocal` | No auth. The server posts to any URL in the body, so it is an SSRF hole. | Delete it. Only the test page calls it. |
| `POST /api/web-push/subscribe` and `GET` | Auth is "any `authorization` header or a `__session` cookie". Nothing sets the cookie, so the app always gets 401. With a dummy header anyone can list or add subscriptions for any wallet. | Verify the Turnkey JWT. Bind the subscription to the account key. Return only the subscriptions of the caller. Accept push endpoints from known push services only. |
| `POST /api/bundler/[network]` | Forwards any JSON-RPC method to Pimlico with the server key. Falls back to the shared `demo` key. No rate limit. Not in the `proxy.ts` matcher. | Delete it, because the ZeroDev path is dead code. Or keep a whitelist of the 4 bundler methods, remove the `demo` fallback, add it to the matcher and add a rate limit. |
| `GET`, `POST`, `DELETE /api/favorites` | No auth. Two in-memory maps do not share state. `DELETE` never finds anything. | Delete the Next route. Build the authenticated `/api/watchlist` above. |
| Backend `/api/favorites`, `/api/user/settings/*` | No auth. Any `userAddress` reads and writes any list. | Check the JWT. Ignore `userAddress`. |
| `POST /api/rpc` | The limit is in memory for each instance. `eth_getLogs` has no block range cap. | Move the limit to a shared store. Cap the range of `eth_getLogs`. |
| `GET /api/market`, `GET /api/spot`, `POST /api/swaps/simulate` | Not a security risk. `/api/market` and the trades of `/api/spot` are random. `simulate` calls a backend route that does not exist. | Delete all three after the v1 pages go. |

## Backend integration

1. Build `GET /api/session` first. Every `(auth)` endpoint needs it.
2. Add `side` and `trader` to the trades of a pair. Then change `/api/pairs/[pairAddress]/trades` to forward them. The frontend needs no change.
3. Build `/api/tokens/trending`, `/api/tokens/new`, the badge field and the safety endpoint. Then add proxy routes with the same pattern as `/api/market/summary`.
4. Build the limit order service. Set `NEXT_PUBLIC_FUSION_DATA` to `limit=live` and replace `src/fusion/data/live/limit.ts`.
5. Build alerts and the push subscription route. Set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`. Set `alerts=live`.
6. Build the swap log and the net worth snapshot job. Point `portfolio` at the new routes in `src/fusion/data/live/portfolio.ts`.
7. For each new endpoint, add a same-origin route in `src/app/api/`. Use `backendGet` and `proxyError` from `_lib/backend.ts`.
8. Send `BACKEND_API_KEY` from the server only, in the header `X-API-Key`. The frontend never sees it.

## Rules

- The frontend calls same-origin routes only. Rule source: the CORS list of the backend.
- A live adapter never returns a fixture or an invented value. A proxy returns `null` for a value it cannot source.
- The quote route never reports slippage as price impact. The code is in `src/app/api/swaps/quote/route.ts`.
- The quote route never asks the backend for a quote on a network other than Monad mainnet.
- The new environment variables are `NEXT_PUBLIC_FAUCET_ENABLED`, `NEXT_PUBLIC_FUSION_DATA` and `NEXT_PUBLIC_VAPID_PUBLIC_KEY`. `NEXT_PUBLIC_NETWORK` accepts the mainnet names. The default is `monad-mainnet`. The file is `src/env.mjs`.

## Open items

- `src/config/network.ts` does not read the values `mainnet` and `testnet` of `NEXT_PUBLIC_NETWORK`. Its `DEFAULT_NETWORK` falls back to testnet for them. The v1 code needs one line that maps them. The API routes already read them.
- The proxy `/api/transactions/[address]` returns an empty list for Monad networks. No Monad history source exists.
- The sparkline, new, badge and safety endpoints have no backend. The Trending endpoint has none either. The Markets columns that need them stay hidden or show the dash. The Token safety block stays hidden.
- Price impact is `unknown` for on-chain quotes, and the aggregator contract has no impact field. The adapter estimates the gap to the market price from USD prices. The gap can read high for a thin pool: JOE reads about 12%. The ticket shows it as "Vs market price" and warns. It never blocks an order and never stops a quick buy. A measured impact must come from the route.
- `GET /api/tokens/search?q=<address>` returned 500 after 8 to 10 seconds in one test run, and 200 in another. The adapter reads the token directory cache and does not call it. A token that the directory never loaded shows "Unknown" impact.
- The market list can price a token with a thin pool at a value that is not real. A balance of such a token can inflate the total. The UI must set a rule for it.
- The Monad testnet has no aggregator, Lend pool or faucet token. Swaps return `UNSUPPORTED_NETWORK` there.
- The owner has not decided the custody model of limit orders, the badge rule and the rule for New and Trending.
