/**
 * Alerts hooks. Contract: ../contracts/alerts.ts. The service is `mock` in development and `off` in production: check `isEnabled("alerts")`.
 * Alerts belong to the account (Main wallet key). Logged out, `useAlerts` stays idle: the bell opens the login.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"

import type { CreateAlertParams, FiredAlert, PriceAlert } from "../contracts"
import { keys } from "../keys"
import { useAccountKey, useService } from "../ServicesProvider"

export function useAlerts() {
  const svc = useService("alerts")
  const accountKey = useAccountKey()
  return useQuery({ queryKey: keys.alerts.list(accountKey), queryFn: () => svc.list(), enabled: !!accountKey, staleTime: 15_000 })
}

/** Errors: `alert_wrong_side`, `alert_limit`. `error.detail.now` holds the current price for the message. */
export function useCreateAlert() {
  const svc = useService("alerts")
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: (p: CreateAlertParams) => svc.create(p), onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.alerts.all }) })
}

/** No confirm. The toast shows "Undo" for 5 s: call `useRestoreAlert` with the returned alert. */
export function useRemoveAlert() {
  const svc = useService("alerts")
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: (id: string) => svc.remove(id), onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.alerts.all }) })
}

export function useRestoreAlert() {
  const svc = useService("alerts")
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: (alert: PriceAlert) => svc.restore(alert), onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.alerts.all }) })
}

export function useAlertPermission() {
  const svc = useService("alerts")
  return useQuery({ queryKey: keys.alerts.permission, queryFn: () => svc.getPermission(), staleTime: 5_000 })
}

export function useEnablePush() {
  const svc = useService("alerts")
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: () => svc.enablePush(), onSuccess: (permission) => queryClient.setQueryData(keys.alerts.permission, permission) })
}

/** Mount ONCE in the shell. Calls `onFired` for the in-app toast ("WMON is above 0.036053 USDC"). */
export function useAlertEvents(onFired: (fired: FiredAlert) => void) {
  const svc = useService("alerts")
  const queryClient = useQueryClient()
  useEffect(
    () =>
      svc.subscribeFired((fired) => {
        void queryClient.invalidateQueries({ queryKey: keys.alerts.all })
        onFired(fired)
      }),
    [svc, queryClient, onFired],
  )
}
