"use client"

/**
 * State of the Lend detail page: the action form, the chart tab and range, the mobile sheets and the transaction runner.
 * Desktop and mobile read the same context, so a resize keeps what the user typed.
 *
 * `?action=supply|withdraw|borrow|repay` selects the desktop tab, or opens the mobile sheet (supply and withdraw open the Supply
 * sheet, borrow and repay open the Borrow sheet). Without it the tab is Repay when the wallet has debt in this market, else Supply.
 */
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"

import { useFaucetAvailability, useLendAction, useLendAllowance, type LendActionParams, type LendMarket, type PlanRunner, type RateRange, type TxOutcome, type TxPlan } from "@/fusion/data"
import { useActiveAddress } from "@/fusion/data"
import { explorerTxUrl } from "@/fusion/lib/constants"
import { useIsDesktop } from "@/fusion/lib/useIsDesktop"
import { openLogin } from "@/fusion/state/overlays"
import { toast } from "@/fusion/ui"

import { dpOf, type DetailData } from "./data"
import {
  PAST,
  amountText,
  deriveForm,
  derivePosition,
  floorFloatText,
  floorText,
  parseAmount,
  type EngineView,
  type LendAction,
  type PositionView,
  type TxState,
} from "./engine"

export type ChartTab = "rates" | "model" | "details"
export type SheetKind = "supply" | "borrow"
export type InfoTab = "model" | "details"

const ACTIONS: readonly LendAction[] = ["supply", "withdraw", "borrow", "repay"]

export function parseAction(value: string | null | undefined): LendAction | null {
  return ACTIONS.find((a) => a === value) ?? null
}

export function sheetFor(action: LendAction): SheetKind {
  return action === "supply" || action === "withdraw" ? "supply" : "borrow"
}

export interface CollateralControl {
  on: boolean
  busy: boolean
  locked: boolean
  toggle: () => void
}

export interface DetailContextValue {
  data: DetailData
  market: LendMarket
  loggedIn: boolean
  faucetEnabled: boolean

  action: LendAction
  setAction: (action: LendAction) => void
  amount: string
  setAmount: (text: string) => void
  isMax: boolean
  chip: (percent: 25 | 50 | 75) => void
  max: () => void
  activeChip: 25 | 50 | 75 | "max" | null
  /** "I understand this position could be liquidated" (`view.needsAck`). Cleared when the amount or the action changes. */
  acknowledged: boolean
  setAcknowledged: (on: boolean) => void

  view: EngineView
  position: PositionView
  collateral: CollateralControl

  /** Result of the last transaction: the success link. */
  explorerHref: string | null
  submit: () => void
  loginLabel: string
  openLogin: () => void

  tab: ChartTab
  setTab: (tab: ChartTab) => void
  range: RateRange
  rateNote: boolean

  sheet: SheetKind | null
  openSheet: (kind: SheetKind) => void
  closeSheet: () => void
  picker: boolean
  setPicker: (open: boolean) => void
  info: InfoTab | null
  setInfo: (tab: InfoTab | null) => void

  selectMarket: (symbol: string) => void
}

const Ctx = createContext<DetailContextValue | null>(null)

