"use client"

/**
 * Overlays of the Portfolio section. The shell mounts them once and opens them with `openDeposit` and `openWithdraw`
 * (`src/fusion/state/overlays.ts`). Each is a dialog from 1024px and a sheet below.
 *
 *   DepositOverlay   "Deposit": QR code, address, "Copy address", "Get test tokens" (N-Portfolio-Deposit, N-Portfolio-Receive-Mobile)
 *   WithdrawOverlay  "Transfer" on desktop with the Deposit and Withdraw switch, "Withdraw" on mobile (G-Transfer, N-Portfolio-Send-Mobile)
 */
import { useIsDesktop } from "@/fusion/lib/useIsDesktop"
import { overlays, type DepositOverlayProps, type WithdrawOverlayProps } from "@/fusion/state/overlays"

import { DepositView } from "./deposit-view"
import { ModalShell } from "./modal-shell"
import { WithdrawDialog } from "./withdraw-flow"

/** Deposit dialog (`overlays.open("deposit", { token })`). The token prop is for later: every asset arrives at the same address. */
export function DepositOverlay(_props: DepositOverlayProps) {
  const desktop = useIsDesktop()
  const close = () => overlays.close("deposit")
  return (
    <ModalShell title="Deposit" description={desktop ? "Send MON or Monad tokens here from another wallet or an exchange." : undefined} onClose={close}>
      <DepositView layout={desktop ? "desktop" : "mobile"} onClose={close} />
    </ModalShell>
  )
}

/** Withdraw dialog with its review step (`overlays.open("withdraw", { token, wallet })`). */
export function WithdrawOverlay({ token }: WithdrawOverlayProps) {
  return <WithdrawDialog token={token} />
}
