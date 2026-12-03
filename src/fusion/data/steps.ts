/**
 * The shared write model. Every write in the app is a `TxPlan`: an ordered list of steps.
 *
 * Plans by service (the step ids are part of the contract):
 *   swap            wrap?  approve?  swap  unwrap?
 *   lend            approve?  then one of supply | borrow | repay | withdraw  (or collateral)
 *   faucet          mint
 *   portfolio       transfer                       (Withdraw, native MON only)
 *   limit place     approve?  place
 *   limit cancel    cancel
 *
 * A service method builds a plan (it reads allowance, balances and the quote, so it can leave out a step).
 * The UI runs it with `runPlan()` (or the `usePlanRunner()` hook). The same runner serves live and mock adapters.
 * A mock adapter builds its steps with `buildMockPlan()` from `mock/_infra.ts`.
 *
 * Rules the runner keeps:
 * - A step that has a transaction is signed with Turnkey, sent with `eth_sendRawTransaction` and checked with
 *   `receipt.status`. A reverted receipt fails the step (`sendTransaction()` below).
 * - A transaction is signed by the wallet the plan was built for (`TxRequest.from`), not by whichever wallet is active
 *   later. If the active wallet changed, the step fails with `unauthenticated` before it signs.
 * - The hash is computed from the signed bytes before the broadcast. A broadcast error is never read as "nothing was sent"
 *   unless the node refused the transaction. An unclear error ends as `pending` with that hash (never a retry that signs a new nonce).
 * - After `TX_CONFIRM_SLOW_MS` without a receipt the state shows `slow: true` ("Still confirming"). The runner keeps waiting.
 *   After `TX_CONFIRM_HARD_MS` it returns the outcome `pending`.
 * - Retry runs from the failed step only. Steps that are `confirmed` or `skipped` do not run again.
 *   Better: build a new plan (new quote, new allowance read) and run it. The approve step then drops out by itself.
 */
import { formatEther, keccak256, serializeTransaction, type TransactionReceipt } from "viem"

import { TX_CONFIRM_HARD_MS, TX_CONFIRM_SLOW_MS, TX_RECEIPT_POLL_MS } from "../lib/constants"
import type { AdapterContext } from "./contracts/context"
import { ServiceError, isServiceError, toErrorInfo, toServiceError, type Address, type Decimal, type Hex, type ServiceErrorInfo } from "./types"

// ---------------------------------------------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------------------------------------------
export type TxStepStatus = "idle" | "waiting" | "signing" | "submitted" | "confirmed" | "failed" | "skipped"

export type TxStepKind =
  | "wrap"
  | "unwrap"
  | "approve"
  | "swap"
  | "supply"
  | "borrow"
  | "repay"
  | "withdraw"
  | "collateral"
  | "mint"
  | "transfer"
  | "place"
  | "cancel"

export type TxPlanKind = "swap" | "wrap" | "unwrap" | "lend" | "faucet" | "withdraw" | "limit-place" | "limit-cancel" | "collateral"

/**
 * The state of one step.
 * - idle: the plan has not started.
 * - waiting: the plan runs and an earlier step has not finished.
 * - signing: Turnkey signs (or the step prepares).
 * - submitted: the transaction was sent. The step waits for the receipt.
 * - confirmed, failed, skipped.
 */
export interface TxStep {
  id: string
  kind: TxStepKind
  /** The active text, for example "Approving USDC". */
  label: string
  /** The text after the step finished, for example "Approved USDC". */
  doneLabel: string
  /** The text when the step failed, for example "Swap failed". */
  failedLabel: string
  status: TxStepStatus
  txHash?: Hex
  error?: ServiceErrorInfo
}

/** What `execute()` returns for a finished step. */
export interface StepResult {
  txHash?: Hex
  /** Data for the UI. For example the swap step returns `{ amountOut: "2903.70" }`. See `SwapStepOutput`. */
  output?: unknown
}

/** What the runner gives to `execute()`. */
export interface StepIO {
  readonly signal: AbortSignal
  /** Call `report("signing")` before the signature and `report("submitted", hash)` after the broadcast. */
  report(status: "signing" | "submitted", txHash?: Hex): void
  /** Call once when the receipt is slow. The runner then sets `slow: true`. */
  onSlow(): void
  readonly slowMs: number
  readonly hardMs: number
  /** Set when the runner resumes a `pending` step: skip the signature and wait for this hash. */
  readonly resumeTxHash?: Hex
}

