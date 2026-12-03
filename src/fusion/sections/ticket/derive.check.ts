/**
 * Check script for `deriveTicketState()`. Each case is one card of T-OrderStates, N-Order-States-More or N-Order-States-Mobile.
 * Run it from the repo root:
 *   rm -rf /tmp/claude-501/ticket/check && pnpm exec tsc src/fusion/sections/ticket/derive.check.ts --outDir /tmp/claude-501/ticket/check \
 *     --module commonjs --target es2020 --moduleResolution node --skipLibCheck --strict && node /tmp/claude-501/ticket/check/sections/ticket/derive.check.js
 * It prints one line for each case and exits with code 1 when a case fails.
 */
import { estimateImpactBps } from "../../data/live/swap.math"
import { fmtOut } from "./fmt"
import { deriveTicketState, type DeriveInput, type TicketKind } from "./derive"

const READY: DeriveInput = {
  variant: "pro-market",
  side: "buy",
  layout: "desktop",
  crashed: false,
  submitting: false,
  loggedIn: true,
  balancesLoaded: true,
  paySymbol: "USDC",
  receiveSymbol: "WMON",
  payIsNative: false,
  amount: "100",
  payBalance: "312.40",
  monBalance: "2480",
  feeMon: "0.0021",
  pairKind: "swap",
  quote: { status: "ready", amountOut: "2903.7", priceImpactBps: 0, priceImpactSource: "quote" },
  maxImpactBps: 500,
  needsApproval: false,
}

const LIMIT: DeriveInput = {
  ...READY,
  variant: "pro-limit",
  limit: { market: "ready", rate: "0.033", minSize: "1", size: "3030.30", cross: "none" },
}

/** The live adapter's estimate on the on-chain path (route impact "unknown"): 100 WMON at $0.020914 for 66.78 JOE at $0.027397. */
const JOE_ESTIMATE = estimateImpactBps("100", "0.020914", "66.78", "0.027397")

interface Case {
  card: string
  input: DeriveInput
  kind: TicketKind
  label: string
  enabled: boolean
  extra?: (s: ReturnType<typeof deriveTicketState>) => string | null
}

