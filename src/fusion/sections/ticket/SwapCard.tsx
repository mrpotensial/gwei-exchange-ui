"use client"

/**
 * The Lite swap card: market only, no Buy and Sell, both tokens chosen, the flip button kept. Desktop and mobile draw the same card
 * (design "GWEI Lite Swap v2", SwapCard.dc.html) with the two token cards under it. Desktop centres it and adds the "Pro" button.
 * Mobile is the whole Lite screen: the Gwei mark on top, then the card (its first row holds the Lite and Pro switch, the slippage and
 * refresh) and the token cards, centred in the
 * space above the tab bar. On a phone the card has no panel: the fields sit on the 16px page edges.
 */
import Link from "next/link"
import * as React from "react"

import { cn } from "@/fusion/lib/cn"
import { formatPrice, shortAddress } from "@/fusion/lib/format"
import {
  Button,
  ChangeText,
  Chip,
  CopyButton,
  GweiMark,
  IconAlertTriangle,
  IconArrowRight,
  IconButton,
  IconChevronDown,
  IconFlip,
  IconInfo,
  IconRefresh,
  IconSwapHorizontal,
  IconWallet,
  LinkButton,
  Segmented,
  Skeleton,
  SkeletonGroup,
  Spark,
  TokenChip,
  TokenIcon,
} from "@/fusion/ui"

import type { MarketToken, PairRef } from "@/fusion/data"
import { TicketBoundary } from "./OrderTicket"
import { fmtTyped } from "./fmt"
import {
  BalanceSkeleton,
  DepositLink,
  HintLine,
  PayAmountField,
  PrimaryAction,
  ReceiveText,
  Row,
  SlippagePill,
  StepsBlock,
  ViewSwitch,
  formatNeed,
} from "./parts"
import { useTicket, type TicketLayout, type TicketModel, type TokenView } from "./useTicket"

function balanceText(m: TicketModel, which: "pay" | "receive"): string | null {
  const v = which === "pay" ? m.payBalance : m.receiveBalance
  if (!m.loggedIn || v === null) return null
  const t = which === "pay" ? m.payBalanceText : m.receiveBalanceText
  return `${t} ${which === "pay" ? m.pay.symbol : m.receive.symbol}`
}

/**
 * The kit `lg` well uses the same chip fill and r14 corners as the receive well, with a 28 px label row and a 44 px input row.
 * The selectors reach the kit's label row, input row and input. On a phone both amounts are 28 px, not 36, because the 44 px token chip
 * leaves the row about 150 px and 36 px cuts "2,903.70".
 */
const PAY_WELL = "gap-2.5 rounded-fu-block bg-fu-chip pb-4 pt-3.5 [&>div:first-child]:h-7 [&>div:first-child]:text-fu-13 [&>div:nth-child(2)]:h-11 [&_input]:h-11"

const GAP_TONE = { muted: "text-fu-text-2", caution: "text-fu-hf-caution", down: "text-fu-down" } as const

function PartialNote({ m }: { m: TicketModel }) {
  if (!m.partial) return null
  const amount = fmtTyped(m.partial.amount)
  return (
    <div role="status" className="flex min-h-5 flex-none items-center justify-between gap-2 px-1 text-fu-13">
      <span className="flex min-w-0 items-center gap-1.5 font-semibold text-fu-text">
        <IconInfo size={14} className="flex-none text-fu-text-2" />
        <span className="truncate">{m.desktop ? `Your ${amount} MON is now ${amount} WMON` : `${amount} MON is now WMON`}</span>
      </span>
      {m.desktop ? (
        <LinkButton type="button" tone="muted" className="flex-none text-fu-13" onClick={() => void m.unwrapPartial()} disabled={m.locked}>
          Unwrap to MON
        </LinkButton>
      ) : (
        <Button type="button" variant="secondary" size="lg" className="flex-none text-fu-14" onClick={() => void m.unwrapPartial()} disabled={m.locked}>
          Unwrap to MON
        </Button>
      )}
    </div>
  )
}

// Card -------------------------------------------------------------------------------------------------------------------------

const SHORTCUTS = [
  { key: "half", text: "Half", share: "half" },
  { key: "max", text: "Max", share: "all" },
] as const

