/**
 * Auth hooks. STUB (thin, working): turnkey-writes replaces or extends this file. Keep the names and the signatures.
 * Contract: ../contracts/auth.ts. Open the login overlay with `src/fusion/state/overlays.ts`, not from here.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useSyncExternalStore } from "react"

import type { OAuthProvider, SavedAccount } from "../contracts"
import { keys } from "../keys"
import { useIdentity, useService } from "../ServicesProvider"

/** Queries that hold one user's data. A log out removes them. */
const userBoundQueryKeys = [
  keys.auth.all,
  keys.wallet.all,
  keys.passkey.all,
  keys.portfolio.all,
  keys.watchlist.all,
  keys.alerts.all,
  keys.faucet.all,
  keys.limit.all,
  ["lend", "position"],
  ["lend", "walletBalances"],
] as const

/** The session. Re-renders on login, logout, expiry. `status` "expired" opens "Welcome back" with "Your session ended." */
export function useSession() {
  const svc = useService("auth")
  const queryClient = useQueryClient()
  const identity = useIdentity()
  // The query key carries the identity, so write by prefix: every mounted session query gets the pushed session.
  useEffect(() => svc.subscribeSession((session) => queryClient.setQueriesData({ queryKey: keys.auth.session }, session)), [svc, queryClient])
  return useQuery({ queryKey: [...keys.auth.session, identity.status, identity.accountKey], queryFn: () => svc.getSession(), staleTime: 30_000 })
}

export function useSavedAccounts() {
  const svc = useService("auth")
  return useQuery({ queryKey: keys.auth.savedAccounts, queryFn: () => svc.listSavedAccounts(), staleTime: Infinity })
}

export function useProfile() {
  const svc = useService("auth")
  const { status } = useIdentity()
  return useQuery({ queryKey: keys.auth.profile, queryFn: () => svc.getProfile(), enabled: status === "loggedIn", staleTime: 30_000 })
}

export function useLinkedMethods() {
  const svc = useService("auth")
  const { status } = useIdentity()
  return useQuery({ queryKey: keys.auth.linkedMethods, queryFn: () => svc.getLinkedMethods(), enabled: status === "loggedIn", staleTime: 30_000 })
}

/**
 * Every login action as a plain async function. The login overlay owns the step machine (`step`, `code`, `provider`...).
 * Errors are `ServiceError`: map `code` to the board copy (see the contract).
 */
export function useAuthActions() {
  const svc = useService("auth")
  const queryClient = useQueryClient()
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: keys.auth.all })
    void queryClient.invalidateQueries({ queryKey: keys.wallet.all })
  }, [queryClient])
  return {
    loginWithOAuth: async (provider: OAuthProvider, opts?: { returnTo?: string }) => {
      const r = await svc.loginWithOAuth(provider, opts)
      refresh()
      return r
    },
    requestEmailCode: (email: string) => svc.requestEmailCode(email),
    verifyEmailCode: async (...args: Parameters<typeof svc.verifyEmailCode>) => {
      const r = await svc.verifyEmailCode(...args)
      refresh()
      return r
    },
    loginWithPasskey: async () => {
      const r = await svc.loginWithPasskey()
      refresh()
      return r
    },
    loginAsSaved: async (id: string) => {
      const r = await svc.loginAsSaved(id)
      refresh()
      return r
    },
    completeRedirect: async (onProgress?: Parameters<typeof svc.completeRedirect>[0]) => {
      const r = await svc.completeRedirect(onProgress)
      refresh()
      return r
    },
    consumeReturnTo: () => svc.consumeReturnTo(),
    /**
     * Log out, then drop what belongs to the user. Public data (markets, quotes, lend rates) stays in the cache.
     * The UI then goes to `/markets` and shows the toast "You're logged out".
     */
    logout: async () => {
      await svc.logout()
      for (const key of userBoundQueryKeys) queryClient.removeQueries({ queryKey: key as unknown as unknown[] })
    },
  }
}

export function useRemoveSavedAccount() {
  const svc = useService("auth")
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => svc.removeSavedAccount(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.auth.savedAccounts }),
  })
}

/** Undo within 5 s. */
export function useRestoreSavedAccount() {
  const svc = useService("auth")
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (account: SavedAccount) => svc.restoreSavedAccount(account),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.auth.savedAccounts }),
  })
}

export function useUpdateDisplayName() {
  const svc = useService("auth")
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: (name: string) => svc.updateDisplayName(name), onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.auth.all }) })
}

/** Connect and disconnect for Settings "Linked accounts". Each returns the new list. */
export function useLinkedMethodActions() {
  const svc = useService("auth")
  const queryClient = useQueryClient()
  const done = () => void queryClient.invalidateQueries({ queryKey: keys.auth.linkedMethods })
  return {
    linkProvider: async (p: OAuthProvider) => {
      const r = await svc.linkProvider(p)
      done()
      return r
    },
    linkEmail: async (req: { otpId: string; email: string; code: string }) => {
      const r = await svc.linkEmail(req)
      done()
      return r
    },
    unlinkMethod: async (m: "google" | "apple" | "email") => {
      const r = await svc.unlinkMethod(m)
      done()
      return r
    },
  }
}

/** Calls `listener` when a live session ends. The shell mounts it once and opens the "Welcome back" overlay. */
export function useSessionExpired(listener: () => void) {
  const svc = useService("auth")
  useEffect(() => svc.onSessionExpired(listener), [svc, listener])
}

/**
 * `false` while the device is offline: the login overlay then shows "You’re offline. Log in when you’re back online." and turns
 * every action off. Reads `auth.isOnline()` (the mock `offline` scenario) and the browser online and offline events.
 */
export function useAuthOnline(): boolean {
  const svc = useService("auth")
  const subscribe = useCallback((onChange: () => void) => {
    if (typeof window === "undefined") return () => undefined
    window.addEventListener("online", onChange)
    window.addEventListener("offline", onChange)
    return () => {
      window.removeEventListener("online", onChange)
      window.removeEventListener("offline", onChange)
    }
  }, [])
  const read = useCallback(() => (svc.isOnline ? svc.isOnline() : typeof navigator === "undefined" || navigator.onLine !== false), [svc])
  return useSyncExternalStore(subscribe, read, () => true)
}
