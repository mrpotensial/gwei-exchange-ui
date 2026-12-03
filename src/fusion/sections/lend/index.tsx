"use client"

/**
 * `/lend`: the Lend list. The "Your lending" card (supplied, earning, borrowed, can borrow, health factor) and every market with its
 * rates. Desktop (1024px and wider) is a sortable table, mobile is a list with a sort sheet. Both layouts mount and CSS switches them.
 * Data: `useLendMarkets` and `useLendPosition` through `use-lend-list.ts`. Lend runs on Mainnet only: on Testnet the page says so.
 * Boards: L2-Lend, L2-Lend-Mobile, N-Lend-Loading, -New, -Risk, -Debt (+ Mobile), N-Lend-Sort-Mobile, N-Global-LoggedOut-Lend (+ Mobile).
 * Doc: docs/frontend/16-lend.md.
 */
import { useState } from "react"

import { isNetworkFeatureEnabled } from "@/fusion/lib/constants"
import { useDisplayNetwork } from "@/fusion/shell/hooks"
import { useNetworkSwitch } from "@/fusion/shell/network"
import { Button, ErrorState } from "@/fusion/ui"

import { DesktopLend, type SortState } from "./desktop"
import { MobileLend } from "./mobile"
import { DEFAULT_SORT } from "./model"
import { useLendList } from "./use-lend-list"

/** Lend runs on chain 143 only. On Testnet the page says so (same panel as the detail page). */
function Unavailable() {
  const { choose } = useNetworkSwitch()
  return (
    <section aria-label="Lend unavailable" className="flex min-h-0 flex-1 items-center justify-center rounded-fu-panel bg-transparent lg:bg-fu-panel">
      <ErrorState
        variant="page"
        titleAs="h2"
        title="Lend isn’t available on Testnet."
        description="The test tokens and the lending pool live on Monad Mainnet."
        className="pb-[94px] lg:pb-10"
        action={
          <Button variant="secondary" onClick={() => choose("mainnet")}>
            Switch to Mainnet
          </Button>
        }
      />
    </section>
  )
}

function LendList() {
  const data = useLendList()
  // One sort for both layouts. Desktop starts with Supply APY, highest first (L2-Lend).
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <DesktopLend data={data} sort={sort} setSort={setSort} />
      <MobileLend data={data} sort={sort} setSort={setSort} />
    </div>
  )
}

/** `/lend`. */
export function LendPage() {
  const network = useDisplayNetwork()
  return (
    <>
      <h1 className="sr-only">Lend</h1>
      {isNetworkFeatureEnabled(network, "lend") ? <LendList /> : <Unavailable />}
    </>
  )
}
