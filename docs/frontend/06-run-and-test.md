# 06. Run and test

This file shows how to run the Fusion app, how to see every board state with mock data, and how to check your work. It also lists what cannot run on a developer machine. The main reader is a developer who builds or reviews a section.
Linear ticket: STE-80.

## Routes

None. Two route groups help development: the four `/dev/*` pages and the version 1 pages under `/v1`.

| Route | What it shows | Production build |
|---|---|---|
| `/dev/kit` | Every primitive in every state (`src/app/(fusion)/dev/kit/page.tsx`) | Returns 404 |
| `/dev/data` | A probe that calls the data hooks (`dev/data/probe.tsx`) | Returns 404 |
| `/dev/ticket` | The order ticket in every state. Query: `layout`, `mode`, `base`, `quote`, `toast`. | Returns 404 |
| `/dev/limit` | The limit tables, the order funds card and the limit toasts in every state | Returns 404 |
| `/v1/market`, `/v1/spot`, `/v1/portfolio` | The old pages, for a side by side check | The `/v1` layout calls `notFound()` |

## Run the app

1. Install the packages with `pnpm install`.
2. Create `.env.local` from `.env.example`. Ask the main developer for the values. Never commit the file.
3. Run `pnpm dev`. The app opens at `http://localhost:3000`.
4. Open `/markets`. The root `/` redirects there.

The dev server restarts by itself when `next.config.js` changes. Other changes reload through hot reload.
A production build uses `pnpm build`. It runs Next with the webpack flag. Production ignores the local mode and scenario keys, but reads `NEXT_PUBLIC_FUSION_DATA`. The build needs `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`, because `/api/web-push/sendlocal` reads them when Next collects the page data. With empty keys the build stops at that route. `npx web-push generate-vapid-keys` makes a pair for a test build.

## Data modes

Every service has a mode: `live`, `mock` or `off`. The registry in `src/fusion/data/registry.ts` picks it. The defaults, the build time override and the faucet flag are in 03-data-layer.md.
In development, two keys in `localStorage` override the modes and pick the mock scenarios. A production build never reads them.

| Key | Value | Effect |
|---|---|---|
| `fusion:data` | JSON, for example `{"*":"mock"}` | Sets the mode of each service. The key `*` sets all of them. A named key wins. |
| `fusion:scenario` | JSON, for example `{"auth":"loggedIn"}` | Picks the mock scenario of a service. Join a data scenario and a transaction scenario with `+`. |

Both keys are read once, when the page loads. Reload the page after a change.

### Examples
Put these lines in the browser console, then reload.

```js
// Every service on mock data, logged in as the board user "zee"
localStorage.setItem("fusion:data", JSON.stringify({ "*": "mock" }))
localStorage.setItem("fusion:scenario", JSON.stringify({ auth: "loggedIn" }))

// Only the session on mock data. The market data stays live.
localStorage.setItem("fusion:data", JSON.stringify({ auth: "mock" }))
localStorage.setItem("fusion:scenario", JSON.stringify({ auth: "loggedIn" }))

// A session that ended. The login overlay opens with "Your session ended."
localStorage.setItem("fusion:scenario", JSON.stringify({ auth: "expired" }))

// The connection is offline: the status bar and the mobile pill show "Offline. Prices paused."
localStorage.setItem("fusion:scenario", JSON.stringify({ auth: "loggedIn", system: "offline" }))

// The install dialog and the update card
localStorage.setItem("fusion:scenario", JSON.stringify({ system: "pwa+update" }))

// Clear both keys
localStorage.removeItem("fusion:data"); localStorage.removeItem("fusion:scenario")
```

The scenarios of each service are in `design-v2/build/ctx/SERVICE-CATALOGUE.md`. These are the ones the shell needs.

| Service | Scenario | What the shell shows |
|---|---|---|
| `auth` | `default`, `loggedOut` | The logged-out top bar with "Log in" |
| `auth` | `loggedIn` | The account pill and the Wallets list for "zee" |
| `auth` | `expired` | The "Welcome back" overlay over the page |
| `auth` | `loading` | Placeholders in the top bar |
| `system` | `reconnecting` | "Reconnecting" in the status bar and in the mobile pill |
| `system` | `offline` | "Offline. Prices paused." and "Reconnect". The ticker goes grey. |
| `system` | `pwa`, `update` | The install dialog and the update card |
| `market` | `default`, `loading`, `error` | The footer ticker |

The environment variable `NEXT_PUBLIC_FUSION_DATA` does the same as `fusion:data` at build time, for example `NEXT_PUBLIC_FUSION_DATA="limit=live,alerts=mock"`. Set `NEXT_PUBLIC_FAUCET_ENABLED=false` to hide the Faucet tab, `/faucet` and every "Get test tokens" button. Lend still shows "Test tokens" and drops the "Get more" link.

### Open an overlay without a user action
In development, add `?__overlay=<name>` to a URL. The shell opens the overlay when the page loads. Add `&__props=<json>` for props.

