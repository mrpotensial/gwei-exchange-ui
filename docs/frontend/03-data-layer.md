# 03. Data layer

The data layer gives the Fusion screens every value and every write. It has 14 services. Each service has one contract, one live adapter and one mock adapter.
UI code calls hooks only. This document is for the frontend developer who adds a screen and for the backend developer who moves a service from mock to live.
Linear ticket: STE-80. The per-method catalogue is in `design-v2/build/ctx/SERVICE-CATALOGUE.md`.

## Routes

None. The data layer owns no route. `ServicesProvider` mounts once in the shell, inside `QueryClientProvider` and `TurnkeyProvider`.

## Components

| Part | File | What it does |
|---|---|---|
| Shared types | `src/fusion/data/types.ts` | Holds `Address`, `Network`, `Decimal`, `Token`, `PairRef`, `Candle`, `Money`, `Paged`, `ServiceError` and `parseResponse`. |
| Contracts | `src/fusion/data/contracts/<svc>.ts` | Holds the zod schemas, the inferred types and the `<Svc>Service` interface of one service. |
| Adapter context | `src/fusion/data/contracts/context.ts` | Defines `AdapterContext` and `unavailableService`. |
| Registry | `src/fusion/data/registry.ts` | Picks `live`, `mock` or `off` for each service and the mock scenario. |
| Provider | `src/fusion/data/ServicesProvider.tsx` | Builds every service once. Gives `useServices`, `useService`, `useIdentity`. |
| Live adapters | `src/fusion/data/live/<svc>.ts` | Call routes, the chain and Turnkey. Four of them also use `live/<svc>.writes.ts`. |
| Mock adapters | `src/fusion/data/mock/<svc>.ts` | Return fixtures and follow scenarios. |
| Mock tools | `src/fusion/data/mock/_infra.ts` | Gives latency, scenarios, fake hashes, the mock plan runner and shared mock state. |
| Query keys | `src/fusion/data/keys.ts` | Defines the TanStack Query key of every read. |
| Write model | `src/fusion/data/steps.ts` | Defines `TxPlan`, `runPlan`, `sendTransaction` and the outcomes. |
| Hooks | `src/fusion/data/hooks/<svc>.ts` | Wrap the services in TanStack Query hooks. `_plan.ts` holds `usePlanRunner`. |
| Barrel | `src/fusion/data/index.ts` | Exports everything. Import from `@/fusion/data`. |
| Environment | `src/fusion/lib/env.ts` | Reads the `NEXT_PUBLIC_*` variables once. |
| Constants | `src/fusion/lib/constants.ts` | Holds chains, explorers, Aave rules, default values for trades, network features and storage keys. |

## Services

| Service | Mode today | Source today |
|---|---|---|
| `market` | live | `/api/tokens/market`, `/api/tokens/search`, `/api/market/summary`, `/api/pairs/[pairAddress]/stats`, `/api/datafeed/*`, WebSocket channel `market` |
| `book` | live | Trades from `/api/pairs/[pairAddress]/trades`, without a side or trader. No live source for order book levels or depth. |
| `swap` | live | `/api/swaps/quote`, the aggregator contract, a Turnkey signature |
| `limit` | mock in development, off in production | None. The Gwei limit order service does not exist. |
| `lend` | live | `/api/lending`, the pool contract on chain 143, backend rates |
| `portfolio` | live | `/api/balances`. Net worth, order and fill history have no live source. |
| `wallet` | live | Turnkey wallets and a device name store |
| `auth` | live | Turnkey headless methods and a device store of saved accounts |
| `passkey` | live | Turnkey authenticators |
| `watchlist` | live | A device store, one list for each account key. The server sync is off until an authenticated, persistent endpoint exists. |
| `alerts` | mock in development, off in production | None. No backend exists. |
| `faucet` | live | `mint` on the test tokens, chain 143 |
| `settings` | live | A device store |
| `system` | live | The browser, the WebSocket manager and `/api/health` |

### Market summary and ticker

Both market adapters return `volume24h`, `swaps24h`, `tokenCount`, `pairCount` and `updatedAt` in the market summary. The live adapter maps `totalSwaps` to `swaps24h` and `uniquePairs` to `pairCount`. The MON price and change come from a separate WMON / USDC pair query.

