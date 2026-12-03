"use client"

/**
 * The Lending tab: the summary (Supplied, Earning, Borrowed, Can borrow, Health factor), the sub tabs "Your supplies" and
 * "Your borrows", and the rows. Data: `useLendPosition` and `useLendMarkets`. The "Example data" tag shows only while the
 * rates are example rates (mock mode). The lend withdraw and repay buttons open the Lend detail page.
 */
import Link from "next/link"
import { useState } from "react"

import { useLendMarkets, useLendPosition, type LendMarket, type ReserveBalance } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { MISSING, formatFixed, formatPct, formatUsd, isZero } from "@/fusion/lib/format"
import { Button, HealthFactor, Skeleton, TokenIcon, Th, TableScroll, Tr, Td } from "@/fusion/ui"

import { EMPTY_COPY } from "./util"
import { DOTS } from "./util"
import { EmptyBlock, ErrorBlock } from "./balances"

const COLS = "minmax(180px,1.6fr) 1fr 1fr 1fr 1fr 120px"

function ExampleTag() {
  return <span className="inline-flex h-6 flex-none items-center rounded-fu-pill bg-fu-chip px-3 text-fu-13 font-semibold text-fu-text-2">Example data</span>
}

function collateralText(state: ReserveBalance["collateral"]): string {
  return state === "on" ? "Yes" : state === "off" ? "No" : MISSING
}

function apyText(value: number): string {
  return formatPct(value, { sign: false })
}

interface LendingProps {
  layout: "desktop" | "mobile"
  view: "list" | "grid"
  hidden: boolean
}

type SubTab = "sup" | "bor"

function Stat({ label, value, border }: { label: string; value: React.ReactNode; border?: boolean }) {
  return (
    <div className={cn("flex min-w-0 flex-1 flex-col justify-center gap-0.5", border && "border-l border-solid border-fu-line-strong pl-6")}>
      <span className="text-fu-13 leading-4 text-fu-text-2">{label}</span>
      <span className="whitespace-nowrap text-fu-18 font-bold leading-6">{value}</span>
    </div>
  )
}

function SubTabs({ tab, onTab, supplies, borrows, mobile }: { tab: SubTab; onTab: (t: SubTab) => void; supplies: number; borrows: number; mobile?: boolean }) {
  const items: Array<{ value: SubTab; label: string; count: number }> = [
    { value: "sup", label: "Your supplies", count: supplies },
    { value: "bor", label: "Your borrows", count: borrows },
  ]
  return (
    <div role="tablist" aria-label="Lending positions" className={cn("flex flex-none items-center", mobile ? "gap-2" : "h-7 gap-1")}>
      {items.map((i) => {
        const selected = tab === i.value
        return (
          <button
            key={i.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onTab(i.value)}
            className={cn(
              "inline-flex items-center gap-2 whitespace-nowrap rounded-fu-pill border-0 font-semibold",
              mobile ? "h-11 px-4 text-fu-15" : "h-7 px-3 text-fu-13",
              selected ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:bg-fu-chip hover:text-fu-text",
            )}
          >
            {i.label}
            <span className="font-medium">{i.count}</span>
          </button>
        )
      })}
    </div>
  )
}

function marketOf(markets: readonly LendMarket[] | undefined, symbol: string): LendMarket | undefined {
  return markets?.find((m) => m.symbol.toLowerCase() === symbol.toLowerCase())
}