```
/markets?__overlay=search
/markets?__overlay=login&__props={"expired":true}
```

## Screenshot tools

Both tools use Playwright from `/Users/zee/dev/multi-store-hub/node_modules/playwright`. They connect to the shared headless Chrome at `http://127.0.0.1:9333` when it runs. If it does not run, they start their own Chrome.

| Tool | Use |
|---|---|
| `design-v2/build/tools/shot_route.cjs` | Shoot a route of the app that runs on port 3000 |
| `design-v2/tools/fit/audit_fit.cjs` | Shoot a board from `design-v2/project` |

### Shoot a route
```
node design-v2/build/tools/shot_route.cjs design-v2/build/shots/<label> "/markets@1440x900" "/markets@390x844"
```
Each argument is `path@WIDTHxHEIGHT`. Add `#<json>` for options.

| Option | Meaning |
|---|---|
| `ls` | An object of `localStorage` entries to set before the page loads |
| `click` | A list of CSS selectors to select in order after the page loads |
| `wait` | Extra milliseconds to wait. The default is 800. |
| `waitFor` | A CSS selector to wait for before the shot. The limit is 60 seconds. |
| `name` | The output file name |

```
node design-v2/build/tools/shot_route.cjs design-v2/build/shots/shell '/markets@1440x900#{"name":"menu","ls":{"fusion:data":"{\"*\":\"mock\"}","fusion:scenario":"{\"auth\":\"loggedIn\"}"},"click":["[aria-label^=\"Account 0x\"]"]}'
```
The tool saves two PNG files for each route. It reports the page scroll, the elements beyond the viewport, the console errors, the page errors and the failed requests. Set `FUSION_BASE` to use another host than `http://localhost:3000`. A line `FITS` means the page fits the viewport. Read the PNG files with the image viewer and compare them with the board.

### Shoot a board
```
node design-v2/tools/fit/audit_fit.cjs <outDir> "<abs path>/design-v2/project/F-Markets.dc.html@1440x900"
```
The tool writes a preview file next to the PNG. Use an output folder whose path has no space, for example a folder under `/tmp/claude-501/`. The repo folder name ends with a space and the browser cannot open a preview file in it.

## Checks

| Check | Command |
|---|---|
| Types | `timeout 600 pnpm exec tsc --noEmit -p . --tsBuildInfoFile /tmp/claude-501/tsc-docs.tsbuildinfo` |
| Routes | `curl -sI http://localhost:3000/markets` for each route in 01-architecture.md |
| Redirects | `curl -sI "http://localhost:3000/spot?address=0x3bd359C1119dA7Da1D913D1C4D2B7c461115433A"` and read the `location` header |
| Docs | `python3 docs/tools/ste_check.py -v docs/frontend/<file>.md` must report 100%. |

Check these things on every page, at 1440 x 900, 1280 x 800 and 390 x 844.
- The page does not scroll. `shot_route.cjs` reports `scroll=WIDTHxHEIGHT` equal to the viewport.
- The console has no error, apart from the Turnkey lines in the next section.
- Check the top bar and status bar on desktop. On mobile, check that the tab bar floats and that only the selected tab shows a label.
- The page works logged out and logged in.

## What cannot run locally

The `.env.local` file has dummy Turnkey values. These parts need the real organization.

| Part | What happens locally | How to see it |
|---|---|---|
| Log in with Google, Apple, an email code or a passkey | The Turnkey client never finishes its start. After 10 seconds the app treats the user as logged out. | Use the `auth` mock with the scenarios in `design-v2/build/ctx/SERVICE-CATALOGUE.md` |
| Sign a transaction | There is no session, so no key signs | Use the mock write plans |
| Export and Import wallet | The secure frames at `export.turnkey.com` and `import.turnkey.com` need a real session | Use the `wallet` mock |
| OAuth redirect | The team must register the redirect URI in Google Cloud and in the Apple Developer console | Test on the deployed domain |
| Service worker | It registers in a production build only | Run `pnpm build` and `pnpm start`, then open the app |
| Monad RPC on `http://localhost:3100` | Browser requests to `POST /api/rpc` get 403 for this origin. | Use `http://localhost:3000` or `http://localhost:3001`. `src/proxy.ts` allows those two localhost origins in development. |

The console shows a failed request to `authproxy.turnkey.com/v1/wallet_kit_config` with a CORS error. The dummy values cause it.
The market WebSocket at `wss://api.gwei.exchange/ws` works from a developer machine.

## Rules
- Several agents use this machine. Open one browser at a time and use `timeout` on long commands. Never close the shared Chrome.
- Never read, print or edit a `.env` file in a script or a doc.
- Do not restart the dev server to test a change. Hot reload handles it.
- A production build ignores `fusion:data` and `fusion:scenario`. Lend uses live data by default.
- Put screenshots in `design-v2/build/shots/<label>/`.

## Open items
- The Next.js indicator and the React Query button cover the lower corners in screenshots. Hide them with a dev only flag.
- The Fusion mock scenarios do not cover the Turnkey secure frames. Test them on a deployed preview.