The footer ticker passes a limit of 15 and a token filter to `useTicker`. Both adapters rank the eligible rows by 24h volume. The search overlay uses `useTicker()` without those options for its default spot list.

### Live trade data

The live book adapter returns `available: false` and `source: "none"` for order book availability. It returns empty levels and depth. Trade shows recent trades and hides the order book and depth controls when the book is unavailable. The trades query refreshes every 5 seconds.

Trade and Portfolio show order and fill history tabs only when `portfolio` runs in mock mode. A URL for a hidden tab opens Balances. The net worth card in live Portfolio shows "Portfolio history is not available yet."

## Modes

Each service has one mode. `live` calls a real source. `mock` returns fixtures. `off` hides the feature. A service in mode `off` rejects every method with `ServiceError("disabled")`.
The registry picks the mode in this order. A later step wins.

1. The defaults in `DEFAULT_MODES`. A service with a source that works is `live`. `limit` and `alerts` are `mock` in development and `off` in a production build.
2. The build variable `NEXT_PUBLIC_FUSION_DATA`, for example `limit=live,alerts=mock`. The key `*` sets all services.
3. In development only: the localStorage key `fusion:data`, for example `{"auth":"mock"}`. The key `*` sets all services first. A named key wins over `*`.
4. The faucet flag. `NEXT_PUBLIC_FAUCET_ENABLED=false` sets `faucet` to `off`. Nothing overrides this.

Use `getMode(service)`, `getScenario(service)` and `isEnabled(service)` from `@/fusion/data`. The registry reads the sources once, at first use. A production build never reads localStorage.
Hide a feature when `isEnabled(service)` is `false`.

Lend defaults to live in production. An "Example data" chip refers to a mock data source for that view.

## Scenarios

A scenario picks one state of a mock service. Set it in development with the localStorage key `fusion:scenario`, for example `{"lend":"risk","auth":"loggedIn"}`.
A scenario string can hold several parts joined with `+`. A part is a data scenario or a transaction scenario. Example: `risk+fail-at-supply`.

Every mock service has these data scenarios.

| Scenario | What it does |
|---|---|
| `default` | Returns the numbers on the boards. A screenshot of the app can match a board. |
| `loading` | A read never resolves. The screen keeps its skeleton rows. |
| `error` | A read rejects with `ServiceError("unavailable")`. The screen shows its error state. |

Every plan has these transaction scenarios.

| Scenario | What it does |
|---|---|
| `success` | Every step confirms. This is the default. |
| `fail-at-<stepId>` | The transaction of that step reverts. The fee is spent. |
| `error-at-<stepId>` | A network error stops that step. The app sends nothing. |
| `rejected` | The user cancels the passkey prompt at the first step. |
| `rejected-at-<stepId>` | The user cancels the prompt at that step. |
| `slow` | No receipt for 1.5 s. The state shows `slow: true` ("Still confirming"). |

The scenario names of each service are in `design-v2/build/ctx/SERVICE-CATALOGUE.md`. Each name lists the board state that it reproduces.
The verifier script `design-v2/build/tools/shot_route.cjs` sets both localStorage keys through its `ls` option.

## Adapters

A factory has a fixed name. `createLive<Svc>Service(ctx)` is in `live/<svc>.ts`. `createMock<Svc>Service(ctx)` is in `mock/<svc>.ts`.
For `swap`, `lend`, `faucet` and `portfolio`, the live writes are in `live/<svc>.writes.ts`. It exports `create<Svc>Writes(ctx)`. The live adapter spreads the result in.

`ServicesProvider` gives each factory an `AdapterContext`.

| Member | What it gives |
|---|---|
| `getActiveAddress()` | The active wallet address, or `null` when logged out. |
| `getAccountKey()` | The Main wallet address. It keys the watchlist, alerts and presets. |
| `getNetwork()`, `getChainId()` | The network the device chose, and its chain id (143 or 10143). |
| `signTransaction(unsigned, signer?)` | Signs with Turnkey and the session key. Returns the signed transaction with the `0x` prefix. `signer` is the wallet of the plan. If another wallet is active, it throws `unauthenticated`. |
| `rpc`, `rpcFor(network)` | A viem public client over `/api/rpc`. Lend and faucet use `rpcFor("mainnet")`. |
| `queryClient` | The TanStack query client. |
| `turnkey()` | The latest `useTurnkey()` value. Only `auth`, `passkey` and `wallet` use it. |
| `onTurnkeyChange(listener)` | Fires when Turnkey state changes. |
| `identity` | The store that holds the login state. |

