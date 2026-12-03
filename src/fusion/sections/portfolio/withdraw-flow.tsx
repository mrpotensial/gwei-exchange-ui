"use client"

/**
 * The Withdraw dialog (desktop) and sheet (mobile): form, review, sending, sent and failed. It is the only review step in the app,
 * because a withdrawal cannot be undone. Boards: G-Transfer, N-Portfolio-Send-Progress, N-Portfolio-Send-Mobile.
 *
 * The send runs through the `portfolio` service plan (`planWithdraw`, step `transfer`). Closing the dialog while it sends does not
 * cancel it: a toast tracks the transaction and its "Retry" button opens the dialog again on the review step (`withdraw-draft.ts`).
 * Withdraw sends MON. When the overlay opens with a `token` prop it sends that ERC-20 instead (the fee is still paid in MON).
 */
import { useEffect, useRef, useState } from "react"
import { getAddress } from "viem"

import {
  ServiceError,
  isAddress,
  sameAddress,
  useActiveAddress,
  useExplorer,
  useNetwork,
  usePlanRunner,
  usePortfolioBalances,
  useRecipientIsContract,
  useService,
  useWithdrawQuote,
  type Address,
  type TxOutcome,
  type WithdrawParams,
} from "@/fusion/data"
import { addDec, cmpDec, mulDec } from "@/fusion/data/decimal-math"
import { cn } from "@/fusion/lib/cn"
import { MISSING, formatAmount, formatUsd, sanitizeAmountInput, shortAddress, splitDim } from "@/fusion/lib/format"
import { useIsDesktop } from "@/fusion/lib/useIsDesktop"
import { overlays } from "@/fusion/state/overlays"
import { Button, IconCheck, IconClose, IconInfo, LinkButton, Segmented, Spinner, TokenIcon, toast } from "@/fusion/ui"

import { DepositView } from "./deposit-view"
import { ModalShell } from "./modal-shell"
import { NETWORK_NAME } from "./util"
import { clearWithdrawDraft, peekWithdrawDraft, saveWithdrawDraft } from "./withdraw-draft"

type Step = "form" | "review" | "sending" | "sent" | "failed"
type Mode = "withdraw" | "deposit"
type Reason = "cancelled" | "rejected" | "insufficient" | "reverted"

const REASON_LONG: Record<Reason, string> = {
  cancelled: "You cancelled the passkey request. Nothing was sent.",
  rejected: "The network rejected this transaction. Nothing was sent.",
  insufficient: "The wallet cannot cover the amount and the network fee. Nothing was sent.",
  reverted: "The transaction failed on the network. The network fee was spent.",
}
const REASON_SHORT: Record<Reason, string> = {
  cancelled: "Passkey request cancelled. Nothing was sent.",
  rejected: "The network rejected it. Nothing was sent.",
  insufficient: "Not enough for the amount and the fee. Nothing was sent.",
  reverted: "It failed on the network. The fee was spent.",
}

function reasonOfError(error: unknown): Reason {
  if (error instanceof ServiceError) {
    if (error.code === "user_rejected") return "cancelled"
    if (error.code === "insufficient_balance" || error.code === "insufficient_gas") return "insufficient"
  }
  return "rejected"
}

/** "100." gives "100". ".5" gives "0.5". Empty stays empty. */
function normalizeAmount(raw: string): string {
  let s = raw.trim()
  if (s === "" || s === ".") return ""
  if (s.startsWith(".")) s = `0${s}`
  if (s.endsWith(".")) s = s.slice(0, -1)
  return s
}

