"use client"

/**
 * The Balances tab: list and grid, desktop and mobile. Also the shared empty, error and loading blocks of the section tabs.
 * Rows show the total of the token ("2,480.00"), the price and the USD value. Funds held by an open limit order show
 * "100.00 in orders" under the amount (N-Portfolio-Tables). The APY column stays empty: no source gives a true APY.
 */
import Link from "next/link"

import type { BalanceRow } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { MISSING, formatAmount, formatFixed, formatUsd, isZero } from "@/fusion/lib/format"
import { tradePath } from "@/fusion/shell"
import { openWithdraw } from "@/fusion/state/overlays"
import { Button, IconArrowUp, IconButton, IconInbox, PriceText, Skeleton, Th, TableScroll, Tr, Td, TokenIcon } from "@/fusion/ui"

import { DOTS } from "./util"

/** "2,480.00". A balance under 0.01 keeps its digits so it never reads "0.00". */
export function formatQty(value: string): string {
  const n = Number(value)
  if (n > 0 && n < 0.01) return formatAmount(value, { maxDecimals: 6 })
  return formatFixed(value, 2)
}

function inOrdersText(row: BalanceRow, hidden: boolean): string | null {
  if (isZero(row.inOrders)) return null
  return `${hidden ? DOTS : formatFixed(row.inOrders, 2)} in orders`
}

function tradeHref(row: BalanceRow): string {
  return tradePath(row.token.isNative ? "MON" : row.token.address)
}

/** A stablecoin that trades within 0.5% of $1 shows "$1.00", as the boards do. Other prices follow `PriceText`. */
function PriceCell({ price }: { price: string | null }) {
  if (price === null) return <>{MISSING}</>
  const n = Number(price)
  if (n >= 0.995 && n <= 1.005) return <PriceText value={price} decimals={2} />
  return <PriceText value={price} />
}

function usdText(row: BalanceRow, hidden: boolean): string {
  if (hidden) return DOTS
  return row.usd === null ? MISSING : formatUsd(row.usd)
}

function TestTag() {
  return <span className="ml-2 inline-flex h-5 items-center rounded-fu-pill bg-fu-chip px-2 text-fu-12 font-semibold text-fu-text-2">Test token</span>
}

const DESKTOP_COLS = "minmax(180px,1.6fr) 1fr 1fr 1fr 72px 168px"

export interface BalancesProps {
  rows: BalanceRow[]
  hidden: boolean
  view: "list" | "grid"
  /** Rows fade to 60% while the tab refreshes. */
  refreshing?: boolean
}

/** Desktop list, header and rows. */
function DesktopList({ rows, hidden, refreshing }: Omit<BalancesProps, "view">) {
  return (
    <TableScroll cols={DESKTOP_COLS} aria-label="Balances" rowCount={rows.length}>
      <div role="rowgroup" className="sticky top-0 z-fu-sticky bg-fu-ground">
        <div role="row" className="grid h-9 items-center gap-x-4 rounded-[10px] bg-[color:var(--fu-table-head,var(--panel))] px-2" style={{ gridTemplateColumns: DESKTOP_COLS }}>
          <Th>Asset</Th>
          <Th align="right">Balance</Th>
          <Th align="right">Price</Th>
          <Th align="right">USD value</Th>
          <Th align="right">APY</Th>
          <span />
        </div>
      </div>
      <div className={cn("flex flex-col transition-opacity", refreshing && "opacity-60")}>
        {rows.map((r) => {
          const orders = inOrdersText(r, hidden)
          return (
            <Tr key={r.token.address} height={64} radius="block" px={8} gap={16} hoverTone="panel">
              <Td className="gap-3">
                <TokenIcon src={r.token.logoUrl} symbol={r.token.symbol} size={36} />
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-bold">
                    {r.token.symbol}
                    {r.token.isTest && <TestTag />}
                  </span>
                  <span className="truncate text-fu-13 leading-4 text-fu-text-2">{r.token.name}</span>
                </div>
              </Td>
              <Td align="right" truncate={false}>
                <div className="flex flex-col items-end">
                  <span className="font-semibold">{hidden ? DOTS : formatQty(r.balance)}</span>
                  {orders && <span className="text-fu-13 leading-4 text-fu-text-2">{orders}</span>}
                </div>
              </Td>
              <Td align="right">
                <PriceCell price={r.price} />
              </Td>
              <Td align="right" className="font-semibold">
                {usdText(r, hidden)}
              </Td>
              <Td align="right" muted>
                {MISSING}
              </Td>
              <Td align="right" interactive className="gap-2">
                {!r.token.isTest && (
                  <Button asChild variant="secondary" size="sm">
                    <Link href={tradeHref(r)} aria-label={`Trade ${r.token.symbol}`}>
                      Trade
                    </Link>
                  </Button>
                )}
                <Button variant="secondary" size="sm" aria-label={`Withdraw ${r.token.symbol}`} onClick={() => openWithdraw({ token: r.token.address })}>
                  Withdraw
                </Button>
              </Td>
            </Tr>
          )
        })}
      </div>
    </TableScroll>
  )
}