export interface TxPlanStep {
  readonly id: string
  readonly kind: TxStepKind
  readonly label: string
  readonly doneLabel: string
  readonly failedLabel: string
  /** Checked right before the step runs. `true` skips the step (for example the allowance is already enough). */
  readonly skipIf?: () => Promise<boolean> | boolean
  readonly execute: (io: StepIO) => Promise<StepResult>
}

export interface TxPlan {
  readonly id: string
  readonly kind: TxPlanKind
  /** Short summary for toasts, for example "Swapping 100 USDC for WMON". */
  readonly title: string
  readonly steps: readonly TxPlanStep[]
  /** Number of transactions the plan sends. Use it for the network fee estimate. */
  readonly txCount: number
  /** Extra data for the UI (the quote, the amounts). The service documents its keys. */
  readonly meta: Readonly<Record<string, unknown>>
}

export type PlanStatus = "idle" | "running" | "success" | "failed" | "rejected" | "pending"

export interface PlanState {
  planId: string
  status: PlanStatus
  steps: TxStep[]
  /** Index of the step that runs now. After a failure, a rejection or a timeout it is the step that stopped the plan. `-1` before the start. */
  activeIndex: number
  /** "1 of 3": `index` counts the steps that are not skipped. `null` when only one step remains. */
  counter: { index: number; total: number } | null
  /** True when the receipt is slow ("Still confirming"). */
  slow: boolean
  outcome: TxOutcome | null
  outputs: Record<string, unknown>
}

/** The result of `runPlan()`. */
export type TxOutcome =
  | { kind: "success"; txHashes: Hex[]; outputs: Record<string, unknown> }
  | {
      kind: "failed"
      stepId: string
      error: ServiceErrorInfo
      /** The MON fee that the failed transaction spent (from the receipt). `null` when no transaction was mined. */
      feeSpent: Decimal | null
      txHash?: Hex
      /** Pass this to `runPlan({ from })` to retry from the failed step. */
      retryFrom: string
    }
  | {
      /** The user cancelled the passkey prompt, or the caller aborted the run before the broadcast. Nothing was sent for this step. */
      kind: "rejected"
      stepId: string
      reason: "signature" | "aborted"
      retryFrom: string
    }
  | {
      /** No receipt after `TX_CONFIRM_HARD_MS`, or the broadcast answer was unclear, or the run was aborted after the broadcast. The transaction may still confirm. */
      kind: "pending"
      stepId: string
      txHash: Hex
    }

export interface RunOptions {
  onUpdate?: (state: PlanState) => void
  signal?: AbortSignal
  /** Start at this step id. Earlier steps keep the status from `previous`. */
  from?: string
  /** The state of an earlier run of the same plan. Used with `from` or `resume`. */
  previous?: PlanState
  /** Resume a `pending` step: wait for `txHash` without a new signature. */
  resume?: { stepId: string; txHash: Hex }
  slowMs?: number
  hardMs?: number
}

/** Outputs by step id. Documented here so the UI can read them without a cast. */
export interface SwapStepOutput {
  /** The amount received, decoded from the `SwapExecuted` event. `null` when the event is not found. */
  amountOut: Decimal | null
}
export interface LimitPlaceOutput {
  orderId: string
}
export interface MintStepOutput {
  symbol: string
  amount: Decimal
}

// ---------------------------------------------------------------------------------------------------------------
// Building plans
// ---------------------------------------------------------------------------------------------------------------
let planCounter = 0

export function makePlan(input: {
  kind: TxPlanKind
  title: string
  steps: readonly TxPlanStep[]
  meta?: Record<string, unknown>
}): TxPlan {
  planCounter += 1
  return {
    id: `${input.kind}-${Date.now().toString(36)}-${planCounter}`,
    kind: input.kind,
    title: input.title,
    steps: input.steps,
    txCount: input.steps.length,
    meta: input.meta ?? {},
  }
}

// ---------------------------------------------------------------------------------------------------------------
// State helpers
// ---------------------------------------------------------------------------------------------------------------
function toStep(step: TxPlanStep, status: TxStepStatus): TxStep {
  return { id: step.id, kind: step.kind, label: step.label, doneLabel: step.doneLabel, failedLabel: step.failedLabel, status }
}

