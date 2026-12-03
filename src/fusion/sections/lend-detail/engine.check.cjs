/**
 * Check script for the lend form engine. Run from the repo root:
 *
 *   node src/fusion/sections/lend-detail/engine.check.cjs
 *
 * It feeds the 20 cards of N-Lend-FormStates (design-v2/docs/07-lend.md) through `deriveForm` and compares the button label,
 * the status line, the well label and the health factor row with the board. `EXTRA` adds the cards with no board: the risk
 * acknowledgment, the pool liquidity limit of a withdraw and the transaction errors. It also checks the example positions,
 * the health factor text and the drop to liquidation. Exit code 1 on any difference. No bundler: it transpiles the .ts files
 * with the TypeScript package.
 */
const fs = require("fs")
const path = require("path")
const ts = require("typescript")

require.extensions[".ts"] = (module, filename) => {
  const out = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    fileName: filename,
  })
  module._compile(out.outputText, filename)
}

const engine = require(path.join(__dirname, "engine.ts"))
const { hfTier, formatHf, liquidationDropText } = require(path.join(__dirname, "../../lib/hf.ts"))

// Reserve settings of the boards (src/config/lending.ts) and the example rates (brief/lend-v2-example-rates.json).
const MK = {
  tWMON2: { symbol: "tWMON2", dp: 2, priceUsd: 0.5, ltv: 75, liquidationThreshold: 80, supplyApy: 1.54, borrowApy: 2.92, availUsd: 416000, suppliedUsd: 1000000 },
  tUSDC2: { symbol: "tUSDC2", dp: 2, priceUsd: 1, ltv: 80, liquidationThreshold: 85, supplyApy: 2.6, borrowApy: 3.8, availUsd: 13200, suppliedUsd: 55000 },
  tUSDT: { symbol: "tUSDT", dp: 2, priceUsd: 1, ltv: 80, liquidationThreshold: 85, supplyApy: 1.84, borrowApy: 3.2, availUsd: 252, suppliedUsd: 700 },
  tWETH: { symbol: "tWETH", dp: 4, priceUsd: 3500, ltv: 75, liquidationThreshold: 80, supplyApy: 0.62, borrowApy: 1.85, availUsd: 110260, suppliedUsd: 175020 },
  tWBTC: { symbol: "tWBTC", dp: 6, priceUsd: 100000, ltv: 70, liquidationThreshold: 75, supplyApy: 0.22, borrowApy: 1.1, availUsd: 3900, suppliedUsd: 5000 },
  tDAI: { symbol: "tDAI", dp: 2, priceUsd: 1, ltv: 80, liquidationThreshold: 85, supplyApy: 0, borrowApy: 0, availUsd: 0, suppliedUsd: 0 },
}
const POS = {
  supply: { wallet: { tWMON2: 1000, tUSDC2: 1000 }, sup: { tWMON2: 500 }, bor: {} },
  debt: { wallet: { tWMON2: 1000, tUSDC2: 1100 }, sup: { tWMON2: 500 }, bor: { tUSDC2: 100 } },
  risk: { wallet: { tWMON2: 1000, tUSDC2: 1175 }, sup: { tWMON2: 500 }, bor: { tUSDC2: 175 } },
  new: { wallet: {}, sup: {}, bor: {} },
  whale: { wallet: { tUSDC2: 1000 }, sup: { tWETH: 10 }, bor: {} },
}

function reservesOf(B, collateral) {
  return Object.values(MK).map((m) => ({
    symbol: m.symbol,
    priceUsd: m.priceUsd,
    liquidationThreshold: m.liquidationThreshold,
    ltv: m.ltv,
    supplied: B.sup[m.symbol] || 0,
    borrowed: B.bor[m.symbol] || 0,
    collateral: (B.sup[m.symbol] || 0) > 0 ? collateral : false,
  }))
}
function marketOf(symbol, liq) {
  const m = MK[symbol]
  return { symbol, dp: m.dp, priceUsd: m.priceUsd, supplyApy: m.supplyApy, borrowApy: m.borrowApy, availableLiquidity: liq ?? m.availUsd / m.priceUsd, totalSuppliedUsd: m.suppliedUsd }
}
function applyTx(B, sym, act, amt) {
  const c = { wallet: { ...B.wallet }, sup: { ...B.sup }, bor: { ...B.bor } }
  const g = (o, k) => o[k] || 0
  if (act === "supply") { c.wallet[sym] = g(c.wallet, sym) - amt; c.sup[sym] = g(c.sup, sym) + amt }
  if (act === "withdraw") { c.wallet[sym] = g(c.wallet, sym) + amt; c.sup[sym] = Math.max(0, g(c.sup, sym) - amt) }
  if (act === "borrow") { c.wallet[sym] = g(c.wallet, sym) + amt; c.bor[sym] = g(c.bor, sym) + amt }
  if (act === "repay") { c.wallet[sym] = g(c.wallet, sym) - amt; c.bor[sym] = Math.max(0, g(c.bor, sym) - amt) }
  return c
}