/** Desktop grid: 4 cards in a row. */
function DesktopGrid({ rows, hidden, refreshing }: Omit<BalancesProps, "view">) {
  return (
    <div className={cn("grid min-h-0 flex-1 grid-cols-4 content-start gap-2 overflow-y-auto transition-opacity", refreshing && "opacity-60")}>
      {rows.map((r) => {
        const orders = inOrdersText(r, hidden)
        const sub = `${usdText(r, hidden)}${orders ? ` · ${orders}` : ""}`
        return (
          <div key={r.token.address} className="flex flex-col gap-4 rounded-fu-block bg-fu-panel p-4">
            <div className="flex items-center gap-3">
              <TokenIcon src={r.token.logoUrl} symbol={r.token.symbol} size={36} />
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-bold">{r.token.symbol}</span>
                <span className="truncate text-fu-13 leading-4 text-fu-text-2">{r.token.name}</span>
              </div>
            </div>
            <div className="flex flex-col">
              <span className="text-fu-24 font-bold">{hidden ? DOTS : formatQty(r.balance)}</span>
              <span className="text-fu-text-2">{sub}</span>
            </div>
            <div className="flex gap-2">
              {!r.token.isTest && (
                <Button asChild variant="secondary" size="sm" className="flex-1">
                  <Link href={tradeHref(r)} aria-label={`Trade ${r.token.symbol}`}>
                    Trade
                  </Link>
                </Button>
              )}
              <Button variant="secondary" size="sm" className="flex-1" aria-label={`Withdraw ${r.token.symbol}`} onClick={() => openWithdraw({ token: r.token.address })}>
                Withdraw
              </Button>
            </div>
          </div>
        )
      })}
    </div>
  )
}

/**
 * Mobile list: a 72px row for each token, on the 16px page edges. The row opens Trade. The arrow button opens Withdraw with the
 * token. The name starts 16px after the 40px logo (72px from the screen edge, the same column as the wallet address). The value
 * lines up with the name, also when the row has an "in orders" line.
 */
function MobileList({ rows, hidden, refreshing }: Omit<BalancesProps, "view">) {
  return (
    <div className={cn("flex flex-col transition-opacity", refreshing && "opacity-60")}>
      {rows.map((r) => {
        const orders = inOrdersText(r, hidden)
        const body = (
          <>
            <TokenIcon src={r.token.logoUrl} symbol={r.token.symbol} size={40} />
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-fu-16 font-semibold leading-5">
                  {r.token.symbol}
                  {r.token.isTest && <TestTag />}
                </span>
                <span className="text-fu-13 leading-4 text-fu-text-2">{`${hidden ? DOTS : formatQty(r.balance)} ${r.token.symbol}`}</span>
                {orders && <span className="text-fu-13 leading-4 text-fu-text-2">{orders}</span>}
              </div>
              <div className="flex flex-none flex-col items-end">
                <span className="text-fu-16 font-semibold leading-5">{usdText(r, hidden)}</span>
                <span className="text-fu-13 leading-4 text-fu-text-2"><PriceCell price={r.price} /></span>
              </div>
            </div>
          </>
        )
        const cls = "-mx-2 box-border flex min-h-[72px] min-w-0 flex-1 items-center gap-4 rounded-fu-block px-2 hover:bg-fu-panel"
        return (
          <div key={r.token.address} className="flex items-center gap-2">
            {r.token.isTest ? (
              <div className={cls}>{body}</div>
            ) : (
              <Link href={tradeHref(r)} aria-label={`Trade ${r.token.symbol}`} className={cn(cls, "text-fu-text no-underline")}>
                {body}
              </Link>
            )}
            {/* Looks 36px; the ::before box keeps a 44px tap area. */}
            <IconButton
              aria-label={`Withdraw ${r.token.symbol}`}
              size={44}
              tone="chip"
              className="relative h-9 w-9 before:absolute before:-inset-1 before:content-['']"
              onClick={() => openWithdraw({ token: r.token.address })}
            >
              <IconArrowUp size={18} />
            </IconButton>
          </div>
        )
      })}
    </div>
  )
}

/** Mobile grid: 2 cards in a row. Withdraw is a full-width button: the list's 44px chip would cut the symbol in a 120px card. */
function MobileGrid({ rows, hidden, refreshing }: Omit<BalancesProps, "view">) {
  return (
    <div className={cn("grid grid-cols-2 gap-2 transition-opacity", refreshing && "opacity-60")}>
      {rows.map((r) => (
        <div key={r.token.address} className="flex flex-col gap-3 rounded-fu-block bg-fu-panel p-4">
          <div className="flex items-center gap-2">
            <TokenIcon src={r.token.logoUrl} symbol={r.token.symbol} size={32} />
            <span className="truncate font-bold">{r.token.symbol}</span>
          </div>
          <div className="flex flex-col">
            <span className="text-fu-20 font-bold leading-7">{usdText(r, hidden)}</span>
            <span className="text-fu-13 leading-4 text-fu-text-2">{`${hidden ? DOTS : formatQty(r.balance)} ${r.token.symbol}`}</span>
            {inOrdersText(r, hidden) && <span className="text-fu-13 leading-4 text-fu-text-2">{inOrdersText(r, hidden)}</span>}
          </div>
          <Button variant="secondary" size="lg" fullWidth className="mt-auto" aria-label={`Withdraw ${r.token.symbol}`} onClick={() => openWithdraw({ token: r.token.address })}>
            Withdraw
          </Button>
        </div>
      ))}
    </div>
  )
}