function PayWell({ m }: { m: TicketModel }) {
  const payBal = balanceText(m, "pay")
  return (
    <PayAmountField
      size="lg"
      display={m.desktop ? "fixed2" : "grouped"}
      className={cn(PAY_WELL, !m.desktop && "[&_input]:text-fu-28")}
      id="pay-amount"
      label="You pay"
      placeholder="0"
      value={m.amount}
      onValueChange={m.setAmount}
      maxDecimals={m.pay.decimals}
      balance={
        m.balanceLoading ? (
          <BalanceSkeleton />
        ) : payBal ? (
          <span className="flex items-center gap-1.5">
            <IconWallet size={14} />
            <span className="tabular-nums">{payBal}</span>
            {SHORTCUTS.map((c) => (
              <Chip
                key={c.key}
                asChild
                className={cn(
                  "px-2.5 text-fu-12 disabled:opacity-40",
                  // Phone: 13px, and the ::before box makes the tap area 44px high.
                  !m.desktop && "relative text-fu-13 before:absolute before:inset-x-0 before:-inset-y-2 before:content-['']"
                )}
              >
                <button type="button" onClick={() => m.onShortcut(c.key)} disabled={m.chipsOff} aria-label={`Use ${c.share} of your ${m.pay.symbol}`}>
                  {c.text}
                </button>
              </Chip>
            ))}
          </span>
        ) : undefined
      }
      token={<TokenChip symbol={m.pay.symbol} src={m.pay.logoUrl} size="lg" tone="chip" onClick={() => m.chooseToken("pay")} aria-label={`Pay token, ${m.pay.symbol}`} />}
      footer={
        <>
          <div className="h-4 text-fu-13 tabular-nums text-fu-text-2">{m.payUsdText}</div>
          {m.keptMon ? <HintLine className="text-fu-text-2">0.01 MON kept for network fees</HintLine> : null}
        </>
      }
      locked={m.locked || m.pairLoading}
    />
  )
}

function ReceiveWell({ m }: { m: TicketModel }) {
  const recvBal = balanceText(m, "receive")
  return (
    <div className="flex flex-col gap-2.5 rounded-fu-block bg-fu-chip px-4 pb-4 pt-3.5">
      <div className="flex h-7 items-center justify-between gap-2 text-fu-13 text-fu-text-2">
        {/* "Paste address" moved into the token search ("Search name or paste address" with a Paste button). */}
        <span>You receive</span>
        {recvBal ? (
          <span className="flex items-center gap-1.5">
            <IconWallet size={14} />
            <span className="tabular-nums">{recvBal}</span>
          </span>
        ) : null}
      </div>
      <div className="flex h-11 items-center justify-between gap-3">
        <ReceiveText value={m.receiveValue} quoting={m.receiveQuoting} className={m.desktop ? "text-fu-36" : "text-fu-28"} />
        <TokenChip symbol={m.receive.symbol} src={m.receive.logoUrl} size="lg" tone="chip" onClick={() => m.chooseToken("receive")} aria-label={`Receive token, ${m.receive.symbol}`} />
      </div>
      <div className="flex h-4 items-center gap-1.5 text-fu-13 tabular-nums text-fu-text-2">
        {m.receiveUsdText ? <span>{m.receiveUsdText}</span> : null}
        {m.gap ? <span className={GAP_TONE[m.gap.tone]}>({m.gap.text})</span> : null}
      </div>
    </div>
  )
}