// [card, config, expected]. `hf` is "now" or "now>next". `ack`: the risk box is ticked. `liq`: pool liquidity in tokens.
const CASES = [
  ["Close to liquidation", { mkt: "tUSDC2", act: "borrow", amount: "187.5", isMax: true, ack: true }, { label: "Borrow 187.5 tUSDC2", ok: true, needsAck: true, banner: "Liquidation below 1.00. A small tWMON2 price drop could liquidate you.", hf: "No debt>1.07", bal: "Can borrow 187.50" }],
  ["Borrowed", { mkt: "tUSDC2", act: "borrow", amount: "50", after: true }, { label: "Enter amount", ok: false, banner: "Borrowed 50 tUSDC2", link: "monadscan", hf: "4.00", bal: "Can borrow 137.50" }],
  ["Withdraw with a loan", { pos: "debt", act: "withdraw", amount: "100" }, { label: "Withdraw 100 tWMON2", ok: true, banner: "", hf: "2.00>1.60", bal: "Can withdraw 247.50" }],
  ["Repay half", { mkt: "tUSDC2", pos: "debt", act: "repay", amount: "50" }, { label: "Repay 50 tUSDC2", ok: true, banner: "", hf: "2.00>4.00", bal: "Debt 100.00 · Wallet 1,100.00" }],
  ["Approval needed", { act: "supply", amount: "100", approve: true }, { label: "Approve and supply 100 tWMON2", ok: true, banner: "", hf: "No debt", bal: "Wallet 1,000.00" }],
  ["Supply failed", { act: "supply", amount: "100", tx: "error" }, { label: "Supply 100 tWMON2", ok: true, banner: "Supply failed. Couldn’t reach the network, so nothing was sent.", hf: "No debt", bal: "Wallet 1,000.00" }],
  ["Approved, then failed", { act: "supply", amount: "100", tx: "error-approved" }, { label: "Supply 100 tWMON2", ok: true, banner: "tWMON2 approved, supply failed. Try again without a new approval.", hf: "No debt", bal: "Wallet 1,000.00" }],
  ["Failed on-chain", { mkt: "tUSDC2", pos: "debt", act: "repay", amount: "50", tx: "reverted" }, { label: "Repay 50 tUSDC2", ok: true, banner: "Repay failed on-chain. Only the network fee was spent.", hf: "2.00>4.00", bal: "Debt 100.00 · Wallet 1,100.00" }],
  ["Withdraw blocked", { pos: "risk", act: "withdraw", amount: "100" }, { label: "Health factor would be too low", ok: false, banner: "Your tWMON2 can be liquidated if the health factor falls below 1.00.", hf: "1.14>0.91", bal: "Can withdraw 61.88" }],
  ["Repay before supplying", { mkt: "tUSDC2", pos: "debt", act: "supply", amount: "100" }, { label: "Repay tUSDC2 first", ok: false, banner: "Repay your tUSDC2 debt before supplying tUSDC2.", hf: "2.00", bal: "Wallet 1,100.00" }],
  ["No collateral yet", { mkt: "tUSDC2", pos: "new", act: "borrow", amount: "50" }, { label: "Supply collateral to borrow", ok: false, banner: "Supply an asset as collateral first.", hf: "No debt", bal: "Can borrow 0.00", showHealth: false }],
  ["Collateral switched off", { mkt: "tUSDC2", act: "borrow", amount: "50", coll: false }, { label: "No collateral", ok: false, banner: "Turn on Use as collateral for tWMON2 to borrow.", hf: "No debt", bal: "Can borrow 0.00", showHealth: false }],
  ["Not enough tokens", { act: "supply", amount: "1200" }, { label: "Insufficient balance", ok: false, banner: "You need 200.00 tWMON2 more.", link: "faucet", hf: "No debt", bal: "Wallet 1,000.00" }],
  ["Above available liquidity", { mkt: "tUSDC2", pos: "whale", act: "borrow", amount: "15000" }, { label: "Only 13,200.00 tUSDC2 available", ok: false, banner: "", hf: "No debt>1.87", bal: "Can borrow 26,250.00" }],
  ["Nothing to borrow yet", { mkt: "tDAI", act: "borrow", amount: "100" }, { label: "Nothing to borrow yet", ok: false, banner: "Nobody supplies tDAI yet, so there is nothing to borrow.", hf: "No debt", bal: "Can borrow 187.50" }],
  ["First supplier", { mkt: "tDAI", act: "supply", amount: "100", wallet: { tDAI: 1000 } }, { label: "Supply 100 tDAI", ok: true, banner: "You’d be the first supplier of tDAI.", hf: "No debt", bal: "Wallet 1,000.00" }],
  ["Approving, step 1 of 2", { act: "supply", amount: "100", tx: "approving" }, { label: "1 of 2 · Approving tWMON2", ok: false, banner: "Approving token…", hf: "No debt", bal: "Wallet 1,000.00" }],
  ["Supplying, step 2 of 2", { act: "supply", amount: "100", tx: "pending" }, { label: "2 of 2 · Supplying…", ok: false, banner: "Transaction pending…", hf: "No debt", bal: "Wallet 1,000.00" }],
  ["Borrowing", { mkt: "tUSDC2", act: "borrow", amount: "50", tx: "pending" }, { label: "Borrowing…", ok: false, banner: "Transaction pending…", hf: "No debt>4.00", bal: "Can borrow 187.50" }],
  ["No test tokens", { pos: "new", act: "supply", amount: "100" }, { label: "Insufficient balance", ok: false, banner: "You have no tWMON2.", link: "faucet", hf: "No debt", bal: "Wallet 0.00" }],
]
const LOW = "Liquidation below 1.00. A small tWMON2 price drop could liquidate you."
const EXTRA = [
  ["Close to liquidation, box not ticked", { mkt: "tUSDC2", act: "borrow", amount: "187.5", isMax: true }, { label: "Borrow 187.5 tUSDC2", ok: false, needsAck: true, banner: LOW, hf: "No debt>1.07", bal: "Can borrow 187.50" }],
  ["Borrow to 1.19 needs the box", { mkt: "tUSDC2", act: "borrow", amount: "168.1" }, { label: "Borrow 168.1 tUSDC2", ok: false, needsAck: true, banner: LOW, hf: "No debt>1.19", bal: "Can borrow 187.50" }],
  ["Borrow to 1.2005 needs no box", { mkt: "tUSDC2", act: "borrow", amount: "166.6" }, { label: "Borrow 166.6 tUSDC2", ok: true, needsAck: false, banner: "", hf: "No debt>1.20", bal: "Can borrow 187.50" }],
  ["Borrow to 1.25 needs no box", { mkt: "tUSDC2", act: "borrow", amount: "160" }, { label: "Borrow 160 tUSDC2", ok: true, needsAck: false, banner: "", hf: "No debt>1.25", bal: "Can borrow 187.50" }],
  ["Withdraw Max with a loan needs the box", { pos: "debt", act: "withdraw", amount: "247.5", isMax: true }, { label: "Withdraw 247.5 tWMON2", ok: false, needsAck: true, banner: LOW, hf: "2.00>1.01", bal: "Can withdraw 247.50" }],
  ["Repay that stays below 1.20 needs no box", { mkt: "tUSDC2", pos: "risk", act: "repay", amount: "1" }, { label: "Repay 1 tUSDC2", ok: true, needsAck: false, banner: LOW, hf: "1.14>1.15", bal: "Debt 175.00 · Wallet 1,175.00" }],
  ["Withdraw above pool liquidity", { act: "withdraw", amount: "200", liq: 100 }, { label: "Only 100.00 tWMON2 available", ok: false, needsAck: false, banner: "", hf: "No debt", bal: "Can withdraw 100.00" }],
  ["Withdraw Max capped by pool liquidity", { act: "withdraw", amount: "100", isMax: true, liq: 100 }, { label: "Withdraw 100 tWMON2", ok: true, needsAck: false, banner: "", hf: "No debt", bal: "Can withdraw 100.00" }],
  ["Withdraw with a loan above pool liquidity", { pos: "debt", act: "withdraw", amount: "100", liq: 50 }, { label: "Only 50.00 tWMON2 available", ok: false, banner: "", hf: "2.00>1.60", bal: "Can withdraw 50.00" }],
  ["No MON for the fee", { act: "supply", amount: "100", tx: "no-gas" }, { label: "Supply 100 tWMON2", ok: true, banner: "Supply failed. Not enough MON for the network fee.", hf: "No debt", bal: "Wallet 1,000.00" }],
  ["Signature cancelled", { act: "supply", amount: "100", tx: "cancelled" }, { label: "Supply 100 tWMON2", ok: true, banner: "Signature cancelled, so the supply was not sent.", hf: "No debt", bal: "Wallet 1,000.00" }],
  ["Revert at the estimate", { pos: "debt", act: "withdraw", amount: "100", tx: "refused" }, { label: "Withdraw 100 tWMON2", ok: true, banner: "Withdraw failed. Nothing was sent.", hf: "2.00>1.60", bal: "Can withdraw 247.50" }],
]

