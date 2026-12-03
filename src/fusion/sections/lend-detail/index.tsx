"use client"

/**
 * `/lend/[market]`: one lend market. Rates, interest model, market details, "Your position" and the action form
 * (Supply, Withdraw, Borrow, Repay). Desktop (1024px and wider) and mobile layouts both mount and CSS switches them.
 * Boards: L2-Lend-Detail, L2-Lend-Detail-Mobile, L2-Lend-Sheet-Mobile, N-Lend-Detail-*, N-Lend-Info-Mobile, N-Lend-Picker-Mobile,
 * N-Lend-Repay-*, N-Lend-FormStates, N-Global-LoggedOut-LendDetail. Docs: docs/frontend/17-lend-detail.md.
 */
import { LENDING_RESERVES } from "@/fusion/lib/constants"
import { isNetworkFeatureEnabled } from "@/fusion/lib/constants"
import { useDisplayNetwork } from "@/fusion/shell/hooks"
import { useNetworkSwitch } from "@/fusion/shell/network"
import { Button, ErrorState } from "@/fusion/ui"

import { DetailProvider } from "./controller"
import { useDetailData } from "./data"
import { DesktopDetail } from "./DesktopDetail"
import { MobileDetail, MobileLoading, MobileMessage } from "./MobileDetail"
import { DesktopLoading, DesktopMessage } from "./states"

/** Lend runs on chain 143 only. On Testnet the page says so. */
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

function reserveOf(param: string) {
  const needle = param.toLowerCase()
  return LENDING_RESERVES.find((r) => r.symbol.toLowerCase() === needle || r.address.toLowerCase() === needle)
}

function DetailPage({ market }: { market: string }) {
  const data = useDetailData(market)
  const known = reserveOf(market)
  const symbol = known?.symbol ?? market
  if (data.status === "loading") {
    return (
      <>
        <DesktopLoading />
        <MobileLoading symbol={symbol} name={known?.name} logoUrl={known?.logoUrl} />
      </>
    )
  }
  if (data.status === "error" || data.status === "notfound" || !data.market) {
    const kind = data.status === "notfound" ? "notfound" : "error"
    return (
      <>
        <DesktopMessage symbol={symbol} kind={kind} onRetry={data.retry} />
        <MobileMessage symbol={symbol} name={known?.name} logoUrl={known?.logoUrl} kind={kind} onRetry={data.retry} />
      </>
    )
  }
  return (
    <DetailProvider data={data} market={data.market}>
      <DesktopDetail />
      <MobileDetail />
    </DetailProvider>
  )
}

/** `/lend/[market]`. `market` is a reserve symbol or an address as typed in the URL. Reads `action` with `useSearchParams()`. */
export function LendDetailPage({ market }: { market: string }) {
  const network = useDisplayNetwork()
  const symbol = reserveOf(market)?.symbol ?? market
  return (
    <>
      <h1 className="sr-only">{symbol} lending market</h1>
      {isNetworkFeatureEnabled(network, "lend") ? <DetailPage key={market.toLowerCase()} market={market} /> : <Unavailable />}
    </>
  )
}