const cases: Case[] = [
  { card: "T-OrderStates: Ready to buy", input: READY, kind: "ready", label: "Buy 2,903.70 WMON", enabled: true },
  { card: "T-OrderStates: Enter amount", input: { ...READY, amount: "" }, kind: "enterAmount", label: "Enter amount", enabled: false, extra: (s) => (s.details === "none" ? null : "details must be none") },
  { card: "T-OrderStates: Getting quote", input: { ...READY, quote: { status: "loading", amountOut: null, priceImpactBps: null, priceImpactSource: null } }, kind: "quoting", label: "Getting quote", enabled: false, extra: (s) => (s.details === "skeleton" && s.busy ? null : "skeleton and spinner") },
  { card: "T-OrderStates: Insufficient USDC", input: { ...READY, amount: "500" }, kind: "insufficient", label: "Insufficient USDC", enabled: false, extra: (s) => (s.need === "187.6" ? null : `need ${s.need}`) },
  { card: "T-OrderStates: No route found", input: { ...READY, quote: { status: "noRoute", amountOut: null, priceImpactBps: null, priceImpactSource: null } }, kind: "noRoute", label: "No route found", enabled: false, extra: (s) => (s.hint === "Try a smaller amount or another pair." ? null : "hint") },
  { card: "T-OrderStates: High price impact", input: { ...READY, amount: "140", quote: { status: "ready", amountOut: "3949.68", priceImpactBps: 284, priceImpactSource: "quote" } }, kind: "highImpact", label: "Buy 3,949.68 WMON", enabled: true, extra: (s) => (s.impact === "warn" ? null : "impact warn") },
  { card: "T-OrderStates: Above max price impact", input: { ...READY, amount: "300", quote: { status: "ready", amountOut: "8153.6", priceImpactBps: 640, priceImpactSource: "quote" } }, kind: "overMaxImpact", label: "Price impact above 5% max", enabled: false, extra: (s) => (s.impact === "block" ? null : "impact block") },
  { card: "T-OrderStates: Approval needed", input: { ...READY, needsApproval: true }, kind: "needsApproval", label: "Approve and buy 2,903.70 WMON", enabled: true },
  { card: "T-OrderStates: Submitting, 2 steps", input: { ...READY, submitting: true }, kind: "submitting", label: "Submitting", enabled: false },
  { card: "T-OrderStates: Wrap MON to WMON", input: { ...READY, paySymbol: "MON", payIsNative: true, payBalance: "2480", pairKind: "wrap", quote: { status: "ready", amountOut: "100", priceImpactBps: 0, priceImpactSource: "quote" } }, kind: "wrap", label: "Wrap 100.00 MON", enabled: true, extra: (s) => (s.details === "wrap" ? null : "details wrap") },
  { card: "T-OrderStates: Limit finding market", input: { ...LIMIT, limit: { ...LIMIT.limit!, market: "loading" } }, kind: "limitFindingMarket", label: "Finding market", enabled: false },
  { card: "T-OrderStates: Limit below minimum size", input: { ...LIMIT, amount: "1", limit: { ...LIMIT.limit!, size: "30.30", minSize: "50" } }, kind: "limitBelowMin", label: "Below minimum size", enabled: false },
  { card: "More: Not enough MON for fees", input: { ...READY, monBalance: "0", feeMon: "0.0042" }, kind: "noMonFee", label: "Not enough MON for fees", enabled: false, extra: (s) => (s.noMon && s.details === "fee" ? null : "noMon and fee details") },
  { card: "More: Max on MON keeps gas (Lite)", input: { ...READY, variant: "lite", paySymbol: "MON", payIsNative: true, payBalance: "2480", amount: "2479.99", receiveSymbol: "USDC", quote: { status: "ready", amountOut: "84.9", priceImpactBps: 0, priceImpactSource: "quote" } }, kind: "ready", label: "Swap 2,479.99 MON", enabled: true },
  { card: "Native pay: amount plus fee above the MON balance", input: { ...READY, paySymbol: "MON", payIsNative: true, payBalance: "2480", monBalance: "2480", amount: "2479.999", feeMon: "0.0042" }, kind: "noMonFee", label: "Not enough MON for fees", enabled: false, extra: (s) => (s.noMon && s.monHave === "2,480.00" ? null : `noMon ${s.noMon} monHave ${s.monHave}`) },
  { card: "Native pay: amount plus fee fits", input: { ...READY, paySymbol: "MON", payIsNative: true, payBalance: "2480", monBalance: "2480", amount: "2479.99", feeMon: "0.0042" }, kind: "ready", label: "Buy 2,903.70 WMON", enabled: true },
  { card: "Native pay: amount above the balance stays Insufficient", input: { ...READY, paySymbol: "MON", payIsNative: true, payBalance: "2480", monBalance: "2480", amount: "2481", feeMon: "0.0042" }, kind: "insufficient", label: "Insufficient MON", enabled: false },
  { card: "More: Unwrap WMON to MON", input: { ...READY, side: "sell", paySymbol: "WMON", receiveSymbol: "MON", amount: "1000", payBalance: "2903.70", pairKind: "unwrap", quote: { status: "ready", amountOut: "1000", priceImpactBps: 0, priceImpactSource: "quote" } }, kind: "unwrap", label: "Unwrap 1,000.00 WMON", enabled: true },
  { card: "More: Loading balances", input: { ...READY, balancesLoaded: false, amount: "" }, kind: "loadingBalances", label: "Loading balances", enabled: false },
  { card: "N-Trade-Loading: pair loading beats balances", input: { ...READY, pairLoading: true, balancesLoaded: false, amount: "" }, kind: "loadingPair", label: "Loading", enabled: false, extra: (s) => (s.busy ? "no spinner" : null) },
  { card: "N-Trade-Loading: Lite pair loading", input: { ...READY, variant: "lite", pairLoading: true, amount: "" }, kind: "loadingPair", label: "Loading", enabled: false },
  { card: "N-Trade-Loading: logged out keeps Log in", input: { ...READY, loggedIn: false, pairLoading: true }, kind: "loggedOut", label: "Log in to trade", enabled: true },
  { card: "More: Limit unavailable", input: { ...LIMIT, limit: { ...LIMIT.limit!, market: "unavailable" } }, kind: "limitUnavailable", label: "Use Market", enabled: true, extra: (s) => (s.action === "useMarket" ? null : "action useMarket") },
  { card: "More: Limit enter rate", input: { ...LIMIT, limit: { ...LIMIT.limit!, rate: "" } }, kind: "limitEnterRate", label: "Enter rate", enabled: false },
  { card: "More: Limit Sell above market", input: { ...LIMIT, side: "sell", paySymbol: "WMON", receiveSymbol: "USDC", amount: "1000", payBalance: "2903.70", limit: { ...LIMIT.limit!, rate: "0.0357", size: "1000" } }, kind: "limitReady", label: "Place limit order", enabled: true, extra: (s) => (s.receiveLabel === "You receive when filled" ? null : "label") },
  { card: "More: Limit crosses, Buy", input: { ...LIMIT, limit: { ...LIMIT.limit!, rate: "0.034361", cross: "buyNow" } }, kind: "limitReady", label: "Place limit order", enabled: true, extra: (s) => (s.receiveLabel === "You receive" ? null : "label You receive") },
  { card: "More: Limit crosses, Sell", input: { ...LIMIT, side: "sell", paySymbol: "WMON", amount: "1000", payBalance: "2903.70", limit: { ...LIMIT.limit!, rate: "0.034311", cross: "sellNow", size: "1000" } }, kind: "limitReady", label: "Place limit order", enabled: true },
  { card: "More: Limit insufficient USDC", input: { ...LIMIT, amount: "500" }, kind: "insufficient", label: "Insufficient USDC", enabled: false },
  { card: "More: Limit not enough MON", input: { ...LIMIT, monBalance: "0" }, kind: "noMonFee", label: "Not enough MON for fees", enabled: false },
  { card: "More: Order form crash", input: { ...READY, crashed: true }, kind: "crash", label: "Try again", enabled: true, extra: (s) => (s.secondary === "reload" ? null : "Reload page") },
  { card: "Mobile Lite: Insufficient MON", input: { ...READY, variant: "lite", layout: "mobile", paySymbol: "MON", payIsNative: true, payBalance: "2480", amount: "3000", receiveSymbol: "USDC" }, kind: "insufficient", label: "Insufficient MON", enabled: false, extra: (s) => (s.need === "520" ? null : `need ${s.need}`) },
  { card: "Mobile Lite: No route found", input: { ...READY, variant: "lite", quote: { status: "noRoute", amountOut: null, priceImpactBps: null, priceImpactSource: null } }, kind: "noRoute", label: "No route found", enabled: false },
  { card: "Mobile Lite: Above max price impact", input: { ...READY, variant: "lite", paySymbol: "USDC", amount: "300", quote: { status: "ready", amountOut: "8153.6", priceImpactBps: 640, priceImpactSource: "quote" } }, kind: "overMaxImpact", label: "Price impact above 5% max", enabled: false },
  { card: "Pro sell: ready", input: { ...READY, side: "sell", paySymbol: "WMON", receiveSymbol: "USDC", amount: "1000", payBalance: "2903.70", quote: { status: "ready", amountOut: "34.23", priceImpactBps: 0, priceImpactSource: "quote" } }, kind: "ready", label: "Sell 1,000 WMON", enabled: true },
  { card: "Lite: ready (USDC)", input: { ...READY, variant: "lite", receiveSymbol: "WMON" }, kind: "ready", label: "Swap 100 USDC", enabled: true },
  { card: "Lite: approval needed (not drawn, derived)", input: { ...READY, variant: "lite", needsApproval: true }, kind: "needsApproval", label: "Approve and swap 100 USDC", enabled: true },
  { card: "Estimate above the max warns, stays enabled", input: { ...READY, paySymbol: "WMON", receiveSymbol: "JOE", payBalance: "1000", quote: { status: "ready", amountOut: "66.78", priceImpactBps: JOE_ESTIMATE, priceImpactSource: "estimate" } }, kind: "ready", label: "Buy 66.78 JOE", enabled: true, extra: (s) => (s.impact === "gap" ? null : `impact ${s.impact} (want gap)`) },
  { card: "Estimate at the max is a plain row", input: { ...READY, quote: { status: "ready", amountOut: "2903.7", priceImpactBps: 500, priceImpactSource: "estimate" } }, kind: "ready", label: "Buy 2,903.70 WMON", enabled: true, extra: (s) => (s.impact === "none" ? null : `impact ${s.impact} (want none)`) },
  { card: "Route impact above the max blocks", input: { ...READY, paySymbol: "WMON", receiveSymbol: "JOE", payBalance: "1000", quote: { status: "ready", amountOut: "66.78", priceImpactBps: JOE_ESTIMATE, priceImpactSource: "quote" } }, kind: "overMaxImpact", label: "Price impact above 5% max", enabled: false, extra: (s) => (s.impact === "block" ? null : "impact block") },
  { card: "Impact unknown: no warning, no block", input: { ...READY, quote: { status: "ready", amountOut: "2903.7", priceImpactBps: null, priceImpactSource: null } }, kind: "ready", label: "Buy 2,903.70 WMON", enabled: true, extra: (s) => (s.impact === "none" ? null : "impact must be none") },
  { card: "Logged out (Pro)", input: { ...READY, loggedIn: false }, kind: "loggedOut", label: "Log in to trade", enabled: true },
  { card: "Logged out (Lite)", input: { ...READY, variant: "lite", loggedIn: false }, kind: "loggedOut", label: "Log in to swap", enabled: true },
  { card: "Quote failed, not no route", input: { ...READY, quote: { status: "error", amountOut: null, priceImpactBps: null, priceImpactSource: null } }, kind: "quoteError", label: "Quote unavailable", enabled: false },
  { card: "Precedence: crash beats submitting", input: { ...READY, crashed: true, submitting: true }, kind: "crash", label: "Try again", enabled: true },
  { card: "Precedence: insufficient beats quoting", input: { ...READY, amount: "500", quote: { status: "loading", amountOut: null, priceImpactBps: null, priceImpactSource: null } }, kind: "insufficient", label: "Insufficient USDC", enabled: false },
]