let failed = 0
let checks = 0
function expect(card, what, got, want) {
  checks += 1
  if (got !== want) {
    failed += 1
    console.log(`FAIL ${card} | ${what}\n   got:  ${JSON.stringify(got)}\n   want: ${JSON.stringify(want)}`)
  }
}

for (const [card, cfg, want] of [...CASES, ...EXTRA]) {
  const collateral = cfg.coll !== false
  let B = POS[cfg.pos || "supply"]
  if (cfg.wallet) B = { wallet: { ...B.wallet, ...cfg.wallet }, sup: B.sup, bor: B.bor }
  const market = marketOf(cfg.mkt || "tWMON2", cfg.liq)
  let input = { action: cfg.act, amount: cfg.amount, isMax: !!cfg.isMax, tx: cfg.tx || null, needsApproval: !!cfg.approve, faucet: true, acknowledged: !!cfg.ack }
  if (cfg.after) {
    const pre = engine.deriveForm({ ...input, market, reserves: reservesOf(B, collateral), wallet: B.wallet[market.symbol] || 0 })
    B = applyTx(B, market.symbol, cfg.act, pre.amount)
    input = { ...input, amount: "", isMax: false, tx: "success", doneText: `${engine.PAST[cfg.act]} ${engine.amountText(pre.amount, market.dp)} ${market.symbol}`, needsApproval: false }
  }
  const view = engine.deriveForm({ ...input, market, reserves: reservesOf(B, collateral), wallet: B.wallet[market.symbol] || 0 })
  expect(card, "label", view.label, want.label)
  expect(card, "ok", view.ok, want.ok)
  expect(card, "status line", view.banner.text, want.banner)
  expect(card, "link", view.banner.link || undefined, want.link)
  expect(card, "well", `${view.balanceLabel} ${view.balanceText}`, want.bal)
  const hf = view.health.next === undefined ? formatHf(view.health.now) : `${formatHf(view.health.now)}>${formatHf(view.health.next)}`
  expect(card, "health factor", hf, want.hf)
  if (want.showHealth !== undefined) expect(card, "health box", view.showHealth, want.showHealth)
  if (want.needsAck !== undefined) expect(card, "risk box", view.needsAck, want.needsAck)
}