export function BalancesList({ layout, ...props }: BalancesProps & { layout: "desktop" | "mobile" }) {
  if (layout === "desktop") return props.view === "grid" ? <DesktopGrid {...props} /> : <DesktopList {...props} />
  return props.view === "grid" ? <MobileGrid {...props} /> : <MobileList {...props} />
}

// ---------------------------------------------------------------------------------------------------------------
// Loading, empty and error blocks
// ---------------------------------------------------------------------------------------------------------------
/** Skeleton rows of the Balances tab. */
export function BalancesSkeleton({ layout }: { layout: "desktop" | "mobile" }) {
  if (layout === "mobile") {
    return (
      <div role="status" aria-busy="true" aria-label="Loading balances" className="flex flex-col gap-1">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex h-[72px] items-center gap-2">
            <div className="flex flex-1 items-center gap-3">
              <Skeleton circle w={40} />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton w={56} h={12} faint />
                <Skeleton w={96} h={10} faint />
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <Skeleton w={64} h={12} faint />
                <Skeleton w={48} h={10} faint />
              </div>
            </div>
            <Skeleton circle w={44} />
          </div>
        ))}
      </div>
    )
  }
  return (
    <div role="status" aria-busy="true" aria-label="Loading balances" className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="grid h-9 flex-none items-center gap-x-4 rounded-[10px] bg-[color:var(--fu-table-head,var(--panel))] px-2 text-fu-13 text-fu-text-2" style={{ gridTemplateColumns: DESKTOP_COLS }}>
        <span>Asset</span>
        <span className="text-right">Balance</span>
        <span className="text-right">Price</span>
        <span className="text-right">USD value</span>
        <span className="text-right">APY</span>
        <span />
      </div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="grid h-16 flex-none items-center gap-x-4 px-2" style={{ gridTemplateColumns: DESKTOP_COLS }}>
          <div className="flex items-center gap-3">
            <Skeleton circle w={36} faint />
            <div className="flex flex-col gap-1.5">
              <Skeleton w={64} h={14} faint />
              <Skeleton w={96} h={12} faint />
            </div>
          </div>
          <div className="flex justify-end">
            <Skeleton w={72} h={14} faint />
          </div>
          <div className="flex justify-end">
            <Skeleton w={56} h={14} faint />
          </div>
          <div className="flex justify-end">
            <Skeleton w={64} h={14} faint />
          </div>
          <span />
          <span />
        </div>
      ))}
    </div>
  )
}

export interface EmptyBlockProps {
  title: string
  body: string
  action?: { label: string; onClick?: () => void; href?: string }
  layout: "desktop" | "mobile"
}

/** Centred empty state of a tab: icon, title, body and an optional secondary button. */
export function EmptyBlock({ title, body, action, layout }: EmptyBlockProps) {
  const mobile = layout === "mobile"
  const button = action ? (
    action.href ? (
      <Button asChild variant="secondary" size={mobile ? "lg" : "md"} className={cn(mobile ? "mt-3 px-6" : "mt-2 h-9 px-5")}>
        <Link href={action.href}>{action.label}</Link>
      </Button>
    ) : (
      <Button variant="secondary" size={mobile ? "lg" : "md"} className={cn(mobile ? "mt-3 px-6" : "mt-2 h-9 px-5")} onClick={action.onClick}>
        {action.label}
      </Button>
    )
  ) : null
  return (
    <div className={cn("flex flex-col items-center text-center", mobile ? "gap-1 px-4 py-6" : "min-h-0 flex-1 justify-center gap-2")}>
      <span className="flex text-fu-text-2">
        <IconInbox size={24} />
      </span>
      <span className="text-fu-16 font-semibold leading-6">{title}</span>
      <span className="text-fu-14 leading-5 text-fu-text-2">{body}</span>
      {button}
    </div>
  )
}

/** "Couldn't load balances". Grey icon, no red. */
export function ErrorBlock({ title, body, onRetry, layout }: { title: string; body: string; onRetry: () => void; layout: "desktop" | "mobile" }) {
  const mobile = layout === "mobile"
  return (
    <div role="alert" className={cn("flex flex-col items-center text-center", mobile ? "gap-1 px-4 py-6" : "min-h-0 flex-1 justify-center gap-2")}>
      <span className="flex text-fu-text-2">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7.5v5.5M12 16.5h.01" />
        </svg>
      </span>
      <span className="text-fu-16 font-semibold leading-6">{title}</span>
      <span className="text-fu-14 leading-5 text-fu-text-2">{body}</span>
      <Button variant="secondary" size={mobile ? "lg" : "md"} className={cn(mobile ? "mt-3 px-6" : "mt-2 h-9 px-5")} onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}