export function initialPlanState(plan: TxPlan): PlanState {
  return {
    planId: plan.id,
    status: "idle",
    steps: plan.steps.map((s) => toStep(s, "idle")),
    activeIndex: -1,
    counter: computeCounter(plan.steps.map((s) => ({ status: "idle" as TxStepStatus, id: s.id })), -1),
    slow: false,
    outcome: null,
    outputs: {},
  }
}

function computeCounter(steps: { status: TxStepStatus }[], activeIndex: number): PlanState["counter"] {
  const live = steps.map((s, i) => ({ s, i })).filter(({ s }) => s.status !== "skipped")
  if (live.length <= 1) return null
  const position = live.findIndex(({ i }) => i === activeIndex)
  return { index: position < 0 ? 1 : position + 1, total: live.length }
}

function snapshot(state: PlanState): PlanState {
  return { ...state, steps: state.steps.map((s) => ({ ...s })), outputs: { ...state.outputs }, counter: state.counter ? { ...state.counter } : null }
}

/** "1 of 3" text for the progress block. `null` when the plan has one step. */
export function formatCounter(state: PlanState): string | null {
  return state.counter ? `${state.counter.index} of ${state.counter.total}` : null
}

/** The label of a step for its status: active text while it runs, past text when done, failed text on failure. */
export function stepText(step: TxStep): string {
  if (step.status === "confirmed") return step.doneLabel
  if (step.status === "failed") return step.failedLabel
  return step.label
}

export function isTerminal(status: PlanStatus): boolean {
  return status === "success" || status === "failed" || status === "rejected" || status === "pending"
}

/** Run options that retry an outcome from its failed step. */
export function retryOptions(outcome: TxOutcome, previous: PlanState): RunOptions {
  if (outcome.kind === "failed" || outcome.kind === "rejected") return { from: outcome.retryFrom, previous }
  if (outcome.kind === "pending") return { resume: { stepId: outcome.stepId, txHash: outcome.txHash }, previous }
  return {}
}

// ---------------------------------------------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------------------------------------------
/**
 * Map any thrown value from signing, broadcasting or waiting to a `ServiceError`.
 * Wallet and RPC errors are strings and class names. The match is by pattern. Extend it here, in one place.
 */
export function mapTxError(error: unknown): ServiceError {
  if (isServiceError(error)) return error as ServiceError
  const name = error instanceof Error ? error.name : ""
  const raw = error instanceof Error ? error.message : typeof error === "string" ? error : ""
  const code = typeof error === "object" && error !== null ? String((error as { code?: unknown }).code ?? "") : ""
  const text = `${name} ${code} ${raw}`.toLowerCase()

  if (name === "AbortError") return new ServiceError("user_rejected", "Aborted", { cause: error })
  if (
    name === "NotAllowedError" ||
    name === "UserRejectedRequestError" ||
    /select_passkey_cancelled|user rejected|user denied|rejected the request|cancelled|canceled|notallowederror/.test(text)
  ) {
    return new ServiceError("user_rejected", "The signature request was cancelled.", { cause: error })
  }
  if (/insufficient funds|exceeds the balance|gas required exceeds|insufficient balance for transfer|fee cap/.test(text)) {
    return new ServiceError("insufficient_gas", "Not enough MON for the network fee.", { cause: error })
  }
  if (/execution reverted|revert/.test(text)) return new ServiceError("reverted", "The transaction reverted.", { cause: error })
  if (/429|rate limit|too many requests/.test(text)) return new ServiceError("rate_limited", raw || "Rate limited", { cause: error })
  if (/timeout|timed out/.test(text)) return new ServiceError("timeout", raw || "Timed out", { cause: error })
  if (/failed to fetch|networkerror|network error|load failed|offline/.test(text)) return new ServiceError("network", raw || "Network error", { cause: error })
  return new ServiceError("unknown", raw || "Unknown error", { cause: error })
}

// ---------------------------------------------------------------------------------------------------------------
// Live transaction helper (used by live adapters: swap, lend, faucet, portfolio, limit)
// ---------------------------------------------------------------------------------------------------------------
export interface TxRequest {
  /** The wallet that signs. Plans set it when they are built. `sendTransaction` falls back to the active wallet. */
  from?: Address
  to: Address
  data?: Hex
  /** Native value in wei. */
  value?: bigint
}

export interface SentTransaction {
  txHash: Hex
  receipt: TransactionReceipt
  /** The MON fee the transaction paid. */
  feePaid: Decimal
}