Adapter rules:

1. A factory runs once, when `ServicesProvider` builds the services. This also happens on the server. Do not touch `window`, `localStorage` or the network at creation.
2. Call the `ctx` getters at call time. Do not keep the result.
3. A live adapter parses every response with the schema of its contract. Use `parseResponse(schema, data, "GET /api/...")`.
4. A live adapter never returns invented data. When a source has no value, return `null`, an empty list or a `ServiceError`.
5. Sign every transaction through `ctx.signTransaction`. Never use `@turnkey/viem` `createAccount` with the parent org id.

## Identity

`useIdentity()` returns `status`, `activeAddress` and `accountKey`. The status is `loading`, `loggedOut`, `loggedIn` or `expired`.
With a live `auth` service, the provider derives it from Turnkey, the stored active wallet and a session marker. With a mock `auth` service, it reads `auth.getSession()` and `wallet.getActive()`.
After an identity change, the provider refreshes the user-bound queries.
A stored session marker with no Turnkey session means the session ended. The status is then `expired`.
Call `ctx.identity.markExplicitLogout()` before `logout()`, so a normal log out does not show "Your session ended."

## Hooks

UI calls hooks in `src/fusion/data/hooks/`. UI never calls `fetch`, a v1 hook or a service.
A read hook is a TanStack Query hook with a key from `keys.ts`. A stream hook mounts a `subscribe*` method and merges the pushed rows into the cache by id. It never replaces a list.
A write hook uses `usePlanRunner`.

| Hook | What it does |
|---|---|
| `usePlanRunner(build, options)` | Builds a plan from parameters, runs it, and returns `state`, `outcome`, `retry`, `abort`, `reset`. |
| `useSwapRun`, `useLendAction`, `useClaim`, `useWithdraw`, `usePlaceLimit`, `useCancelLimit` | Plan runners for each write. |
| `useSwapQuote(params \| null)` | Reads the quote. Pass `null` for an empty amount. `priceImpactSource` "estimate" means a signed gap to the market price. The gap can be negative and never blocks an order. |
| `useRecipientIsContract(address \| null)` | Reads `eth_getCode` of the Withdraw recipient through `useAdapterContext`. It is the one hook that reads the chain itself, so it runs in every mode. It has no retry. A failed read leaves `data` undefined. The key is `keys.portfolio.recipientIsContract(address, network)`. |

The hook names for every method are in the catalogue.

## Write steps

Every write is a `TxPlan`: an ordered list of steps. The service builds it and reads the allowance, the balance and the quote first, so it can leave out a step.

| Plan | Steps |
|---|---|
| swap | `wrap`? `approve`? `swap` `unwrap`? |
| lend | `approve`? then `supply`, `borrow`, `repay` or `withdraw`. The collateral switch is `collateral`. |
| faucet | `mint` |
| withdraw (wallet) | `transfer` |
| limit place | `approve`? then `place` |
| limit cancel | `cancel` |

A step has a status: `idle`, `waiting`, `signing`, `submitted`, `confirmed`, `failed` or `skipped`.
Call `runPlan(plan, { onUpdate, signal })`. It returns an outcome.

| Outcome | Meaning |
|---|---|
| `success` | Every step confirmed. It lists the transaction hashes and the outputs. |
| `failed` | A step failed. It holds the error, the fee spent, and `retryFrom`. |
| `rejected` | The user cancelled the passkey prompt, or the caller aborted before the broadcast. The step sent no transaction. |
| `pending` | No receipt after 5 minutes, an unclear broadcast answer, or an abort after the broadcast. The transaction can still confirm. It always holds the hash. |

The runner keeps these rules.

