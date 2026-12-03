"use client"

/**
 * "Deposits & withdrawals": money that came into the wallet (In, green) and went out of it (Out, red), newest first.
 * Swaps are not listed: they show in Order history. The rows come from `useTransfers` (see `listTransfers` in the contract).
 * Desktop: the Portfolio table look (56 px rows, `limit/tables` primitives). Mobile: one card for each row.
 */
import { useTransfers, type TransferRow } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { formatUsd } from "@/fusion/lib/format"

import { fmtAmount, fmtStamp } from "../limit/model"
import { SkeletonCard, SkeletonLine, TxLink } from "../limit/parts"
import { Cell, DataRow, Head, HeaderRow, ListError, ListScroll, Scroll, spec, useTableWidth } from "../limit/tables"

const GRID = spec("140px 110px minmax(160px,1fr) minmax(120px,1fr) 180px", 16, [140, 110, 160, 120, 180])
const MINUS = "−"

function directionClass(row: TransferRow) {
  return row.direction === "in" ? "text-fu-up" : "text-fu-down"
}

/** "+2,480.00 MON" or "−20.00 USDC". */
function signedAmount(row: TransferRow): string {
  return `${row.direction === "in" ? "+" : MINUS}${fmtAmount(row.amount)} ${row.symbol}`
}

function usdText(row: TransferRow): string {
  return row.usd === null ? "–" : formatUsd(row.usd)
}

function Header() {
  return (
    <HeaderRow spec={GRID} flush>
      <Head>Time</Head>
      <Head>Direction</Head>
      <Head right>Amount</Head>
      <Head right>USD value</Head>
      <Head right>Transaction</Head>
    </HeaderRow>
  )
}

function Row({ row }: { row: TransferRow }) {
  return (
    <DataRow spec={GRID} tall>
      <Cell className="whitespace-nowrap text-fu-text-2">{fmtStamp(row.time)}</Cell>
      <Cell className={cn("font-bold", directionClass(row))}>{row.direction === "in" ? "In" : "Out"}</Cell>
      <Cell right className="whitespace-nowrap font-semibold tabular-nums">
        {signedAmount(row)}
      </Cell>
      <Cell right className="whitespace-nowrap tabular-nums text-fu-text-2">
        {usdText(row)}
      </Cell>
      <Cell right>
        <TxLink hash={row.txHash} variant="inline" />
      </Cell>
    </DataRow>
  )
}

function Card({ row }: { row: TransferRow }) {
  return (
    <section aria-label={row.direction === "in" ? "Deposit" : "Withdrawal"} className="flex flex-none flex-col gap-3 rounded-fu-panel bg-fu-panel p-4">
      <div className="flex items-center justify-between gap-2">
        <span className={cn("text-fu-15 font-bold", directionClass(row))}>{row.direction === "in" ? "In" : "Out"}</span>
        <span className="whitespace-nowrap text-fu-15 font-semibold tabular-nums text-fu-text">{signedAmount(row)}</span>
      </div>
      <div className="flex items-center justify-between gap-2 text-fu-13 text-fu-text-2">
        <span>
          {fmtStamp(row.time)} · {usdText(row)}
        </span>
        <TxLink hash={row.txHash} variant="plain" />
      </div>
    </section>
  )
}

/** The rows, the loading state and the error state. The parent shows the empty state when the list is empty. */
export function TransfersTable({ layout }: { layout: "desktop" | "mobile" }) {
  const query = useTransfers()
  const [measureRef] = useTableWidth()
  const rows = query.data ?? []
  const failed = query.isError && rows.length === 0

  if (layout === "mobile") {
    if (query.isLoading) {
      return (
        <section aria-label="Deposits and withdrawals" aria-busy className="flex flex-none flex-col rounded-fu-panel bg-fu-panel p-4">
          <SkeletonCard />
          <SkeletonCard />
        </section>
      )
    }
    if (failed) return <ListError what="deposits and withdrawals" onRetry={() => void query.refetch()} />
    return (
      <>
        {rows.map((r) => (
          <Card key={r.id} row={r} />
        ))}
      </>
    )
  }

  if (query.isLoading) {
    const widths = [80, 32, 110, 64, 96]
    const align: Array<"start" | "end"> = ["start", "start", "end", "end", "end"]
    return (
      <Scroll label="Deposits and withdrawals" minWidth={GRID.min} measureRef={measureRef} busy>
        <Header />
        <SkeletonLine cols={GRID.cols} gap={GRID.gap} widths={widths} align={align} />
        <SkeletonLine cols={GRID.cols} gap={GRID.gap} widths={widths} align={align} />
      </Scroll>
    )
  }
  if (failed) return <ListError what="deposits and withdrawals" onRetry={() => void query.refetch()} />
  return (
    <Scroll label="Deposits and withdrawals" minWidth={GRID.min} measureRef={measureRef}>
      <Header />
      <ListScroll>
        {rows.map((r) => (
          <Row key={r.id} row={r} />
        ))}
      </ListScroll>
    </Scroll>
  )
}