interface PreparedRequest {
  chainId: number
  nonce: number
  gas: bigint
  maxFeePerGas: bigint
  maxPriorityFeePerGas: bigint
  to?: Address
  value?: bigint
  data?: Hex
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException("Aborted", "AbortError"))
    const t = setTimeout(() => {
      signal.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(t)
      reject(new DOMException("Aborted", "AbortError"))
    }
    signal.addEventListener("abort", onAbort, { once: true })
  })
}

function feeOf(receipt: TransactionReceipt): bigint {
  return receipt.gasUsed * (receipt.effectiveGasPrice ?? BigInt(0))
}

/**
 * Wait for a receipt. Reports slow after `io.slowMs`. Throws `still_confirming` (with the hash) after `io.hardMs`.
 */
export async function waitForReceipt(ctx: AdapterContext, txHash: Hex, io: StepIO): Promise<TransactionReceipt> {
  const started = Date.now()
  let slow = false
  // Consecutive read errors that are not "no receipt yet" and not a rate limit. The hard timeout bounds everything else.
  let errors = 0
  for (;;) {
    if (io.signal.aborted) throw new DOMException("Aborted", "AbortError")
    let backoff = 0
    try {
      return await ctx.rpc.getTransactionReceipt({ hash: txHash })
    } catch (e) {
      const name = e instanceof Error ? e.name : ""
      if (name === "TransactionReceiptNotFoundError") {
        errors = 0
      } else if (mapTxError(e).code === "rate_limited") {
        // The proxy or the node asked us to slow down. Keep polling, slower, until the hard timeout.
        backoff = TX_RECEIPT_POLL_MS
      } else {
        errors += 1
        if (errors > 5) throw new ServiceError("still_confirming", "Could not read the receipt.", { cause: e, detail: { txHash } })
      }
    }
    const elapsed = Date.now() - started
    if (!slow && elapsed >= io.slowMs) {
      slow = true
      io.onSlow()
    }
    if (elapsed >= io.hardMs) throw new ServiceError("still_confirming", "No receipt yet.", { detail: { txHash } })
    await sleep(TX_RECEIPT_POLL_MS + backoff, io.signal)
  }
}

// One send at a time for each wallet. Two sends at the same moment would read the same pending nonce.
const sendLocks = new Map<string, Promise<unknown>>()

async function withSendLock<T>(address: string, task: () => Promise<T>): Promise<T> {
  const key = address.toLowerCase()
  const previous = sendLocks.get(key) ?? Promise.resolve()
  const run = previous.catch(() => undefined).then(task)
  const tail = run.catch(() => undefined)
  sendLocks.set(key, tail)
  try {
    return await run
  } finally {
    if (sendLocks.get(key) === tail) sendLocks.delete(key)
  }
}

/** Errors that mean the node refused the transaction before it entered the mempool: nothing was sent, a retry is safe. */
const REFUSED_CODES: ReadonlySet<string> = new Set(["insufficient_gas", "reverted", "user_rejected"])

/** Our own limiter (HTTP 429, code -32005) answers before the node sees the request. Matched by code: a digit pattern would also hit a hex hash. */
function isLimiterRefusal(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === -32005
}
/** The node already has this exact transaction. */
const ALREADY_KNOWN = /already known|known transaction|already imported|already in (the )?(mempool|pool)/i

/** The nonce is taken or the fee is too low for it. If the node does not show our hash, our transaction was not accepted. */
const NONCE_CONFLICT = /nonce too low|nonce too high|underpriced|replacement transaction/i

async function findTransaction(ctx: AdapterContext, txHash: Hex): Promise<"found" | "missing" | "unknown"> {
  let answered = false
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const tx = await ctx.rpc.getTransaction({ hash: txHash })
      if (tx) return "found"
      answered = true
    } catch (e) {
      const name = e instanceof Error ? e.name : ""
      // viem throws TransactionNotFoundError when the node answers null. Any other error says nothing about the transaction.
      if (name === "TransactionNotFoundError") answered = true
      else {
        try {
          await ctx.rpc.getTransactionReceipt({ hash: txHash })
          return "found"
        } catch {
          /* not mined yet */
        }
      }
    }
    if (attempt < 2) await new Promise<void>((resolve) => setTimeout(resolve, 1000))
  }
  return answered ? "missing" : "unknown"
}

/**
 * Broadcast a signed transaction whose hash is known. Returns normally when the node has the transaction (it accepted it,
 * already had it, or shows it after an unclear error). Throws the mapped error when the node refused it. Throws
 * `still_confirming` with the hash when the answer is unclear: the transaction may be on its way.
 */
