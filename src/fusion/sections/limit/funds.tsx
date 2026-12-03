"use client"

/**
 * Order funds: the tokens that open limit orders hold ("in orders").
 *
 * A fill or a cancel sends the funds straight back to the wallet, so there is no "Return to wallet" step. The balance rows
 * of Trade and Portfolio show the funds as a note under the amount ("100.00 in orders"). They can use `InOrdersNote`.
 * `OrderFundsCard` lists every token that has funds in orders; it returns `null` when there are none or the limit service is off.
 * Boards: N-Limit-OrderFunds, N-Limit-OrderFunds-Portfolio and their mobile twins.
 */
import { isEnabled, useOpenOrders, usePortfolioBalances, useReservedFunds } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { Card, TokenIcon } from "@/fusion/ui"

import { fmtAmount, sameAddress } from "./model"

/** "100.00 in orders". `amount` is a decimal string. Grey, 13 px. */
export function InOrdersNote({ amount, className }: { amount: string; className?: string }) {
  return <span className={cn("whitespace-nowrap text-fu-13 text-fu-text-2", className)}>{fmtAmount(amount)} in orders</span>
}

export interface OrderFundsCardProps {
  layout: "desktop" | "mobile"
  className?: string
}

export function OrderFundsCard({ layout, className }: OrderFundsCardProps) {
  if (!isEnabled("limit")) return null
  return <FundsInner layout={layout} className={className} />
}

function FundsInner({ layout, className }: OrderFundsCardProps) {
  const reserved = useReservedFunds()
  const orders = useOpenOrders()
  const balances = usePortfolioBalances()
  const rows = Object.entries(reserved.data ?? {}).flatMap(([token, amount]) => (amount && Number(amount) > 0 ? [[token, amount] as const] : []))
  if (rows.length === 0) return null
  return (
    <Card aria-label="Funds in orders" as="section" padding="sm" className={cn("flex flex-col gap-2", className)}>
      {rows.map(([token, amount]) => {
        // The symbol comes from the order that holds the funds, the logo from the balance row of the same token.
        const symbol = orders.data?.find((o) => sameAddress(o.reservedToken, token))?.reserved.symbol ?? balances.data?.rows.find((r) => sameAddress(r.token.address, token))?.token.symbol ?? "Token"
        const logo = balances.data?.rows.find((r) => sameAddress(r.token.address, token))?.token.logoUrl ?? null
        return (
          <div key={token} className={cn("flex items-center gap-3", layout === "mobile" ? "min-h-11" : "min-h-9")}>
            <TokenIcon src={logo} symbol={symbol} size={layout === "mobile" ? 32 : 28} />
            <span className="text-fu-15 font-bold text-fu-text">{symbol}</span>
            <InOrdersNote amount={amount} className="ml-auto" />
          </div>
        )
      })}
    </Card>
  )
}