/** The rate (a button that turns it round) and the fee with the chevron of the details. */
function Summary({ m, open, onToggle, payFirst, onTurnRate }: { m: TicketModel; open: boolean; onToggle: () => void; payFirst: boolean; onTurnRate: () => void }) {
  const s = m.state
  const rate = payFirst ? m.rateRow : m.rateRowInverse
  const row = "h-[30px]"
  return (
    <div className="flex flex-col px-1 pt-0.5">
      <div className="flex min-h-9 items-center justify-between gap-2 text-fu-13">
        <button
          type="button"
          aria-label={`${rate}, show it the other way round`}
          onClick={onTurnRate}
          className="flex h-8 min-w-0 items-center gap-1.5 border-0 bg-transparent p-0 font-medium tabular-nums text-fu-text"
        >
          <span className="truncate">{rate}</span>
          <IconSwapHorizontal size={14} className="flex-none text-fu-text-2" />
        </button>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="swap-details"
          onClick={onToggle}
          className="flex h-8 flex-none items-center gap-1.5 border-0 bg-transparent px-0.5 font-medium text-fu-text-2"
        >
          Fee {m.feeText}
          <IconChevronDown size={14} className={cn("transition-transform duration-150", open && "rotate-180")} />
        </button>
      </div>
      {open ? (
        <dl id="swap-details" className="m-0 mb-0.5 mt-1 flex flex-col border-0 border-t border-solid border-fu-line pt-1.5">
          {m.impactText ? (
            <Row label={m.impactLabel} className={row}>
              <span className={m.gap ? GAP_TONE[m.gap.tone] : undefined}>{m.impactText}</span>
            </Row>
          ) : null}
          {s.need ? (
            <HintLine className={row}>
              You need {formatNeed(s.need)} {m.pay.symbol} more
            </HintLine>
          ) : m.minReceived ? (
            <Row label="Min. received" className={row}>{m.minReceived}</Row>
          ) : null}
          <Row label="Slippage" className={row}>{m.slippageText}%</Row>
          <Row label="Network fee" className={row}>{m.feeText}</Row>
          {m.routePath ? <Row label="Route" className={row}>{m.routePath}</Row> : null}
          <Row label="Quote" className={row}>
            <span className="font-normal text-fu-text-2">{m.quoteAgeShort}</span>
          </Row>
        </dl>
      ) : null}
    </div>
  )
}

/** The estimate above the max and the route impact that blocks: one line, no explanation. */
function WarningCard({ m }: { m: TicketModel }) {
  const block = m.state.impact === "block"
  return (
    <div role="note" className="flex items-center gap-2.5 rounded-fu-row border border-solid border-fu-down-bar bg-fu-down-fill px-3.5 py-3 text-fu-13 leading-[18px]">
      <IconAlertTriangle size={18} className="flex-none text-fu-down" />
      <strong className="min-w-0 flex-1 font-bold text-fu-text">{block ? `${m.impactLabel} ${m.impactText}` : m.impactNote}</strong>
      {block ? (
        <LinkButton type="button" tone="muted" className="flex-none text-fu-13" onClick={() => m.openSlippage("adjust")}>
          Adjust
        </LinkButton>
      ) : null}
    </div>
  )
}