let failed = 0
const floorCases: Array<[string, string]> = [["1.235", "1.23"], ["2903.7", "2,903.70"], ["0.0000004", "<0.000001"], ["0.1234567", "0.123456"], ["34.239", "34.23"]]
for (const [input, want] of floorCases) {
  const got = fmtOut(input)
  if (got !== want) failed += 1
  // eslint-disable-next-line no-console
  console.log(`${got === want ? "ok  " : "FAIL"} fmtOut(${input}) = ${got}${got === want ? "" : ` (want ${want})`}`)
}
const estimateCases: Array<[string, number | null, number | null]> = [
  ["100 WMON for 66.78 JOE", JOE_ESTIMATE, 1252],
  ["more USD out than in is below 0", estimateImpactBps("100", "0.020914", "2.0982", "1.00015"), -34],
  ["no USD price out is unknown", estimateImpactBps("100", "0.020914", "2.08", null), null],
  ["a price with 2 significant digits is unknown", estimateImpactBps("100", "0.020914", "60000", "0.000035"), null],
  ["a price with 3 significant digits counts", estimateImpactBps("100", "0.020914", "12000", "0.000172"), 132],
]
for (const [name, got, want] of estimateCases) {
  if (got !== want) failed += 1
  // eslint-disable-next-line no-console
  console.log(`${got === want ? "ok  " : "FAIL"} estimateImpactBps ${name} = ${got}${got === want ? "" : ` (want ${want})`}`)
}
for (const c of cases) {
  const s = deriveTicketState(c.input)
  const problems: string[] = []
  if (s.kind !== c.kind) problems.push(`kind ${s.kind} (want ${c.kind})`)
  if (s.label !== c.label) problems.push(`label "${s.label}" (want "${c.label}")`)
  if (s.enabled !== c.enabled) problems.push(`enabled ${s.enabled} (want ${c.enabled})`)
  const extra = c.extra?.(s)
  if (extra) problems.push(extra)
  if (problems.length > 0) failed += 1
  // eslint-disable-next-line no-console
  console.log(`${problems.length === 0 ? "ok  " : "FAIL"} ${c.card}${problems.length ? ": " + problems.join("; ") : ""}`)
}
// eslint-disable-next-line no-console
console.log(`${cases.length - failed} of ${cases.length} cases pass`)
if (failed > 0) process.exit(1)