1. `sendTransaction` signs with Turnkey, sends with `eth_sendRawTransaction` and checks `receipt.status`. A reverted receipt fails the step.
2. After 60 seconds without a receipt, the state shows `slow: true`. The runner continues to wait.
3. `retry` runs from the failed step. Steps that are `confirmed` or `skipped` do not run again.
4. To get a new quote, build a new plan and call `retry({ params })`. The new plan reads the allowance again, so the `approve` step drops out.
5. The counter shows "1 of 3". It counts the steps that are not skipped. After a failure it stays on the failed step.
6. The UI locks its inputs while `isRunning` is `true`. It is `true` from the call of `start()`, so it also covers the build (balance, allowance and quote reads).
7. A plan belongs to one wallet: the wallet that is active when the plan starts. `chainStep()` pins it when it creates the step. If another wallet is active later, `sendTransaction` throws `unauthenticated` before it signs.
8. While a plan builds or runs, the running-plan store (`state/plans.ts`) is set. `wallet.setActive`, `wallet.create` and `settings.setNetwork` refuse with `unavailable`. The account menu, the account sheet and the Settings wallet list grey out the other wallets and New wallet. The page asks the browser to confirm before it reloads or closes.
9. Each wallet address sends one transaction at a time (`withSendLock`), so two plans never read the same nonce.
10. The code computes the hash with `keccak256(signed)` before the broadcast. A broadcast error is read like this. A node refusal (no gas, revert) fails the step, and a retry is safe. "Already known" counts as sent. For any other error the code looks for the hash with `eth_getTransactionByHash`. If the node has it, the step goes on. If it is not there and the error is a nonce conflict or a plain connection failure, the step fails. Otherwise the outcome is `pending` with the hash, and the UI never offers a retry that signs a new nonce.
11. `/api/rpc` does not send `eth_sendRawTransaction` to the fallback after the primary node timed out (the node may have it). The broadcast timeout is 15 seconds. `createProxyTransport` gives broadcast errors a code that viem does not retry.
12. `waitForReceipt` does not stop on rate limit errors. It polls slower until the hard timeout. It stops early only after more than 5 read errors in a row.
13. `reset()` marks the run as stale. A stale run does not write the state or unlock the inputs of the next run.

The owner answers `APPROVAL_MODE` and `NATIVE_OUT` change the steps. Both behaviours exist behind the constants in `lib/constants.ts`. Today `APPROVAL_MODE` is `exact` and `NATIVE_OUT` is `wmon`.

## States

| State | How to see it | Board |
|---|---|---|
| Lend, health factor at risk | Scenario `{"lend":"risk"}` | N-Lend-Risk |
| Lend, new user | Scenario `{"lend":"empty"}` | N-Lend-New |
| Markets loading | Scenario `{"market":"loading"}` | N-Markets-Loading |
| Order book, no book | Scenario `{"book":"nobook"}` | N-Trade-NoBook |
| Login, session ended | Modes `{"auth":"mock"}`, scenario `{"auth":"expired"}` | N-Account-Login-Expired |
| Swap fails at the swap step | Scenario `{"swap":"fail-at-swap"}` | G-Toasts |
| Limit order, partly filled | Scenario `{"limit":"partial"}` | N-Portfolio-Tables |
| Faucet, no gas | Scenario `{"faucet":"noGas"}` | G-Faucet |

## Backend integration

Follow these steps to move one service from mock to live.

1. Open `src/fusion/data/contracts/<svc>.ts`. Find the methods with the text "Endpoint needed". Each one holds the request and the response.
2. Build the endpoint. Return the response shape from the contract. Use a same-origin route under `src/app/api/`. The backend allows CORS for three origins only.
3. Protect every user-bound endpoint. Verify the Turnkey session JWT with `verifySessionJwtSignature` from `@turnkey/crypto`. Key the data by `organization_id`, not by a wallet address.
4. Write the live adapter in `src/fusion/data/live/<svc>.ts`. Call the route and parse the response with the zod schema of the contract.
5. Return `null` or an empty list when the source has no value. Do not copy a fixture into live code.
6. Map every failure to a `ServiceError` with a code from the contract. Add the code to the screen copy if the code is new.
7. For a write, build the plan with `makePlan` and send each transaction with `sendTransaction`. Put it in `live/<svc>.writes.ts` when the service has one.
8. Set the mode. For one build, set `NEXT_PUBLIC_FUSION_DATA="limit=live"`. For the default, change `DEFAULT_MODES` in `registry.ts`.
9. Test with the mock scenarios next to the live mode. Both modes must show the same board states.
10. Update the row of the service in `design-v2/build/ctx/SERVICE-CATALOGUE.md` and in the table "Services" above.

