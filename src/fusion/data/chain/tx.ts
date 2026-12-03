/**
 * Sign, send and confirm. One transaction, one function: `signAndSend`.
 *
 * `signAndSend` = `ctx.signTransaction` (Turnkey `useTurnkey().signTransaction` for the active wallet account, session key,
 * no prompt), then `eth_sendRawTransaction` through `/api/rpc`, then the receipt. A reverted receipt is a failure.
 * It builds on `sendTransaction()` in `../steps.ts`. It never uses `@turnkey/viem` `createAccount` with the parent org id
 * (`src/lib/web3.ts:123`).
 *
 * `chainStep` turns one transaction into a `TxPlanStep` for `makePlan()`.
 */
import type { AdapterContext } from "../contracts/context"
import { sendTransaction, type SentTransaction, type StepIO, type StepResult, type TxPlanStep, type TxRequest, type TxStepKind } from "../steps"
import type { Address, Network } from "../types"
import { scopeContext } from "./network"

export interface SignAndSendOptions {
  /** The network to send on. Default: the network of the chip. Lend and faucet pass "mainnet". */
  network?: Network
}

/**
 * Sign with the active wallet, send, wait for the receipt and check `receipt.status`.
 * Errors are `ServiceError`:
 * - `unauthenticated`, `user_rejected` (cancelled prompt), `insufficient_gas`, `rate_limited`, `network`, `timeout`;
 * - `reverted` with `detail.feeSpent` and `detail.txHash` when the transaction mined and failed;
 * - `reverted` with no `feeSpent` when the node refused it while the app prepared it (nothing was sent);
 * - `still_confirming` with `detail.txHash` after `io.hardMs` without a receipt (the runner turns it into the outcome "pending").
 * `io.report("signing")` runs first and `io.report("submitted", hash)` after the broadcast.
 */
export function signAndSend(ctx: AdapterContext, request: TxRequest, io: StepIO, options: SignAndSendOptions = {}): Promise<SentTransaction> {
  const scoped = options.network ? scopeContext(ctx, options.network) : ctx
  return sendTransaction(scoped, request, io)
}

export interface ChainStepSpec {
  id: string
  kind: TxStepKind
  /** "Approving USDC". */
  label: string
  /** "Approved USDC". */
  doneLabel: string
  /** "Approval failed". */
  failedLabel: string
  /** The network to send on. */
  network: Network
  /** The wallet that signs. Default: the active wallet when the step is created (build time), so a wallet switch later cannot change the signer. */
  from?: Address
  /** Checked right before the step runs. `true` skips it (for example the allowance is already enough). */
  skipIf?: () => Promise<boolean> | boolean
  /** Builds the transaction when the step runs, so a retry reads fresh state. */
  request: () => TxRequest | Promise<TxRequest>
  /** Maps the confirmed transaction to `StepResult.output`. */
  output?: (sent: SentTransaction) => unknown | Promise<unknown>
  /** Rewrites an error before the runner sees it. Return the error to throw. */
  mapError?: (error: unknown) => unknown
}

const NO_REQUEST = { to: "0x0000000000000000000000000000000000000000" } as const satisfies TxRequest

export function chainStep(ctx: AdapterContext, spec: ChainStepSpec): TxPlanStep {
  // Pin the signer now. The plan was built for this wallet and every step of it signs with it (`sendTransaction` refuses otherwise).
  const signer = spec.from ?? ctx.getActiveAddress() ?? undefined
  return {
    id: spec.id,
    kind: spec.kind,
    label: spec.label,
    doneLabel: spec.doneLabel,
    failedLabel: spec.failedLabel,
    skipIf: spec.skipIf,
    async execute(io: StepIO): Promise<StepResult> {
      try {
        // A resumed step (`io.resumeTxHash`) only waits for the old hash. It builds no new request.
        const built: TxRequest = io.resumeTxHash ? NO_REQUEST : await spec.request()
        const request: TxRequest = signer && !built.from ? { ...built, from: signer } : built
        const sent = await signAndSend(ctx, request, io, { network: spec.network })
        const output = spec.output ? await spec.output(sent) : undefined
        return { txHash: sent.txHash, output }
      } catch (error) {
        throw spec.mapError ? spec.mapError(error) : error
      }
    },
  }
}
