"use client"

/**
 * The Deposit view: QR code of the wallet address, the address, the amber "Copy address" button, the "Get test tokens" link
 * (while the faucet flag is on) and the network note. Used by the Deposit dialog and sheet and by the Deposit tab of the Withdraw dialog.
 */
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { useDepositAddress, useFaucetAvailability } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { Button, IconInfo, QRCode, TextLink, copyText } from "@/fusion/ui"

import { NETWORK_NAME } from "./util"

export interface DepositViewProps {
  layout: "desktop" | "mobile"
  /** Closes the dialog. "Get test tokens" opens the faucet and closes it. */
  onClose: () => void
}

export function DepositView({ layout, onClose }: DepositViewProps) {
  const { address, network } = useDepositAddress()
  const faucet = useFaucetAvailability()
  // On the Faucet page itself the link would point to the page the user is on.
  const onFaucetPage = usePathname() === "/faucet"
  const showFaucet = faucet.enabled && !onFaucetPage
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )
  const mobile = layout === "mobile"
  const note = `Send on ${NETWORK_NAME[network]} only. MON and every Monad token arrive at this one address. Keep some MON for network fees. Funds sent on another network can be lost.`

  const copy = async () => {
    if (!address) return
    if (!(await copyText(address))) return
    setCopied(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className={cn("flex justify-center", mobile && "pt-1")}>
        <QRCode value={address} size={200} />
      </div>
      <div className="flex flex-col gap-1 rounded-fu-block bg-fu-chip px-4 py-3">
        <span className="text-fu-13 leading-4 text-fu-text-2">Your address</span>
        <span className={cn("break-all font-semibold leading-6", mobile ? "text-fu-16" : "text-fu-15")}>{address ?? ""}</span>
      </div>
      <Button variant="primary" size={mobile ? "2xl" : "xl"} fullWidth className={cn(mobile && "text-fu-17")} onClick={copy}>
        {copied ? "Copied" : "Copy address"}
      </Button>
      {showFaucet && !mobile && (
        <div className="flex h-14 items-center justify-between gap-3 rounded-fu-block pl-4 pr-2">
          <span className="text-fu-14 text-fu-text-2">Test tokens are free.</span>
          <Button asChild variant="secondary" size="md">
            <Link href="/faucet" onClick={onClose}>
              Get test tokens
            </Link>
          </Button>
        </div>
      )}
      <div className="flex items-start gap-2 px-1 text-fu-13 leading-5 text-fu-text-2">
        <span className="flex flex-none pt-0.5">
          <IconInfo size={16} />
        </span>
        <span>{note}</span>
      </div>
      {showFaucet && mobile && (
        <div className="-my-2 flex flex-col items-center">
          <TextLink asChild className="flex min-h-11 items-center text-fu-15">
            <Link href="/faucet" onClick={onClose}>
              Get test tokens
            </Link>
          </TextLink>
        </div>
      )}
    </div>
  )
}