// Example positions (docs/07-lend.md "Example positions") and tiers.
const T = engine.derivePosition
function pos(name, collateral = true) {
  return T(marketOf("tWMON2"), reservesOf(POS[name], collateral), (s) => MK[s].dp)
}
expect("pos supply", "can borrow", pos("supply").canBorrowText, "$187.50")
expect("pos supply", "health", String(pos("supply").health), "null")
expect("pos debt", "can borrow", pos("debt").canBorrowText, "$87.50")
expect("pos debt", "health", formatHf(pos("debt").health), "2.00")
expect("pos debt", "locked", pos("debt").locked, true)
expect("pos debt", "lock text", pos("debt").lockText, "Backing your 100.00 tUSDC2 borrow. Repay it to turn this off.")
expect("pos risk", "can borrow", pos("risk").canBorrowText, "$12.50")
expect("pos risk", "health", formatHf(pos("risk").health), "1.14")
expect("pos risk", "tier", hfTier(pos("risk").health).label, "At risk")
expect("pos new", "isNew", pos("new").isNew, true)
expect("pos off", "can borrow", pos("supply", false).canBorrowText, "$0.00")
expect("tier", "2.00", hfTier(2).label, "Safe")
expect("tier", "1.99", hfTier(1.99).label, "Caution")
expect("tier", "1.19", hfTier(1.19).label, "At risk")
expect("tier", "0.96", hfTier(0.96).label, "Can be liquidated")
// Below 1.00 is liquidatable before rounding and the text floors. 1.00 and up keep the rounding of the boards.
expect("hf 0.996", "text", formatHf(0.996), "0.99")
expect("hf 0.996", "tier", hfTier(0.996).tier, "liquidatable")
expect("hf 0.9999", "text", formatHf(0.9999), "0.99")
expect("hf 0.29", "text", formatHf(0.29), "0.29")
expect("hf 1.995", "text", formatHf(1.995), "2.00")
expect("hf 1.995", "tier", hfTier(1.995).label, "Safe")
expect("hf 1.00", "tier", `${formatHf(1)} ${hfTier(1).label}`, "1.00 At risk")
expect("hf 100", "text", formatHf(100), "100.00")
expect("hf dust debt", "text", formatHf(50000000), ">100")
expect("drop", "hf 2.00", liquidationDropText(2), "Collateral can fall about 50% before liquidation")
expect("drop", "hf 1.07", liquidationDropText(1.07), "Collateral can fall about 6% before liquidation")
expect("drop", "hf 1.001", liquidationDropText(1.001), "Collateral can fall less than 1% before liquidation")
expect("drop", "hf 0.99", liquidationDropText(0.99), null)
expect("drop", "no debt", liquidationDropText(null), null)
// The "Can be liquidated" position (risk with tWMON2 at $0.42): health factor 0.96 now.
const liqReserves = reservesOf(POS.risk, true).map((r) => (r.symbol === "tWMON2" ? { ...r, priceUsd: 0.42 } : r))
const liqView = engine.deriveForm({ action: "repay", amount: "", isMax: false, tx: null, market: marketOf("tUSDC2"), reserves: liqReserves, wallet: 1175, needsApproval: false, faucet: false })
expect("liquidatable", "health", formatHf(liqView.health.now), "0.96")
expect("liquidatable", "banner", liqView.banner.text, "Your health factor is below 1.00, so your tWMON2 can be liquidated now.")
const tUsdcBorrow = T(marketOf("tUSDC2"), reservesOf(POS.debt, true), (s) => MK[s].dp)
expect("pos debt tUSDC2", "backed", tUsdcBorrow.backedText, "Backed by 500.00 tWMON2 collateral")

