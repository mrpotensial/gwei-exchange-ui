# Glossary (approved terms)

Use these terms with these meanings only. If you need a term that is not here, use it the same way every time
and list it at the end of your section file under "New terms".

## Design terms
- **board**: one screen design on the canvas, one `.dc.html` file.
- **desktop board**: 1440 x 900. **mobile board**: 390 x 844. **component board**: any other size.
- **state**: one version of a board. **state key**: the name and value that select a state, written
  `key: value`, for example `step: code`.
- **visible copy**: a board that shows one state by default so the state shows on the canvas without play.
- **top bar**: the desktop header (logo, Trade, Markets, Lend, Portfolio, Faucet, search, network chip, settings,
  Deposit, account pill). **tab bar**: the pill that floats above the page on mobile. Only the selected tab shows its label.
- **primary button**: the one amber (#FFAB00) button in a view. **secondary button**: a grey button.
- **chip**: a small rounded button or label. **pill**: a status label inside a row.
- **page surface**: the `--ground` fill. **card**: one filled area on the page that uses `--panel`.
- **table header bar**: the rounded strip that holds the column names of a table.
- **dialog**: a centred desktop window over a dimmed page. **sheet**: a mobile panel that comes up from the bottom.
- **popover**: a small panel attached to a control. **toast**: a short message at the top of the screen.
- **placeholder**: temporary text in a field or where the app has no value. An empty Trade amount field shows "0".

## Product terms
- **account**: the user's Gwei login. **wallet**: an on-chain address in the account, with its balances.
  An account can have more than one wallet: the main wallet, **sub wallets** that the user creates with
  "New wallet", and imported wallets. The **active wallet** is the one the app uses. Settings selects it.
- **net worth**: the USD value of the wallet. **Watchlist**: the user's saved tokens (never "Favourites").
- **token**, **pair** (for example WMON / USDC), **price**, **24h change**.
- **market order**: a buy or sell at the current price. **limit order**: a buy or sell at a price the user sets.
- **order book**, **depth**, **trades** (recent fills), **quick buy** (buy from Markets with a preset MON amount).
- **Lite** and **Pro**: the two Trade views.
- **slippage**: the price movement the user accepts. **network fee**: the MON cost of a transaction.
- **Deposit**: move funds into the wallet. **Withdraw** (wallet): move funds out to another wallet or an exchange.
- **supply**, **borrow**, **repay**, **withdraw** (lend: take supplied tokens back), **collateral**.
- **health factor**: collateral value at the liquidation threshold divided by debt. Liquidation below 1.00.
  Colours: No debt white, 2.00 and up green "Safe", 1.20 to 1.99 yellow "Caution", below 1.20 red "At risk",
  below 1.00 "Can be liquidated".
- **liquidation**: another user repays part of the debt and takes collateral plus a bonus.
- **test tokens**: tWMON2, tUSDC2, tUSDT, tDAI, tWBTC, tWETH. They have no value. They are on Monad Mainnet.
- **faucet**: the page that gives test tokens. **price alert**: a message when a price goes above or below a value.
- **passkey**: a device login (Face ID, Touch ID, security key). **session**: the time the user stays logged in.
- **Mainnet** and **Testnet**: the two Monad networks.

## Terms the sections added (merged, one meaning each)
- **order ticket**: the Buy and Sell form: side, order type, amounts, details and the primary button. Desktop Pro
  shows it at the right; mobile shows it in the Trade section. (Not "order panel".)
- **swap card**: the Lite view form, with a flip button.
- **price box**: the Limit part of the order ticket that holds your rate, for example "Buy WMON at 0.034336 USDC per WMON".
- **quick price**: one of the Market, −1%, −5% and −10% buttons of the price box (+ for Sell).
- **pool** (Limit): the limit market of two tokens. With no pool, the ticket cannot place a limit order for that pair.
- **quote**: the rate, price impact, minimum received and route from the router. It refreshes every 10 s.
- **price impact**: how much the order moves the price. **route**: the pools that fill a market order, with the
  split in percent, for example Capricorn 60% and Uniswap V3 40%.
- **wrap** and **unwrap**: change MON to WMON or WMON to MON at 1:1. **approve**: the transaction that lets the
  router spend a token.
- **progress block**: the step list that replaces the primary button while an order submits.
- **order funds**: tokens that an open limit order holds ("in orders"). A fill or a cancel returns them to the
  wallet at once (Gwei limit order service, to build; Kuru is not used).
- **success toast**, **progress toast**, **error toast**: the three toast kinds.
- **account tables**: the Balances, Lending, Open orders and History tables under the chart. History requires mock `portfolio` data.
- **depth chart**: the chart of total bids and asks at each price. **tick size**: the price step between order
  book rows. **mid price**: the price between the best bid and the best ask.
- **badge**: the "Verified", "Known" or "Unknown" label on a token row.
- **status bar**: the desktop bar at the bottom of the page: connection status, the footer ticker and social links.
  **footer ticker**: the line of up to 15 eligible tokens by 24h volume. **hover card**: the card over a ticker token.
- **skeleton**: a grey block that holds the place of a value while data loads. A **skeleton row** is a skeleton
  in a list row.
- **status line**: one line of text that tells the user the state of a list or form: progress, result, block or hint.
- **quick buy amount**: the MON amount that each quick buy spends. Default 0.5 MON.
- **star**: the Watchlist icon. On a mobile Markets row, an amber star marks a saved token. The star on mobile Trade adds or removes a token.
- **row actions sheet**: the sheet that opens after a hold on a mobile Markets row. It has Watchlist and Trade actions. Eligible tokens also have a quick buy action.
- **market** (lend): one reserve in the pool for one token, for example the tWMON2 market.
- **utilization**: borrowed value divided by supplied value in a market. **Max LTV**: the part of the collateral
  value that the user can borrow. **liquidation threshold**: the collateral share that the health factor uses
  (the boards label it "Liquidation" or "Liquidation LTV").
- **action form**: the Supply, Withdraw, Borrow and Repay form; on mobile it is in a sheet. **amount well**: the
  box in a form with the amount field and the balance label.
- **saved account**: an account that the device remembers. **return layout**: the login view for a device with
  saved accounts ("Welcome back"). **setup**: the steps that create a new account and its wallet.
- **linked account**: a sign-in method (Google, Apple or Email) on the account.
- **preset**: a saved set of slippage, priority, bribe and fee values in Trading presets. The screens call them Preset 1, Preset 2 and Preset 3. **bribe** and
  **priority**: preset values that make a trade land sooner.
- **gate**: a centred block on a logged-out page with a title, one line and "Log in or sign up".
- **update card**: the card that shows "Update available".
- **system notification**: a message from macOS or iOS outside the browser. **Web Push**: the browser standard
  that sends it from the server. **Home Screen app**: Gwei added to the iPhone Home Screen from Safari.
- **explorer**: the Monad block explorer page for a transaction or address.
- **card caption** and **crop**: on catalogue boards, the title under a card and the part of a screen it shows.
- **end-to-end PR**: the pull request that connects the v2 designs to real data. **gas wallet**: the Turnkey
  wallet in today's app that sent 0.01 MON to user wallets. The security fix removes the code that used it.

## Code terms (frontend docs)
- **route**: a URL path of the app, for example `/lend`. A **route file** is the `page.tsx` for that path.
- **component**: a React function that returns UI. **primitive**: a small shared component in `src/fusion/ui`.
- **shell**: the parts that every page shares: top bar, tab bar, status bar, toasts, account menu.
- **service**: one area of data and actions, for example `lend`. Each service has a **contract**: the types, the
  zod schemas and the methods.
- **adapter**: the code that does the work for a service. A **live adapter** calls a real source. A **mock
  adapter** returns fixture data.
- **mode**: `live`, `mock` or `off` for one service. `off` hides the feature.
- **scenario**: a named set of mock data that shows one state, for example `{"lend":"risk"}`.
- **fixture**: example data that a mock adapter returns.
- **hook**: a React function whose name starts with `use`. Data hooks live in `src/fusion/data/hooks`.
- **store**: a zustand store in `src/fusion/state` that holds app state on the device.
- **endpoint**: an HTTP path that returns data, for example `GET /api/lending`. **upstream**: the server that an
  endpoint calls, for example api.gwei.exchange.
- **session key**: the key that signs trades without a prompt. **smart account**: the on-chain account that the
  session key controls.
- **flag**: an environment variable that turns a feature on or off, for example `NEXT_PUBLIC_FAUCET_ENABLED`.
- **proxy**: a same-origin route in `src/app/api` that forwards a call to the backend. The browser cannot call the backend directly, because the backend sends CORS headers for three production origins only.
- **device store**: values that the app keeps in the browser of the user, in `localStorage`. Examples: the wallet names, the last pair and the device Watchlist.
- **plan**: an ordered list of steps for one write, for example `approve` and then `swap`. A **step** is one transaction of a plan. An **outcome** is the end of a plan: `success`, `failed`, `rejected` or `pending`.
- **kit**: the set of primitives in `src/fusion/ui`. The **gallery** is the `/dev/kit` page that shows them. A **layer class** (`layerClass`) is the class that a portaled surface needs, so it gets the tokens and the fonts.
- **dev page**: a route under `/dev` that shows one part of the app in every state. It returns 404 in a production build. The four dev pages are `/dev/kit`, `/dev/data`, `/dev/ticket` and `/dev/limit`.
- **hold**: a part of the `system` scenario (`hold-logout`, `hold-network`, `hold-wallets`) that keeps a short board state on screen in development.
- **example data chip**: the "Example data" label on a view that shows mock numbers. Live mode never shows it.
- **session marker**: the record in the browser that a session existed. It makes "Welcome back" show after a session ended.
- **secure frame**: the Turnkey iframe that shows or takes a seed phrase or a private key. The code never reads the secret.
- **session ended dialog**: the "Welcome back" overlay with the line "Your session ended." and one account card.
- **stale banner**: the bar over the Markets table that gives the age of the prices after a refresh fails. It has a "Retry" control.
- **unknown token**: a token that no source knows. Trade uses the short contract address in place of its symbol.
- **catalogue card**: one state card of T-OrderStates, N-Order-States-More or N-Order-States-Mobile. The check script `derive.check.ts` runs each card.
- **ticket lock**: the state of the order ticket while an order submits. The wells and the switches ignore input. `useTicketLocked()` gives it to the Trade page.
- **pressure bars**: the bars in the Recent trades list that compare buys and sells. They show only when the trades carry a side.
- **action bar**: the two buttons "Supply" and "Borrow" above the mobile tab bar on the Lend detail page. **Action circle**: a round Deposit or Withdraw button of the mobile Portfolio page.
- **draft**: the Withdraw details that the toast "Retry" button keeps for the dialog.
- **alert panel**: the form that creates a price alert. It shows in a popover on desktop and in a sheet on mobile.
- **section screen**: one mobile screen of Settings, at `/settings/[section]`.
- **splash**: the first screen, with the two blobs and the "gwei" wordmark, until the app is ready.