export function useDetail(): DetailContextValue {
  const value = useContext(Ctx)
  if (!value) throw new Error("useDetail needs <DetailProvider>")
  return value
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/** What the form shows for a runner: the transaction state of the boards. */
function txOf(runner: PlanRunner<LendActionParams>, done: boolean): { tx: TxState; twoSteps: boolean | undefined; refusal?: string } {
  const refused = runner.buildError
  if (refused) {
    // The adapter refused before anything was signed, with a reason the user can act on. Only a failure to read the
    // chain is the "couldn't reach the network" line.
    if (refused.code === "insufficient_balance" || refused.code === "health_factor" || refused.code === "lend_blocked") {
      return { tx: "refused", twoSteps: undefined, refusal: `${refused.message} Nothing was sent.` }
    }
    return { tx: "error", twoSteps: undefined }
  }
  const s = runner.state
  if (!s) return { tx: null, twoSteps: undefined }
  const live = s.steps.filter((x) => x.status !== "skipped")
  const twoSteps = s.counter ? s.counter.total > 1 : live.length > 1
  switch (s.status) {
    case "idle":
    case "running": {
      const active = s.steps[s.activeIndex] ?? live[0]
      return { tx: active?.kind === "approve" ? "approving" : "pending", twoSteps }
    }
    case "success":
      return { tx: done ? "success" : null, twoSteps }
    case "pending":
      return { tx: "pending", twoSteps }
    case "rejected":
      return { tx: s.outcome?.kind === "rejected" && s.outcome.reason === "signature" ? "cancelled" : null, twoSteps }
    case "failed": {
      const outcome = s.outcome
      if (outcome?.kind === "failed") {
        if (outcome.error.code === "reverted" && outcome.feeSpent !== null) return { tx: "reverted", twoSteps }
        if (outcome.error.code === "insufficient_gas") return { tx: "no-gas", twoSteps }
        const approved = s.steps.some((x) => x.kind === "approve" && x.status === "confirmed")
        if (approved && outcome.stepId !== "approve") return { tx: "error-approved", twoSteps }
        // A revert at the gas estimate stops the step before it is signed, so no fee was spent.
        if (outcome.error.code === "reverted") return { tx: "refused", twoSteps }
      }
      return { tx: "error", twoSteps }
    }
  }
}

function lastHash(outcome: TxOutcome): string | null {
  return outcome.kind === "success" ? (outcome.txHashes[outcome.txHashes.length - 1] ?? null) : null
}

/** A chip or Max amount at the display decimals. Dust that floors to 0 there uses the token decimals, so the field never reads 0. */
function partText(value: number, dp: number, decimals: number): string {
  const text = floorText(value, dp)
  return parseAmount(text) > 0 ? text : floorFloatText(value, decimals)
}

export function DetailProvider({ data, market, children }: { data: DetailData; market: LendMarket; children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const isDesktop = useIsDesktop()
  const address = useActiveAddress()
  const faucetEnabled = useFaucetAvailability().enabled
  const loggedIn = data.session === "loggedIn"
  const symbol = market.symbol
  const dp = dpOf(symbol)

  const paramAction = parseAction(searchParams.get("action"))
  const [userAct, setUserAct] = useState<LendAction | null>(paramAction)
  const [amount, setAmountState] = useState("")
  const [isMax, setIsMax] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)
  const [tab, setTab] = useState<ChartTab>("rates")
  // The backend ignores `period` (1W and All get the same window), so the range control is hidden and the chart labels the
  // span of the points it got.
  const range: RateRange = "1w"
  const [rateNote, setRateNote] = useState(false)
  const [sheet, setSheet] = useState<SheetKind | null>(paramAction ? sheetFor(paramAction) : null)
  const [picker, setPicker] = useState(false)
  const [info, setInfo] = useState<InfoTab | null>(null)
  const [done, setDone] = useState<{ text: string; hash: string | null } | null>(null)

  const engineMarket = data.engineMarket
  const held = data.reserves.find((r) => r.symbol === symbol)
  const defaultAction: LendAction = held && held.borrowed > 0 ? "repay" : "supply"
  const action = userAct ?? paramAction ?? defaultAction

  // --- URL ---------------------------------------------------------------------------------------------------------
  // The last `?action=` this component saw or wrote. Next now reports our own write through `useSearchParams`, and that
  // echo must not move the tab or the sheet again.
  const lastParam = useRef(paramAction)
  const writeAction = useCallback(
    (next: LendAction | null) => {
      if (typeof window === "undefined") return
      lastParam.current = next
      const params = new URLSearchParams(window.location.search)
      if (next) params.set("action", next)
      else params.delete("action")
      const query = params.toString()
      window.history.replaceState(null, "", `${pathname}${query ? `?${query}` : ""}`)
    },
    [pathname],
  )

  // A change of `?action=` after the first render (a link, back and forward) moves the tab and the sheet.
  useEffect(() => {
    if (paramAction === lastParam.current) return
    lastParam.current = paramAction
    if (!paramAction) return
    setUserAct(paramAction)
    setSheet(sheetFor(paramAction))
  }, [paramAction])

  // An address, or a symbol in other case, becomes the symbol in the URL.
  useEffect(() => {
    const current = decodeURIComponent(pathname.split("/").pop() ?? "")
    if (current && current !== symbol) {
      const query = typeof window === "undefined" ? "" : window.location.search
      router.replace(`/lend/${symbol}${query}`)
    }
  }, [pathname, router, symbol])

  // --- Runner ------------------------------------------------------------------------------------------------------
  const visibleRef = useRef(true)
  visibleRef.current = isDesktop || sheet !== null
  useEffect(() => {
    return () => {
      visibleRef.current = false
    }
  }, [])
  const rateNoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (rateNoteTimer.current) clearTimeout(rateNoteTimer.current)
    },
    [],
  )

  const runner = useLendAction({
    onSettled: (outcome: TxOutcome, plan: TxPlan) => {
      const meta = plan.meta as { action?: LendAction; amount?: string; symbol?: string }
      const act = meta.action ?? "supply"
      const shown = `${amountText(parseAmount(String(meta.amount ?? "")), dpOf(meta.symbol ?? symbol))} ${meta.symbol ?? symbol}`
      if (outcome.kind === "success") {
        const text = `${PAST[act]} ${shown}`
        const hash = lastHash(outcome)
        setDone({ text, hash })
        setAmountState("")
        setIsMax(false)
        setRateNote(true)
        if (rateNoteTimer.current) clearTimeout(rateNoteTimer.current)
        rateNoteTimer.current = setTimeout(() => setRateNote(false), 5 * 60_000)
        // The status line shows the result while the form is on screen. Elsewhere a toast does.
        if (!visibleRef.current) {
          toast.success({
            title: text,
            actions: hash ? [{ label: "View on Monadscan", href: explorerTxUrl("mainnet", hash), external: true }] : undefined,
          })
        }
      } else if (outcome.kind === "failed" && !visibleRef.current) {
        const line = outcome.error.code === "insufficient_gas" ? "Not enough MON for the network fee." : outcome.error.code === "reverted" && outcome.feeSpent !== null ? "Only the network fee was spent." : "Nothing was sent."
        toast.error({ title: `${act === "withdraw" ? "Withdraw" : act === "borrow" ? "Borrow" : act === "repay" ? "Repay" : "Supply"} failed`, line })
      }
    },
  })
  const collRunner = useLendAction({
    onSettled: (outcome) => {
      if (outcome.kind === "failed") toast.error({ title: "Couldn’t change collateral", line: "Nothing changed. Try again." })
    },
  })

  const { tx, twoSteps, refusal } = useMemo(() => txOf(runner, done !== null), [runner.state, runner.buildError, done]) // eslint-disable-line react-hooks/exhaustive-deps

  // --- The form ----------------------------------------------------------------------------------------------------
  const reserves = data.reserves
  const draft = useMemo(
    () =>
      engineMarket
        ? deriveForm({ action, amount, isMax, tx, market: engineMarket, reserves, wallet: data.wallet, needsApproval: false, twoSteps, faucet: faucetEnabled })
        : null,
    [action, amount, isMax, tx, engineMarket, reserves, data.wallet, twoSteps, faucetEnabled],
  )
  const wantsAllowance = loggedIn && (action === "supply" || action === "repay") && !!draft && draft.ok
  const allowanceAmount = useDebounced(draft && draft.amount > 0 ? floorText(draft.amount, market.decimals) : "", 300)
  const allowance = useLendAllowance(symbol, allowanceAmount, wantsAllowance && allowanceAmount !== "")
  const needsApproval = wantsAllowance && allowance.data ? !allowance.data.sufficient : false
  // An approval that went through stays: read the allowance again when a run ends, so a retry after "approved, then
  // failed" reads "Supply ..." and a finished action does not keep a spent approval.
  const refetchAllowance = allowance.refetch
  const allowanceOn = wantsAllowance && allowanceAmount !== ""
  useEffect(() => {
    if (allowanceOn && (tx === "error-approved" || tx === "error" || tx === "refused" || tx === "reverted" || tx === "no-gas" || tx === "cancelled")) void refetchAllowance()
  }, [tx, allowanceOn, refetchAllowance])

  const view = useMemo(() => {
    if (!engineMarket) throw new Error("market missing")
    return deriveForm({ action, amount, isMax, tx, doneText: done?.text, refusalText: refusal, market: engineMarket, reserves, wallet: data.wallet, needsApproval, twoSteps, faucet: faucetEnabled, acknowledged })
  }, [action, amount, isMax, tx, done, refusal, engineMarket, reserves, data.wallet, needsApproval, twoSteps, faucetEnabled, acknowledged])

  const position = useMemo(() => {
    if (!engineMarket) throw new Error("market missing")
    return derivePosition(engineMarket, reserves, dpOf)
  }, [engineMarket, reserves])

  const touch = useCallback(() => {
    if (!runner.isRunning && runner.state) runner.reset()
    setDone(null)
    setAcknowledged(false)
  }, [runner])

  const setAmount = useCallback(
    (text: string) => {
      touch()
      setAmountState(text)
      setIsMax(false)
    },
    [touch],
  )
  const setAction = useCallback(
    (next: LendAction) => {
      if (runner.isRunning) return
      touch()
      setUserAct(next)
      setAmountState("")
      setIsMax(false)
      writeAction(next)
    },
    [runner.isRunning, touch, writeAction],
  )
  const chip = useCallback(
    (percent: 25 | 50 | 75) => {
      touch()
      setAmountState(view.base > 0 ? partText((view.base * percent) / 100, dp, market.decimals) : "")
      setIsMax(false)
    },
    [touch, view.base, dp, market.decimals],
  )
  const max = useCallback(() => {
    touch()
    setAmountState(view.base > 0 ? partText(view.base, dp, market.decimals) : "")
    setIsMax(view.base > 0)
  }, [touch, view.base, dp, market.decimals])

  const activeChip = useMemo<DetailContextValue["activeChip"]>(() => {
    if (isMax) return "max"
    if (view.base <= 0) return null
    for (const p of [25, 50, 75] as const) {
      if (Math.abs(view.amount - (view.base * p) / 100) < Math.min(0.005, view.base * 1e-4)) return p
    }
    return null
  }, [isMax, view.amount, view.base])

  const loginLabel = `Log in to ${action}`
  const login = useCallback(() => openLogin({ reason: action === "borrow" || action === "repay" ? "borrow" : "supply" }), [action])

  const submit = useCallback(() => {
    if (!loggedIn) {
      login()
      return
    }
    if (!view.ok || runner.isRunning) return
    setDone(null)
    setRateNote(false)
    // Max never goes through a float for Supply: the wallet's own decimal string is the exact balance. Borrow's limit
    // is a float, so it is cut to digits a float holds.
    const exact = !isMax ? amount : action === "supply" ? data.walletText : action === "borrow" ? floorFloatText(view.base, market.decimals) : floorText(view.base, market.decimals)
    const params: LendActionParams =
      action === "supply"
        ? { action: "supply", symbol, amount: exact }
        : action === "borrow"
          ? { action: "borrow", symbol, amount: exact }
          : action === "withdraw"
            ? { action: "withdraw", symbol, amount: exact, max: isMax }
            : { action: "repay", symbol, amount: exact, max: isMax }
    void runner.start(params)
  }, [loggedIn, login, view.ok, view.base, runner, isMax, market.decimals, amount, action, symbol, data.walletText])

  const collateral = useMemo<CollateralControl>(
    () => ({
      on: position.collateralOn,
      busy: collRunner.isRunning,
      locked: position.locked,
      toggle: () => {
        if (position.locked || collRunner.isRunning || !loggedIn) return
        void collRunner.start({ action: "collateral", symbol, enabled: !position.collateralOn })
      },
    }),
    [position.collateralOn, position.locked, collRunner, loggedIn, symbol],
  )

  // --- Sheets and market switch ------------------------------------------------------------------------------------
  const openSheet = useCallback(
    (kind: SheetKind) => {
      touch()
      const next: LendAction = kind === "supply" ? "supply" : "borrow"
      setUserAct(next)
      setAmountState("")
      setIsMax(false)
      setSheet(kind)
      writeAction(next)
    },
    [touch, writeAction],
  )
  const closeSheet = useCallback(() => {
    setSheet(null)
    writeAction(null)
    if (!runner.isRunning) touch()
  }, [runner.isRunning, touch, writeAction])

  const selectMarket = useCallback(
    (next: string) => {
      setPicker(false)
      if (next.toLowerCase() === symbol.toLowerCase()) return
      router.push(`/lend/${next}`)
    },
    [router, symbol],
  )

  // The wallet changed: nothing carries over.
  const lastAddress = useRef(address)
  useEffect(() => {
    if (lastAddress.current === address) return
    lastAddress.current = address
    runner.reset()
    setDone(null)
    setAmountState("")
    setIsMax(false)
    setAcknowledged(false)
  }, [address, runner])

  const value: DetailContextValue = {
    data,
    market,
    loggedIn,
    faucetEnabled,
    action,
    setAction,
    amount,
    setAmount,
    isMax,
    chip,
    max,
    activeChip,
    acknowledged,
    setAcknowledged,
    view,
    position,
    collateral,
    explorerHref: done?.hash ? explorerTxUrl("mainnet", done.hash) : null,
    submit,
    loginLabel,
    openLogin: login,
    tab,
    setTab,
    range,
    rateNote,
    sheet,
    openSheet,
    closeSheet,
    picker,
    setPicker,
    info,
    setInfo,
    selectMarket,
  }
  void draft
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
