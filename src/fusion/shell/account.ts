"use client"

/**
 * Wallet switching, wallet creation and log out. The desktop account menu and the mobile account sheet share them.
 */
import { useRouter } from "next/navigation"
import { useCallback, useState } from "react"

import { useAuthActions, useCreateWallet, useIdentity, useSetActiveWallet, useWallets } from "../data"
import type { Address } from "../data/types"
import { useAnyPlanRunning } from "../state/plans"
import { toast } from "../ui"
import { devHold } from "./devHold"

function messageOf(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "message" in error && typeof (error as { message: unknown }).message === "string") {
    const m = (error as { message: string }).message
    if (m) return m
  }
  return fallback
}

export function useWalletMenu() {
  const wallets = useWallets()
  const active = useIdentity().activeAddress
  const setActive = useSetActiveWallet()
  const create = useCreateWallet()

  const switchingTo: Address | null = setActive.isPending ? (setActive.variables ?? null) : null
  const creating = create.isPending
  // A plan signs several transactions with one wallet. No switch and no new wallet until it ends.
  const locked = useAnyPlanRunning()
  const busy = setActive.isPending || creating || locked

  const select = useCallback(
    (address: string) => {
      if (busy || !address || address.toLowerCase() === (active ?? "").toLowerCase()) return
      setActive.mutate(address as Address, {
        onError: (error) => toast.error({ title: "Couldn’t switch wallet", line: messageOf(error, "Nothing changed. Try again.") }),
      })
    },
    [busy, active, setActive]
  )

  const newWallet = useCallback(() => {
    if (busy) return
    create.mutate(undefined, {
      onError: (error) => toast.error({ title: "Couldn’t create wallet", line: messageOf(error, "Nothing changed. Try again.") }),
    })
  }, [busy, create])

  // Development hold `hold-wallets` keeps the loading skeleton (board `menu: loading`).
  const listLoading = wallets.isPending || devHold("wallets") !== null

  return { wallets, active, switchingTo, creating, busy, locked, listLoading, select, newWallet }
}

/** Log out, go to Markets and show the toast. No confirm step. */
export function useLogout() {
  const { logout } = useAuthActions()
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const run = useCallback(async () => {
    if (pending) return false
    setPending(true)
    try {
      const hold = devHold("logout")
      if (hold) await new Promise<void>((resolve) => setTimeout(resolve, hold))
      await logout()
      router.push("/markets")
      // N-Global-LogoutLanding: a close button and no countdown bar on desktop.
      toast.success({ title: "You're logged out", line: "Your account stays saved on this device.", dismissible: true, countdown: false })
      return true
    } catch (error) {
      toast.error({ title: "Couldn’t log out", line: messageOf(error, "Try again.") })
      return false
    } finally {
      setPending(false)
    }
  }, [logout, pending, router])
  return { pending, run }
}