function isPositive(amount: string): boolean {
  return amount !== "" && Number(amount) > 0
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

const NATIVE_RE = /^0x0{40}$/i

/** Why the form refuses a recipient, as the hint under the field. `null` when the dialog can send to it. */
function recipientProblem(to: string, own: Address | null): string | null {
  if (!isAddress(to)) return "Addresses start with 0x and have 40 more characters."
  // EIP-55: mixed case carries a checksum. All lower case or all upper case carries none.
  const hex = to.slice(2)
  if (hex !== hex.toLowerCase() && hex !== hex.toUpperCase() && getAddress(to) !== to) return "Checksum does not match. Check the address for a typo."
  if (NATIVE_RE.test(to)) return "This is the zero address. Funds sent to it are lost."
  if (sameAddress(to, own)) return "This is your active wallet. Enter another address."
  return null
}

export interface WithdrawDialogProps {
  token?: Address
}

export function WithdrawDialog({ token }: WithdrawDialogProps) {
  const desktop = useIsDesktop()
  const mobile = !desktop
  const network = useNetwork()
  const active = useActiveAddress()
  const balances = usePortfolioBalances().data
  const explorer = useExplorer()
  const portfolio = useService("portfolio")

  // The draft from the toast "Retry". Read without clearing: a render can run twice.
  const [draft] = useState(() => peekWithdrawDraft())
  useEffect(() => {
    if (draft) clearWithdrawDraft()
  }, [draft])

  const [mode, setMode] = useState<Mode>("withdraw")
  const [step, setStep] = useState<Step>(draft ? "review" : "form")
  const [amount, setAmount] = useState(draft?.amount ?? "")
  const [recipient, setRecipient] = useState(draft?.to ?? "")
  const [reason, setReason] = useState<Reason>("cancelled")
  const [txHash, setTxHash] = useState<string | null>(null)
  const amountRef = useRef<HTMLInputElement | null>(null)

  // Which token the dialog sends.
  const tokenAddress: Address | undefined = (draft?.token ?? token) && !NATIVE_RE.test((draft?.token ?? token) as string) ? ((draft?.token ?? token) as Address) : undefined
  const rows = balances?.rows ?? []
  const row = tokenAddress ? rows.find((r) => sameAddress(r.token.address, tokenAddress)) : rows.find((r) => r.token.isNative)
  const monRow = rows.find((r) => r.token.isNative)
  const sendsToken = !!tokenAddress && !!row
  const symbol = row?.token.symbol ?? "MON"
  const decimals = row?.token.decimals ?? 18
  const price = row?.price ?? null
  const available = row?.available ?? "0"
  const monAvailable = monRow?.available ?? "0"
  const sendToken: Address | undefined = sendsToken ? tokenAddress : undefined

  // Fee and Max. The fee estimate needs a recipient, so an empty field estimates against the wallet itself.
  const to = recipient.trim()
  const problem = to ? recipientProblem(to, active) : null
  const valid = to !== "" && problem === null
  const amt = normalizeAmount(amount)
  const quoteAmount = useDebounced(isPositive(amt) ? amt : "", 300)
  const quote = useWithdrawQuote((valid ? to : active) as Address | null, quoteAmount || undefined, sendToken)
  const fee = quote.data?.fee?.amount ?? null
  const feeUnavailable = fee === null && !quote.isFetching
  // Max needs the settled quote: without it the field would take the full balance and the fee would push it over.
  const maxPending = quote.isLoading
  const maxValue = quote.data?.max ?? available

  const insufficient = (() => {
    if (!isPositive(amt)) return false
    try {
      if (!sendToken) return cmpDec(addDec(amt, fee ?? "0"), available) > 0
      return cmpDec(amt, available) > 0 || (fee !== null && cmpDec(fee, monAvailable) > 0)
    } catch {
      return false
    }
  })()
  const insufficientSymbol = sendToken && !insufficientToken(amt, available) ? "MON" : symbol
  const blockLabel = !isPositive(amt) ? "Enter amount" : insufficient ? `Insufficient ${insufficientSymbol}` : !to ? "Enter a recipient" : !valid ? "Invalid address" : ""

  const usd = price !== null && isPositive(amt) ? formatUsd(mulDec(amt, price)) : price !== null ? "$0.00" : MISSING
  // The review shows what is sent, to the last decimal of the token: a rounded amount would not match the transfer.
  const amountShown = formatAmount(amt || "0", { maxDecimals: decimals })
  const total = !sendToken && fee !== null ? formatAmount(addDec(amt || "0", fee), { maxDecimals: decimals }) : amountShown
  const recipientShort = valid ? shortAddress(to) : ""

  // Exchange deposit addresses and smart wallets are contracts, so a contract only warns. A failed read says nothing.
  const contract = useRecipientIsContract(valid ? (to as Address) : null)
  const contractNote = valid && contract.data === true ? `This is a contract. Make sure it can receive ${symbol}.` : null

  // The run.
  const buildError = useRef<unknown>(null)
  const runner = usePlanRunner(async (params: WithdrawParams) => {
    buildError.current = null
    try {
      return await portfolio.planWithdraw(params)
    } catch (error) {
      buildError.current = error
      throw error
    }
  })
  const closedRef = useRef(false)
  const toastRef = useRef<string | null>(null)

  const retryFromToast = (draftValue: { to: string; amount: string; token?: Address }) => {
    saveWithdrawDraft(draftValue)
    overlays.open("withdraw", draftValue.token ? { token: draftValue.token } : {})
  }

  const send = () => {
    const sent = { to, amount: amt, token: sendToken }
    const label = `${amountShown} ${symbol}`
    const short = shortAddress(to)
    const finishSent = (hash: string | null) => {
      if (closedRef.current && toastRef.current) {
        toast.update(toastRef.current, {
          kind: "success",
          title: `Withdrew ${label}`,
          line: `To ${short}`,
          actions: hash ? [{ label: "View on explorer", href: explorer.txUrl(hash), external: true }] : undefined,
        })
        return
      }
      setTxHash(hash)
      setStep("sent")
    }
    const finishFailed = (why: Reason, hash: string | null = null) => {
      if (closedRef.current && toastRef.current) {
        toast.update(toastRef.current, {
          kind: "error",
          title: "Withdrawal failed",
          line: REASON_SHORT[why],
          actions: [
            ...(hash ? [{ label: "View on explorer", href: explorer.txUrl(hash), external: true }] : []),
            { label: "Retry", variant: "link" as const, onClick: () => retryFromToast(sent) },
          ],
        })
        return
      }
      setReason(why)
      setTxHash(hash)
      setStep("failed")
    }
    setStep("sending")
    void runner.start({ to: to as Address, amount: amt, token: sendToken }).then((outcome: TxOutcome | null) => {
      if (outcome === null) return finishFailed(reasonOfError(buildError.current))
      if (outcome.kind === "success") return finishSent(outcome.txHashes[0] ?? null)
      if (outcome.kind === "pending") return finishSent(outcome.txHash)
      if (outcome.kind === "rejected") return finishFailed("cancelled")
      // A transaction that was mined and failed spent the fee. Say so, and link it.
      if (outcome.kind === "failed" && (outcome.error.code === "reverted" || outcome.feeSpent !== null)) return finishFailed("reverted", outcome.txHash ?? null)
      return finishFailed("rejected")
    })
  }

  const close = () => {
    if (step === "sending" && !closedRef.current) {
      closedRef.current = true
      toastRef.current = toast.progress({ title: `Withdrawing ${amountShown} ${symbol}`, line: `To ${shortAddress(to)}. Waiting for confirmation.` })
    }
    overlays.close("withdraw")
  }
  const done = () => overlays.close("withdraw")

  const toForm = () => {
    runner.reset()
    setStep("form")
  }
  const toReview = () => {
    runner.reset()
    setStep("review")
  }

  const onPaste = async () => {
    try {
      const text = await navigator.clipboard.readText()
      if (text) setRecipient(text.trim())
    } catch {
      /* The browser blocked the clipboard. The user can paste into the field. */
    }
  }

  // ----- header ------------------------------------------------------------------------------------------------
  const inReview = mode === "withdraw" && (step === "review" || step === "sending")
  const showSegment = desktop && (mode === "deposit" || step === "form")
  const title = inReview ? "Review withdrawal" : mobile ? "Withdraw" : "Transfer"
  const slow = runner.state?.slow === true

  // ----- body --------------------------------------------------------------------------------------------------
  let body: React.ReactNode
  if (mode === "deposit") {
    body = <DepositView layout="desktop" onClose={done} />
  } else if (step === "form") {
    body = (
      <Form
        mobile={mobile}
        amount={amount}
        onAmount={(v) => setAmount(sanitizeAmountInput(v, decimals))}
        amountRef={amountRef}
        symbol={symbol}
        logo={row?.token.logoUrl ?? null}
        balanceText={formatAmount(available, { maxDecimals: 6, minDecimals: 2 })}
        usd={usd}
        maxPending={maxPending}
        onMax={() => {
          if (!maxPending) setAmount(maxValue)
        }}
        recipient={recipient}
        onRecipient={setRecipient}
        onPaste={onPaste}
        placeholder={`0x address on ${NETWORK_NAME[network]}`}
        hint={!to ? `Paste or type the address that will receive ${symbol}.` : (problem ?? contractNote ?? `Valid ${NETWORK_NAME[network]} address.`)}
        blockLabel={blockLabel}
        onReview={toReview}
      />
    )
  } else if (step === "review" || step === "sending") {
    body = (
      <Summary
        mobile={mobile}
        amount={amountShown}
        symbol={symbol}
        logo={row?.token.logoUrl ?? null}
        usd={usd}
        to={valid ? getAddress(to) : ""}
        contractNote={contractNote}
        network={NETWORK_NAME[network]}
        fee={fee}
        feeUnavailable={feeUnavailable}
        onRetryFee={() => void quote.refetch()}
        total={total}
        totalSymbol={sendToken ? symbol : "MON"}
        sending={step === "sending"}
        slow={slow}
        onWithdraw={send}
        onBack={toForm}
      />
    )
  } else if (step === "sent") {
    body = (
      <Result
        mobile={mobile}
        kind="sent"
        title="Withdrawal sent"
        line={`${amountShown} ${symbol} is on its way to ${recipientShort}.`}
        link={txHash ? { label: "View on explorer", href: explorer.txUrl(txHash) } : undefined}
        primary={{ label: "Done", onClick: done }}
      />
    )
  } else {
    body = (
      <Result
        mobile={mobile}
        kind="failed"
        title="Withdrawal failed"
        line={REASON_LONG[reason]}
        link={reason === "reverted" && txHash ? { label: "View on explorer", href: explorer.txUrl(txHash) } : undefined}
        primary={{ label: "Try again", onClick: toReview }}
        secondary={{ label: "Edit details", onClick: toForm }}
      />
    )
  }

  return (
    <ModalShell
      title={mode === "deposit" ? "Transfer" : title}
      onBack={inReview && step === "review" ? toForm : undefined}
      onClose={close}
      closeLabel={step === "sending" ? "Close. The withdrawal continues in the background" : "Close"}
      onOpenAutoFocus={(e) => {
        if (desktop && step === "form") {
          e.preventDefault()
          amountRef.current?.focus()
        }
      }}
    >
      {showSegment && (
        <Segmented
          aria-label="Transfer type"
          size="md"
          stretch
          value={mode === "deposit" ? "deposit" : "withdraw"}
          onValueChange={(v) => {
            setMode(v)
            if (v === "withdraw") setStep("form")
          }}
          options={[
            { value: "deposit", label: "Deposit" },
            { value: "withdraw", label: "Withdraw" },
          ]}
          className="h-11 flex-none"
          itemClassName="h-9"
        />
      )}
      {body}
    </ModalShell>
  )
}

function insufficientToken(amount: string, available: string): boolean {
  try {
    return cmpDec(amount, available) > 0
  } catch {
    return false
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Form
// ---------------------------------------------------------------------------------------------------------------
interface FormProps {
  mobile: boolean
  amount: string
  onAmount: (value: string) => void
  amountRef: React.MutableRefObject<HTMLInputElement | null>
  symbol: string
  logo: string | null
  balanceText: string
  usd: string
  onMax: () => void
  /** The fee quote is still loading: Max does nothing until it settles. */
  maxPending: boolean
  recipient: string
  onRecipient: (value: string) => void
  onPaste: () => void
  placeholder: string
  hint: string
  blockLabel: string
  onReview: () => void
}

function Form(p: FormProps) {
  const { mobile } = p
  return (
    <>
      <div className="flex flex-col gap-2">
        <div className={cn("fu-well flex flex-col gap-1 rounded-fu-block bg-fu-chip px-4", mobile ? "pb-4 pt-2" : "pb-4 pt-3")}>
          <div className={cn("flex items-center justify-between text-fu-13", mobile ? "h-11" : "h-7")}>
            <label htmlFor="withdraw-amount" className="text-fu-text-2">
              Amount
            </label>
            <span className="flex items-center gap-1">
              <span className="text-fu-text-2">{`Balance ${p.balanceText} ${p.symbol}`}</span>
              <button
                type="button"
                onClick={p.onMax}
                aria-disabled={p.maxPending || undefined}
                aria-label="Use maximum, leaving the network fee"
                className={cn(
                  "rounded-fu-pill border-0 bg-fu-hover px-3 font-bold text-fu-text hover:bg-fu-press active:bg-fu-press",
                  p.maxPending && "opacity-60",
                  mobile ? "h-11 text-fu-14" : "h-7 text-fu-13 font-semibold",
                )}
              >
                Max
              </button>
            </span>
          </div>
          <div className={cn("flex items-center justify-between gap-2", mobile ? "h-14" : "h-12")}>
            <input
              id="withdraw-amount"
              data-no-ring=""
              ref={p.amountRef}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={p.amount}
              onChange={(e) => p.onAmount(e.target.value)}
              className={cn("min-w-0 flex-1 border-0 bg-transparent font-bold tabular-nums text-fu-text outline-none placeholder:text-fu-text-2", mobile ? "h-14 text-[40px]" : "h-12 text-[32px]")}
            />
            <span className={cn("flex flex-none items-center gap-2 rounded-fu-pill bg-fu-hover font-bold hover:bg-fu-press", mobile ? "h-11 pl-2 pr-4 text-fu-16" : "h-9 pl-1.5 pr-3 text-fu-14")}>
              <TokenIcon src={p.logo} symbol={p.symbol} size={mobile ? 28 : 24} />
              {p.symbol}
            </span>
          </div>
          <span className={cn("leading-5 text-fu-text-2", mobile ? "text-fu-15" : "text-fu-14")}>{p.usd === MISSING ? MISSING : `≈ ${p.usd}`}</span>
        </div>
        <div className={cn("fu-well flex flex-col rounded-fu-block bg-fu-chip px-4", mobile ? "pb-3" : "gap-1 py-3")}>
          <div className={cn("flex items-center justify-between", mobile ? "h-11" : "h-5")}>
            <label htmlFor="withdraw-to" className="text-fu-13 text-fu-text-2">
              Recipient
            </label>
            {mobile && (
              <button type="button" onClick={p.onPaste} aria-label="Paste an address" className="h-11 rounded-fu-pill border-0 bg-fu-hover px-3 text-fu-14 font-bold text-fu-text hover:bg-fu-press active:bg-fu-press">
                Paste
              </button>
            )}
          </div>
          {mobile ? (
            <textarea
              id="withdraw-to"
              data-no-ring=""
              rows={2}
              autoComplete="off"
              spellCheck={false}
              placeholder={p.placeholder}
              value={p.recipient}
              onChange={(e) => p.onRecipient(e.target.value)}
              className="box-border h-[52px] w-full resize-none break-all border-0 bg-transparent p-0 text-fu-16 font-semibold leading-[26px] text-fu-text outline-none placeholder:text-fu-text-2"
            />
          ) : (
            <div className="flex items-center gap-2">
              <input
                id="withdraw-to"
                data-no-ring=""
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder={p.placeholder}
                value={p.recipient}
                onChange={(e) => p.onRecipient(e.target.value)}
                className="h-10 min-w-0 flex-1 border-0 bg-transparent text-fu-14 font-semibold text-fu-text outline-none placeholder:text-fu-text-2"
              />
              <button type="button" onClick={p.onPaste} aria-label="Paste an address" className="h-8 flex-none rounded-fu-pill border-0 bg-fu-hover px-4 text-fu-13 font-semibold text-fu-text hover:bg-fu-press active:bg-fu-press">
                Paste
              </button>
            </div>
          )}
          <span className={cn("flex items-center text-fu-text-2", mobile ? "min-h-5 text-fu-13 leading-[18px]" : "h-5 text-fu-13")}>{p.hint}</span>
        </div>
      </div>
      <Button
        variant="primary"
        size={mobile ? "2xl" : "xl"}
        fullWidth
        disabled={p.blockLabel !== ""}
        className={cn(mobile && "mt-2 text-fu-17")}
        onClick={p.onReview}
      >
        {p.blockLabel || "Review withdrawal"}
      </Button>
    </>
  )
}

/**
 * A touch tap leaves `:hover` on the control under the finger. The button that takes the place of the tapped one ("Back" under
 * "Review withdrawal") then draws as a filled pill. On mobile the ghost buttons keep no hover fill (the boards draw plain text).
 */
const NO_STICKY_HOVER = "hover:bg-transparent hover:text-fu-text-2"

/** Mobile: an inline text link keeps the line height. A pseudo-element grows its hit area to 44 x 44 (touch rule). */
const HIT_44 = "relative before:absolute before:left-1/2 before:top-1/2 before:h-11 before:w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']"

// ---------------------------------------------------------------------------------------------------------------
// Review and sending
// ---------------------------------------------------------------------------------------------------------------
interface SummaryProps {
  mobile: boolean
  amount: string
  symbol: string
  logo: string | null
  usd: string
  /** The full EIP-55 address. A look-alike address copies the ends, so the review never shortens it. */
  to: string
  contractNote: string | null
  network: string
  fee: string | null
  /** The quote settled with no fee. The send stays open: the network can still take it. */
  feeUnavailable: boolean
  onRetryFee: () => void
  total: string
  totalSymbol: string
  sending: boolean
  slow: boolean
  onWithdraw: () => void
  onBack: () => void
}

function Summary(p: SummaryProps) {
  const { head, tail } = splitDim(p.amount, "decimals")
  const feeText = p.fee !== null ? `≈ ${formatAmount(p.fee, { maxDecimals: 4 })} MON` : p.feeUnavailable ? "Unavailable" : MISSING
  const rows: Array<[string, string, boolean?]> = [
    ["Network", p.network],
    ["Network fee", feeText],
    ["Total", `${p.total} ${p.totalSymbol}`, true],
  ]
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-1 py-2">
        <span className="flex items-center gap-3 text-[40px] font-extrabold leading-[48px] tracking-[-0.02em]">
          <TokenIcon src={p.logo} symbol={p.symbol} size={p.mobile ? 32 : 36} />
          {head}
          <span className="text-fu-text-2">{tail}</span>
          <span className="text-fu-20 font-bold">{p.symbol}</span>
        </span>
        <span className={cn("text-fu-text-2", p.mobile && "text-fu-15")}>{p.usd === MISSING ? MISSING : `≈ ${p.usd}`}</span>
      </div>
      <dl className={cn("m-0 flex flex-col rounded-fu-block px-4 py-1", p.mobile && "text-fu-16", p.sending && "opacity-50")}>
        <div className="flex flex-col gap-1 py-3">
          <dt className="m-0 font-normal text-fu-text-2">Withdraw to</dt>
          <dd className="m-0 break-all leading-6">
            <span className="font-bold">{p.to.slice(0, 6)}</span>
            {p.to.slice(6, -4)}
            <span className="font-bold">{p.to.slice(-4)}</span>
          </dd>
        </div>
        {rows.map(([label, value, strong]) => (
          <div key={label} className="flex h-12 items-center justify-between gap-4">
            <dt className={cn("m-0", strong ? "font-bold" : "font-normal text-fu-text-2")}>{label}</dt>
            <dd className={cn("m-0 text-right", strong ? "font-bold" : "font-semibold")}>{value}</dd>
          </div>
        ))}
      </dl>
      {p.contractNote && <Note>{p.contractNote}</Note>}
      {p.feeUnavailable && (
        <Note>
          Network fee unavailable. You need some MON to send.{" "}
          <LinkButton onClick={p.onRetryFee} className={cn(p.mobile && HIT_44)}>
            Retry
          </LinkButton>
        </Note>
      )}
      {p.sending ? (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            disabled
            aria-busy="true"
            className={cn("flex w-full cursor-progress items-center justify-center gap-2 rounded-fu-pill border-0 bg-fu-chip font-bold text-fu-text", p.mobile ? "h-[52px] text-fu-17 font-extrabold" : "h-12 text-fu-16")}
          >
            <Spinner size={18} />
            Withdrawing…
          </button>
          <span role="status" className={cn("flex items-center justify-center text-fu-text-2", p.mobile ? "h-11 text-fu-15" : "h-10 text-fu-14")}>
            {p.slow ? "Still confirming on Monad" : "Waiting for confirmation on Monad"}
          </span>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <Button variant="primary" size={p.mobile ? "2xl" : "xl"} fullWidth className={cn(p.mobile && "text-fu-17")} onClick={p.onWithdraw}>
            Withdraw
          </Button>
          <Button variant="ghost" size={p.mobile ? "lg" : "md"} fullWidth className={cn(p.mobile && NO_STICKY_HOVER)} onClick={p.onBack}>
            Back
          </Button>
        </div>
      )}
    </div>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mt-2 flex items-start gap-2 px-1 text-fu-13 leading-5 text-fu-text-2">
      <span className="flex flex-none pt-0.5">
        <IconInfo size={16} />
      </span>
      <span>{children}</span>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Result: sent and failed
// ---------------------------------------------------------------------------------------------------------------
interface ResultProps {
  mobile: boolean
  kind: "sent" | "failed"
  title: string
  line: string
  link?: { label: string; href: string }
  primary: { label: string; onClick: () => void }
  secondary?: { label: string; onClick: () => void }
}

function Result(p: ResultProps) {
  const failed = p.kind === "failed"
  const icon = failed ? <IconClose size={p.mobile ? 28 : 22} strokeWidth={2} /> : <IconCheck size={p.mobile ? 28 : 22} strokeWidth={2} />
  return (
    <>
      <div role={failed ? "alert" : "status"} className={cn("flex flex-col items-center gap-2 text-center", p.mobile ? "pb-4 pt-4" : "pt-4")}>
        {p.mobile ? (
          <>
            <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-fu-round">
              {icon}
            </span>
            <span className="text-fu-22 font-bold leading-7">{p.title}</span>
          </>
        ) : (
          <span className="flex items-center gap-2 text-fu-20 font-bold leading-7">
            {icon}
            {p.title}
          </span>
        )}
        <span className={cn("leading-5 text-fu-text-2", p.mobile ? "max-w-[300px] text-fu-15" : "max-w-[360px] text-fu-14")}>{p.line}</span>
        {p.link && (
          <a href={p.link.href} target="_blank" rel="noopener noreferrer" className={cn("flex items-center font-semibold text-fu-text underline underline-offset-[3px]", p.mobile ? "min-h-11 text-fu-15" : "text-fu-14")}>
            {p.link.label}
          </a>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <Button variant="primary" size={p.mobile ? "2xl" : "xl"} fullWidth className={cn(p.mobile && "text-fu-17")} onClick={p.primary.onClick}>
          {p.primary.label}
        </Button>
        {p.secondary && (
          <Button variant="ghost" size={p.mobile ? "lg" : "md"} fullWidth className={cn(p.mobile && NO_STICKY_HOVER)} onClick={p.secondary.onClick}>
            {p.secondary.label}
          </Button>
        )}
      </div>
    </>
  )
}