To move `limit` and `alerts` to production, also remove the `off` default for a production build in `DEFAULT_MODES`.

## Rules

1. Amounts and prices are decimal strings. Use `bigint` only at the chain edge, inside adapters.
2. A value that the source cannot give is `null`. The screen can omit the value or show a dash or an unavailable message.
3. Live mode never shows invented data. Fixtures exist only in mock mode.
4. Lend and the faucet run on chain 143 whatever the network chip says.
5. The watchlist and the alerts belong to the account (the Main wallet key), not to the active wallet.
6. There is no confirm step for a trade, a swap or an action in Lend. The Withdraw review step is the only exception.
7. Every write uses `ctx.signTransaction` and `eth_sendRawTransaction` through `/api/rpc`. The code checks `receipt.status`. The signer is the wallet of the plan.
8. The code never brings back a Turnkey server action or a route that uses the parent organization API key.

## Open items

1. The owner answered three questions on 2026-10-08. The answer is "nothing yet" for two of them, so the constants keep today's behaviour.
   `APPROVAL_MODE` is `exact`. `NATIVE_OUT` is `wmon`. `NETWORK_FEATURES.testnet` sets swap, lend and faucet to `false`. The owner builds no Testnet contract.
2. The faucet tab shows on both networks (BUILD-CONTEXT section 3). `NETWORK_FEATURES.testnet.faucet` is `false`, because claims always run on chain 143. The owner must confirm this.
3. The `limit` and `alerts` services have no backend. Every live method is an endpoint to build.
4. The `market` service has no source for the sparkline and the token safety rows. The `book` service reads recent trades from `/api/pairs/[pairAddress]/trades`, which gives no side. The Token safety block stays hidden.
5. The `portfolio` service has no source for the net worth history and the order history.
6. The Turnkey adapters cannot run on a local machine, because the local environment holds dummy Turnkey values. Test them with a sandbox organization.
7. The mock adapters are all imported in `ServicesProvider.tsx`. They stay in the production bundle. Load them on demand if the bundle size matters.
8. The `settings` service owns slippage, presets and the quick buy amount. The files in `src/fusion/state/` must read them through the hooks and keep no copy.
9. Some limit order copy still uses `[min]` and `[max]` when a size limit has no value. Some transaction cells show `[0x…]` without a hash. Trade uses a short contract address when it has no token symbol.

## Checks

Run the type check for the data layer.

```
pnpm exec tsc --noEmit -p . --tsBuildInfoFile /tmp/claude-501/tsc-data.tsbuildinfo 2>&1 | grep -E "src/fusion/(data|lib)"
```

Run the STE check.

```
python3 docs/tools/ste_check.py -v docs/frontend/03-data-layer.md
```

Compare `RESERVE_PARAMS` with `LENDING_RESERVES`. The script prints `OK` for each reserve.

```
node -e '
const fs=require("fs");
const cfg=fs.readFileSync("src/config/lending.ts","utf8"), c=fs.readFileSync("src/fusion/lib/constants.ts","utf8");
for (const b of cfg.split(/\n  \{\n    symbol:/).slice(1)) {
  const sym=/^\s*"([^"]+)"/.exec(b)[1], n=k=>Number(new RegExp(k+":\\s*(\\d+)").exec(b)[1]);
  const m=new RegExp(sym+":\\s*\\{\\s*ltv:\\s*(\\d+),\\s*liquidationThreshold:\\s*(\\d+),\\s*liquidationBonus:\\s*(\\d+)").exec(c);
  const ok=m&&+m[1]===n("ltv")/100&&+m[2]===n("liquidationThreshold")/100&&+m[3]===(n("liquidationBonus")-10000)/100;
  console.log(ok?"OK ":"BAD",sym);
}'
```

## New terms

- **service**: one group of data methods, for example `market`. It has a contract, a live adapter and a mock adapter.
- **contract**: the file that holds the zod schemas, the types and the interface of one service.
- **adapter**: the code that implements a contract. A live adapter calls a real source. A mock adapter returns fixtures.
- **mode**: `live`, `mock` or `off` for one service.
- **scenario**: one state of a mock service, for example `risk`.
- **plan**: an ordered list of steps for one write.
- **step**: one transaction of a plan, for example `approve`.