async function broadcast(ctx: AdapterContext, signed: Hex, txHash: Hex): Promise<void> {
  try {
    await ctx.rpc.sendRawTransaction({ serializedTransaction: signed })
    return
  } catch (e) {
    const err = mapTxError(e)
    const text = `${e instanceof Error ? e.message : ""} ${err.message}`
    if (ALREADY_KNOWN.test(text)) return
    if (REFUSED_CODES.has(err.code)) throw err
    if (isLimiterRefusal(e)) throw new ServiceError("rate_limited", "Too many requests. Nothing was sent.", { cause: e })
    const seen = await findTransaction(ctx, txHash)
    if (seen === "found") return
    // The node answered "unknown transaction" after a plain connection failure: the request never reached the node.
    if (seen === "missing" && (err.code === "network" || NONCE_CONFLICT.test(text))) throw err
    throw new ServiceError("still_confirming", "The network did not confirm that it received the transaction.", { cause: e, detail: { txHash } })
  }
}

/**
 * Prepare, sign, send and confirm one transaction with the active wallet. Checks `receipt.status`.
 * Signs with `ctx.signTransaction` (Turnkey session key). It never uses `@turnkey/viem` `createAccount`.
 * Throws a `ServiceError`. A reverted receipt throws `reverted` with `detail.feeSpent` and `detail.txHash`.
 */
export async function sendTransaction(ctx: AdapterContext, request: TxRequest, io: StepIO): Promise<SentTransaction> {
  let txHash: Hex
  if (io.resumeTxHash) {
    txHash = io.resumeTxHash
    io.report("submitted", txHash)
  } else {
    const from = request.from ?? ctx.getActiveAddress()
    if (!from) throw new ServiceError("unauthenticated", "Log in to send a transaction.")
    io.report("signing")
    txHash = await withSendLock(from, async () => {
      // The plan was built for `from`. If another wallet is active now, sign nothing.
      if (ctx.getActiveAddress()?.toLowerCase() !== from.toLowerCase()) {
        throw new ServiceError("unauthenticated", "The active wallet changed. Nothing was sent.", { retryable: false })
      }
      let signed: Hex
      let hash: Hex
      try {
        const prepared = (await ctx.rpc.prepareTransactionRequest({
          account: from,
          to: request.to,
          data: request.data,
          value: request.value,
          type: "eip1559",
        } as never)) as unknown as PreparedRequest
        const unsigned = serializeTransaction({
          type: "eip1559",
          chainId: ctx.getChainId(),
          nonce: prepared.nonce,
          gas: prepared.gas,
          maxFeePerGas: prepared.maxFeePerGas,
          maxPriorityFeePerGas: prepared.maxPriorityFeePerGas,
          to: request.to,
          value: request.value ?? BigInt(0),
          data: request.data ?? "0x",
        })
        signed = await ctx.signTransaction(unsigned, from)
        hash = keccak256(signed)
      } catch (e) {
        throw mapTxError(e)
      }
      // An abort before the broadcast sends nothing. After it, the transaction is out and the run must report its hash.
      if (io.signal.aborted) throw new DOMException("Aborted", "AbortError")
      try {
        await broadcast(ctx, signed, hash)
      } catch (e) {
        if (isServiceError(e) && (e as ServiceError).code === "still_confirming") io.report("submitted", hash)
        throw e
      }
      return hash
    })
    io.report("submitted", txHash)
  }

  let receipt: TransactionReceipt
  try {
    receipt = await waitForReceipt(ctx, txHash, io)
  } catch (e) {
    const err = mapTxError(e)
    // An abort after the broadcast does not cancel the transaction. Report it as still confirming, with its hash.
    if (err.code === "user_rejected" && io.signal.aborted) {
      throw new ServiceError("still_confirming", "The run stopped while the transaction was confirming.", { cause: e, detail: { txHash } })
    }
    throw err
  }
  const feePaid = formatEther(feeOf(receipt))
  if (receipt.status !== "success") {
    throw new ServiceError("reverted", "The transaction reverted on chain.", { detail: { feeSpent: feePaid, txHash } })
  }
  return { txHash, receipt, feePaid }
}