export function LendingSection({ layout, view, hidden }: LendingProps) {
  const position = useLendPosition()
  const marketsQuery = useLendMarkets()
  const [tab, setTab] = useState<SubTab>("sup")
  const mobile = layout === "mobile"
  const example = marketsQuery.data?.isExampleRates === true
  const data = position.data

  const card = (node: React.ReactNode) => (mobile ? <section className="flex-none rounded-fu-panel bg-fu-panel p-4">{node}</section> : node)

  if (position.isPending) {
    return (
      <div role="status" aria-busy="true" aria-label="Loading lending" className={cn("flex flex-col gap-2", !mobile && "min-h-0 flex-1")}>
        <Skeleton w="100%" h={mobile ? 120 : 64} faint className="rounded-fu-block" />
        <Skeleton w="100%" h={mobile ? 96 : 56} faint className="rounded-fu-block" />
      </div>
    )
  }
  if (position.isError || !data) {
    return card(<ErrorBlock layout={layout} title="Couldn’t load lending" body="Your funds are safe. This is a display problem." onRetry={() => void position.refetch()} />)
  }

  const supplies = data.reserves.filter((r) => !isZero(r.supplied))
  const borrows = data.reserves.filter((r) => !isZero(r.borrowed))
  if (supplies.length === 0 && borrows.length === 0) {
    return card(<EmptyBlock layout={layout} title={EMPTY_COPY.lending.title} body={EMPTY_COPY.lending.body} action={{ label: "Go to Lending", href: "/lend" }} />)
  }

  const money = (v: string) => (hidden ? DOTS : formatUsd(v))
  const rows = tab === "sup" ? supplies : borrows
  const markets = marketsQuery.data?.markets
  const hf = <HealthFactor variant="inline" value={data.healthFactor === null ? null : Number(data.healthFactor)} hideTier={false} className="text-fu-18 font-bold" />

  const rowAction = (r: ReserveBalance) => {
    const label = tab === "sup" ? "Withdraw" : "Repay"
    const href = `/lend/${r.symbol}?action=${tab === "sup" ? "withdraw" : "repay"}`
    return { label, href }
  }

  const empty =
    tab === "sup" ? (
      <div className={cn("flex items-center justify-center gap-3 text-fu-text-2", mobile ? "flex-col rounded-fu-panel bg-fu-panel px-4 py-6 text-fu-15" : "min-h-0 flex-1 text-fu-14")}>
        <span>You have no open supplies.</span>
        <Button asChild variant="secondary" size={mobile ? "lg" : "sm"} className={mobile ? "px-5" : undefined}>
          <Link href="/lend">Supply assets</Link>
        </Button>
      </div>
    ) : (
      <div className={cn("flex items-center justify-center gap-3 text-fu-text-2", mobile ? "flex-col rounded-fu-panel bg-fu-panel px-4 py-6 text-fu-15" : "min-h-0 flex-1 text-fu-14")}>
        <span>You have no open borrows.</span>
        <Button asChild variant="secondary" size={mobile ? "lg" : "sm"} className={mobile ? "px-5" : undefined}>
          <Link href="/lend">Borrow assets</Link>
        </Button>
      </div>
    )

  if (mobile) {
    return (
      <>
        <section aria-label="Your lending" className="flex flex-none flex-col gap-3 rounded-fu-panel bg-fu-panel p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-fu-17 font-bold leading-6">Your lending</span>
            {example && <ExampleTag />}
          </div>
          <div className="flex">
            <div className="flex flex-1 flex-col">
              <span className="text-fu-13 leading-4 text-fu-text-2">Supplied</span>
              <span className="text-fu-28 font-bold">{money(data.supplied)}</span>
              <span className="text-fu-14 leading-5 text-fu-text-2">Earning {data.earningApy === null ? MISSING : apyText(data.earningApy)}</span>
            </div>
            <div className="flex flex-1 flex-col">
              <span className="text-fu-13 leading-4 text-fu-text-2">Borrowed</span>
              <span className="text-fu-28 font-bold">{money(data.borrowed)}</span>
              <span className="text-fu-14 leading-5 text-fu-text-2">Can borrow {money(data.canBorrow)}</span>
            </div>
          </div>
          <div className="h-px bg-fu-line" />
          <HealthFactor variant="row" value={data.healthFactor === null ? null : Number(data.healthFactor)} />
        </section>
        <SubTabs mobile tab={tab} onTab={setTab} supplies={supplies.length} borrows={borrows.length} />
        {rows.length === 0 ? (
          empty
        ) : (
          rows.map((r) => {
            const market = marketOf(markets, r.symbol)
            const action = rowAction(r)
            const tokens = tab === "sup" ? r.supplied : r.borrowed
            const usd = tab === "sup" ? r.suppliedUsd : r.borrowedUsd
            return (
              <section key={r.symbol} aria-label={tab === "sup" ? "Your supplies" : "Your borrows"} className="flex flex-none flex-col gap-3 rounded-fu-panel bg-fu-panel p-4">
                <div className="flex items-center gap-3">
                  <TokenIcon src={market?.logoUrl} symbol={r.symbol} size={40} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="text-fu-16 font-semibold leading-5">{r.symbol}</span>
                    <span className="text-fu-13 leading-4 text-fu-text-2">APY {apyText(tab === "sup" ? r.supplyApy : r.borrowApy)}</span>
                  </div>
                  <div className="flex flex-col items-end">
                    <span className="text-fu-16 font-semibold leading-5">{hidden ? DOTS : formatFixed(tokens, 2)}</span>
                    <span className="text-fu-13 leading-4 text-fu-text-2">{money(usd)}</span>
                  </div>
                </div>
                {tab === "sup" && (
                  <div className="flex h-8 items-center justify-between text-fu-14">
                    <span className="text-fu-text-2">Used as collateral</span>
                    <span className="font-semibold">{collateralText(r.collateral)}</span>
                  </div>
                )}
                <Button asChild variant="secondary" size="lg" fullWidth>
                  <Link href={action.href} aria-label={`${action.label} ${r.symbol}`}>
                    {action.label}
                  </Link>
                </Button>
              </section>
            )
          })
        )}
      </>
    )
  }

  // Desktop
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div role="group" aria-label="Your lending" className="flex h-16 flex-none items-center gap-6 rounded-fu-block bg-fu-panel px-5">
        <Stat label="Supplied" value={money(data.supplied)} />
        <Stat label="Earning" value={data.earningApy === null ? MISSING : apyText(data.earningApy)} border />
        <Stat label="Borrowed" value={money(data.borrowed)} border />
        <Stat label="Can borrow" value={money(data.canBorrow)} border />
        <Stat label="Health factor" value={hf} border />
        {example && <ExampleTag />}
      </div>
      <SubTabs tab={tab} onTab={setTab} supplies={supplies.length} borrows={borrows.length} />
      {rows.length === 0 ? (
        empty
      ) : view === "grid" ? (
        <div className="grid min-h-0 flex-1 grid-cols-4 content-start gap-2 overflow-y-auto">
          {rows.map((r) => {
            const market = marketOf(markets, r.symbol)
            const action = rowAction(r)
            const tokens = tab === "sup" ? r.supplied : r.borrowed
            const usd = tab === "sup" ? r.suppliedUsd : r.borrowedUsd
            return (
              <div key={r.symbol} className="flex flex-col gap-2 rounded-fu-block bg-fu-panel px-4 py-3">
                <div className="flex h-7 items-center gap-2">
                  <TokenIcon src={market?.logoUrl} symbol={r.symbol} size={28} />
                  <span className="min-w-0 flex-1 truncate font-bold">{r.symbol}</span>
                  <span className="text-fu-13 text-fu-text-2">APY {apyText(tab === "sup" ? r.supplyApy : r.borrowApy)}</span>
                </div>
                <div className="flex items-end justify-between gap-2">
                  <div className="flex min-w-0 flex-col">
                    <span className="text-fu-20 font-bold leading-7">{hidden ? DOTS : formatFixed(tokens, 2)}</span>
                    <span className="whitespace-nowrap text-fu-13 leading-4 text-fu-text-2">
                      {money(usd)}
                      {tab === "sup" ? ` · ${collateralText(r.collateral) === "Yes" ? "Collateral" : "Not collateral"}` : ""}
                    </span>
                  </div>
                  <Button asChild variant="secondary" size="sm">
                    <Link href={action.href} aria-label={`${action.label} ${r.symbol}`}>
                      {action.label}
                    </Link>
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <TableScroll cols={COLS} aria-label={tab === "sup" ? "Your supplies" : "Your borrows"} rowCount={rows.length}>
          <div role="rowgroup" className="sticky top-0 z-fu-sticky bg-fu-ground">
            <div role="row" className="grid h-6 items-center gap-x-4 px-2" style={{ gridTemplateColumns: COLS }}>
              <Th>Asset</Th>
              <Th align="right">{tab === "sup" ? "Supplied" : "Borrowed"}</Th>
              <Th align="right">Value</Th>
              <Th align="right">APY</Th>
              <Th align="right">{tab === "sup" ? "Collateral" : ""}</Th>
              <span />
            </div>
          </div>
          {rows.map((r) => {
            const market = marketOf(markets, r.symbol)
            const action = rowAction(r)
            const tokens = tab === "sup" ? r.supplied : r.borrowed
            const usd = tab === "sup" ? r.suppliedUsd : r.borrowedUsd
            return (
              <Tr key={r.symbol} height={56} radius="block" px={8} gap={16} hoverTone="panel">
                <Td className="gap-3">
                  <TokenIcon src={market?.logoUrl} symbol={r.symbol} size={36} />
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate font-bold">{r.symbol}</span>
                    <span className="truncate text-fu-13 leading-4 text-fu-text-2">{market?.name ?? ""}</span>
                  </div>
                </Td>
                <Td align="right" className="font-semibold">
                  {hidden ? DOTS : formatFixed(tokens, 2)}
                </Td>
                <Td align="right" className="font-semibold">
                  {money(usd)}
                </Td>
                <Td align="right">{apyText(tab === "sup" ? r.supplyApy : r.borrowApy)}</Td>
                <Td align="right">{tab === "sup" ? collateralText(r.collateral) : ""}</Td>
                <Td align="right" interactive>
                  <Button asChild variant="secondary" size="sm">
                    <Link href={action.href} aria-label={`${action.label} ${r.symbol}`}>
                      {action.label}
                    </Link>
                  </Button>
                </Td>
              </Tr>
            )
          })}
        </TableScroll>
      )}
    </div>
  )
}