function LiteCard({ m }: { m: TicketModel }) {
  const s = m.state
  // The card keeps the details choice and the rate direction while a new quote loads. The details start closed.
  const [open, setOpen] = React.useState(false)
  const [payFirst, setPayFirst] = React.useState(false)
  const quoted = m.quoteStatus === "ready" && m.rateRow !== null
  const wrap = m.pairKind !== "swap" && m.receiveValue !== ""
  return (
    <section aria-label="Swap" aria-busy={m.locked || undefined} className={cn("flex flex-none flex-col gap-2", m.desktop && "rounded-fu-panel bg-fu-panel p-3")}>
      {/* Phone: one 44px row on the 16px edges. Lite / Pro, the slippage pill and the refresh circle are all 44px high, so their
          tops, centres and bottoms line up; the refresh circle has a fill so its edge, not just its icon, meets the right edge. */}
      <div className={cn("flex items-center justify-end", m.desktop ? "gap-1 px-1 pb-1.5 pt-1" : "h-11 gap-2")}>
        {m.desktop ? (
          <h2 className="mr-auto pl-1 text-fu-16 font-bold text-fu-text">Swap</h2>
        ) : (
          // Phone: the Lite and Pro switch takes the place of the "Swap" title, next to the controls of the card.
          <Segmented
            aria-label="Trading mode"
            size="mobile"
            className="mr-auto"
            value="lite"
            disabled={m.locked}
            onValueChange={(v) => v === "pro" && m.setTradeView("pro")}
            options={[
              { value: "lite", label: "Lite" },
              { value: "pro", label: "Pro" },
            ]}
          />
        )}
        <SlippagePill m={m} className={m.desktop ? undefined : "h-11 px-4 text-fu-15"} />
        <IconButton
          aria-label="Refresh quote"
          size={m.desktop ? 32 : 44}
          tone={m.desktop ? "ghost" : "chip"}
          onClick={m.refreshQuote}
          disabled={m.locked || !m.quoteWanted}
        >
          <IconRefresh size={m.desktop ? 16 : 20} className={m.quoteRefreshing ? "fu-spin" : undefined} />
        </IconButton>
        {m.desktop ? <ViewSwitch m={m} to="pro" /> : null}
      </div>
      <div className={cn("flex flex-none flex-col gap-2", m.locked && "pointer-events-none opacity-55")} aria-disabled={m.locked || undefined}>
        <PayWell m={m} />
        <div className="relative z-fu-content flex h-0 justify-center">
          <IconButton aria-label="Flip pay and receive tokens" size={40} tone="chip" onClick={m.flip} className="-mt-5 rounded-fu-row shadow-fu-ring-gap">
            <IconFlip size={18} />
          </IconButton>
        </div>
        <ReceiveWell m={m} />
      </div>
      <PartialNote m={m} />
      {m.receiveQuoting ? (
        <SkeletonGroup label="Loading quote" className={cn("flex items-center justify-between px-1", m.desktop ? "h-9" : "h-[38px]")}>
          <Skeleton w={136} />
          <Skeleton w={96} />
        </SkeletonGroup>
      ) : quoted ? (
        <Summary m={m} open={open} onToggle={() => setOpen((v) => !v)} payFirst={payFirst} onTurnRate={() => setPayFirst((v) => !v)} />
      ) : wrap ? (
        <div className="flex min-h-9 items-center justify-between px-1 text-fu-13">
          <span className="font-medium text-fu-text">{m.pairKind === "wrap" ? "Wrap, 1:1" : "Unwrap, 1:1"}</span>
          <span className="font-medium text-fu-text-2">Fee {m.feeText}</span>
        </div>
      ) : null}
      {s.noMon ? (
        <HintLine className="px-1" action={<DepositLink />}>
          You have {s.monHave ?? "0.00"} MON
        </HintLine>
      ) : null}
      {(s.impact === "gap" || s.impact === "block") && m.impactText ? <WarningCard m={m} /> : null}
      <div className="mt-1 flex flex-none flex-col">
        <PrimaryAction m={m} size="3xl" />
      </div>
      {m.steps !== null || s.kind === "submitting" ? <StepsBlock steps={m.steps} size="lite" /> : null}
      {/* Phone: while there is no rate row, keep its 38px (plus the 8px gap) under the button. The token cards then stay put
          when a quote arrives: the rate row takes this space. */}
      {!m.desktop && !m.receiveQuoting && !quoted && !wrap ? <div aria-hidden="true" className="h-[38px] flex-none" /> : null}
    </section>
  )
}

// Token cards ------------------------------------------------------------------------------------------------------------------

/**
 * One token under the card: the symbol opens it in Pro, the address copies, the price and the 24h change show when the market has them.
 * The price shares the symbol line and the change shares the address line. A 216 px card has about 96 px for the address beside a change
 * of 7 characters ("−12.30%"), so the address keeps 4 characters at each end.
 */
function TokenCard({ token, market, href }: { token: TokenView; market: MarketToken | null; href: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5 rounded-fu-block bg-fu-panel p-3">
      <TokenIcon src={token.logoUrl} symbol={token.unknown ? "?" : token.symbol} size={28} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 tabular-nums">
        <div className="flex h-5 items-center justify-between gap-1.5">
          <Link href={href} aria-label={`Open ${token.symbol} in Pro`} className="flex min-w-0 items-center gap-1 text-fu-14 font-bold text-fu-text no-underline">
            <span className="truncate">{token.symbol}</span>
            <IconArrowRight size={12} className="flex-none -rotate-45 text-fu-text-2" />
          </Link>
          {market?.price ? <span className="flex-none text-fu-14 font-bold">{formatPrice(market.price).text}</span> : null}
        </div>
        <div className="flex h-5 items-center justify-between gap-1.5">
          {token.isNative ? (
            <span />
          ) : (
            <span className="flex min-w-0 items-center font-fu-mono text-fu-12 text-fu-text-2">
              <span className="truncate">{shortAddress(token.address, 4, 4)}</span>
              <CopyButton value={token.address} label={`Copy the ${token.symbol} contract address`} iconSize={12} className="h-5 w-5" />
            </span>
          )}
          {market?.price && market.change24h !== null ? <ChangeText value={market.change24h} className="flex-none text-fu-12" /> : null}
        </div>
      </div>
    </div>
  )
}