// Repay Max sends "max" only when the wallet covers the debt.
const lm = require(path.join(__dirname, "../../data/lend-math.ts"))
expect("repay max", "wallet covers", lm.maxRepay(reservesOf(POS.debt, true), "tUSDC2", 1100).sendMax, true)
expect("repay max", "wallet short", lm.maxRepay(reservesOf(POS.debt, true), "tUSDC2", 40).sendMax, false)
// Withdraw Max with debt is the capped amount, never the full supply. The board shows the health factor 1.00 amount (250);
// the limit keeps the adapter's 99% margin, so a withdraw never lands on 1.00 (F3 of the 2026-10-08 review).
const w = lm.maxWithdraw(reservesOf(POS.debt, true), "tWMON2", marketOf("tWMON2").availableLiquidity)
expect("withdraw max", "capped amount", String(w.amount), "247.5")
expect("withdraw max", "capped flag", w.capped, true)
expect("withdraw max", "limited by", w.limitedBy, "health")
const wl = lm.maxWithdraw(reservesOf(POS.debt, true), "tWMON2", 50)
expect("withdraw max, small pool", "amount", `${wl.amount} ${wl.limitedBy}`, "50 liquidity")

// A Max from a float never rounds above the real limit (F5): 14 significant digits at most.
expect("float max", "18 decimals", engine.floorFloatText(1100.1234567890124, 18), "1100.123456789")
expect("float max", "rounding up", engine.floorFloatText(99.9999999999999999, 18), "100")
// A refused plan shows its own reason, not the network line (F5).
const refused = engine.deriveForm({ action: "supply", amount: "10", isMax: false, tx: "refused", refusalText: "The wallet holds less than this amount. Nothing was sent.", market: marketOf("tWMON2"), reserves: reservesOf(POS.supply, true), wallet: 1000, needsApproval: false, faucet: false })
expect("refused", "banner", refused.banner.text, "The wallet holds less than this amount. Nothing was sent.")

console.log(failed === 0 ? `OK: ${CASES.length} board cards, ${EXTRA.length} extra cards, ${checks} checks.` : `${failed} difference(s) in ${checks} checks.`)
process.exit(failed === 0 ? 0 : 1)