// ---------------------------------------------------------------------------------------------------------------
// The runner
// ---------------------------------------------------------------------------------------------------------------
export async function runPlan(plan: TxPlan, options: RunOptions = {}): Promise<TxOutcome> {
  const controller = new AbortController()
  const external = options.signal
  const onExternalAbort = () => controller.abort()
  if (external) {
    if (external.aborted) controller.abort()
    else external.addEventListener("abort", onExternalAbort, { once: true })
  }

  const slowMs = options.slowMs ?? TX_CONFIRM_SLOW_MS
  const hardMs = options.hardMs ?? TX_CONFIRM_HARD_MS

  const state: PlanState = options.previous && options.previous.planId === plan.id ? snapshot(options.previous) : initialPlanState(plan)
  const hashes: Hex[] = state.steps.filter((s) => s.status === "confirmed" && s.txHash).map((s) => s.txHash as Hex)

  let startIndex = 0
  const resumeId = options.resume?.stepId
  const fromId = options.from ?? resumeId
  if (fromId) {
    const idx = plan.steps.findIndex((s) => s.id === fromId)
    if (idx >= 0) startIndex = idx
  }
  // Steps at or after the start index run again. Earlier steps keep their status.
  const hasPrevious = !!options.previous && options.previous.planId === plan.id
  for (let i = 0; i < plan.steps.length; i += 1) {
    if (i < startIndex) {
      if (!hasPrevious) state.steps[i] = toStep(plan.steps[i], "skipped")
      continue
    }
    state.steps[i] = toStep(plan.steps[i], "waiting")
  }
  state.status = "running"
  state.slow = false
  state.outcome = null

  const emit = () => {
    state.counter = computeCounter(state.steps, state.activeIndex)
    options.onUpdate?.(snapshot(state))
  }
  const finish = (outcome: TxOutcome, status: PlanStatus): TxOutcome => {
    state.status = status
    state.outcome = outcome
    // On failure, rejection and pending, `activeIndex` stays on the step that stopped the plan ("3 of 3 · Swap failed").
    if (status === "success") state.activeIndex = state.steps.length - 1
    state.slow = status === "pending"
    emit()
    external?.removeEventListener("abort", onExternalAbort)
    return outcome
  }

  emit()

  for (let i = startIndex; i < plan.steps.length; i += 1) {
    const step = plan.steps[i]
    const view = state.steps[i]
    if (controller.signal.aborted) return finish({ kind: "rejected", stepId: step.id, reason: "aborted", retryFrom: step.id }, "rejected")

    let skip = false
    try {
      skip = (await step.skipIf?.()) === true
    } catch {
      skip = false
    }
    if (skip) {
      view.status = "skipped"
      emit()
      continue
    }

    state.activeIndex = i
    view.status = "signing"
    view.error = undefined
    emit()

    const resumeHash = options.resume && options.resume.stepId === step.id ? options.resume.txHash : undefined
    const io: StepIO = {
      signal: controller.signal,
      slowMs,
      hardMs,
      resumeTxHash: resumeHash,
      report(status, txHash) {
        view.status = status
        if (txHash) view.txHash = txHash
        emit()
      },
      onSlow() {
        state.slow = true
        emit()
      },
    }

    try {
      const result = await step.execute(io)
      view.status = "confirmed"
      if (result.txHash) view.txHash = result.txHash
      if (view.txHash) hashes.push(view.txHash)
      if (result.output !== undefined) state.outputs[step.id] = result.output
      state.slow = false
      emit()
    } catch (e) {
      const err = mapTxError(e)
      view.error = toErrorInfo(err)
      if (err.detail.txHash && typeof err.detail.txHash === "string") view.txHash = err.detail.txHash as Hex
      if (err.code === "still_confirming" && view.txHash) {
        return finish({ kind: "pending", stepId: step.id, txHash: view.txHash }, "pending")
      }
      view.status = "failed"
      if (err.code === "user_rejected") {
        const aborted = controller.signal.aborted
        return finish({ kind: "rejected", stepId: step.id, reason: aborted ? "aborted" : "signature", retryFrom: step.id }, "rejected")
      }
      const feeSpent = typeof err.detail.feeSpent === "string" ? err.detail.feeSpent : null
      return finish({ kind: "failed", stepId: step.id, error: toErrorInfo(err), feeSpent, txHash: view.txHash, retryFrom: step.id }, "failed")
    }
  }

  return finish({ kind: "success", txHashes: hashes, outputs: { ...state.outputs } }, "success")
}

// Re-export for adapters: one import path for the write model.
export { toServiceError }