/** Phone token card: symbol and address on the left, the 7 day mini chart (the Markets one) in the middle, price and 24h change on the right. */
function MobileTokenCard({ token, market, href }: { token: TokenView; market: MarketToken | null; href: string }) {
  const spark = market?.spark7d && market.spark7d.length > 1 ? market.spark7d : null
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-fu-block bg-fu-panel px-4 py-3">
      <TokenIcon src={token.logoUrl} symbol={token.unknown ? "?" : token.symbol} size={36} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <Link href={href} aria-label={`Open ${token.symbol} in Pro`} className="flex min-w-0 items-center gap-1 text-fu-15 font-bold text-fu-text no-underline">
          <span className="truncate">{token.symbol}</span>
          <IconArrowRight size={12} className="flex-none -rotate-45 text-fu-text-2" />
        </Link>
        {token.isNative ? null : (
          <span className="flex min-w-0 items-center font-fu-mono text-fu-12 text-fu-text-2">
            <span className="truncate">{shortAddress(token.address, 4, 4)}</span>
            <CopyButton value={token.address} label={`Copy the ${token.symbol} contract address`} iconSize={12} className="h-5 w-5" />
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 justify-center">{spark ? <Spark series={spark} width={72} height={28} pad={4} /> : null}</div>
      <div className="flex flex-none flex-col items-end gap-0.5 tabular-nums">
        {market?.price ? <span className="text-fu-15 font-bold">{formatPrice(market.price).text}</span> : null}
        {market?.price && market.change24h !== null ? <ChangeText value={market.change24h} className="text-fu-13 font-bold" /> : null}
      </div>
    </div>
  )
}

/** Two columns on desktop. A phone stacks them, each with a mini chart. */
function TokenCards({ m }: { m: TicketModel }) {
  const Card = m.desktop ? TokenCard : MobileTokenCard
  return (
    <div className={cn("grid gap-2", m.desktop && "grid-cols-2")}>
      <Card token={m.pay} market={m.payMarket} href={m.proHref(m.pay)} />
      <Card token={m.receive} market={m.receiveMarket} href={m.proHref(m.receive)} />
    </div>
  )
}

// Layouts ------------------------------------------------------------------------------------------------------------------------

function DesktopCard({ m }: { m: TicketModel }) {
  return (
    <div className="flex w-[440px] max-w-full flex-none flex-col gap-3">
      <LiteCard m={m} />
      <TokenCards m={m} />
    </div>
  )
}

function MobileScreen({ m }: { m: TicketModel }) {
  return (
    <div className="flex flex-1 flex-col px-4 pt-2">
      <header className="flex h-11 flex-none items-center">
        <GweiMark width={32} />
      </header>
      {/* my-auto centres the card and the token cards between the top row and the tab bar, and still scrolls when they do not fit. */}
      <div className="my-auto flex flex-none flex-col gap-3 py-3">
        <LiteCard m={m} />
        <TokenCards m={m} />
      </div>
    </div>
  )
}

// Entry --------------------------------------------------------------------------------------------------------------------------------

function LiteInner({ pair, layout }: { pair: PairRef; layout: TicketLayout }) {
  const m = useTicket({ pair, layout, mode: "lite" })
  return layout === "desktop" ? <DesktopCard m={m} /> : <MobileScreen m={m} />
}

/** The Lite swap card. The Trade section mounts it when the view is Lite. */
export function SwapCard({ pair, layout }: { pair: PairRef; layout: TicketLayout }) {
  return (
    <TicketBoundary layout={layout}>
      <LiteInner pair={pair} layout={layout} />
    </TicketBoundary>
  )
}
