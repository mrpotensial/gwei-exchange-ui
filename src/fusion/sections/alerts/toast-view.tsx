"use client"

/**
 * Undo for "Alert removed". The alert toasts are kit toasts now (see `toast-store.ts`), so this file only holds the hook that
 * gives the store the restore mutation. `AlertEventToasts` calls it once.
 */
import { useEffect } from "react"

import { useRestoreAlert } from "@/fusion/data"
import { COPY } from "./model"
import { alertToasts, setAlertRestore } from "./toast-store"

export function useAlertToastRestore(): void {
  const restore = useRestoreAlert()
  const { mutate } = restore
  useEffect(() => {
    setAlertRestore((alert) => mutate(alert, { onError: () => alertToasts.failed(COPY.restoreFailed) }))
    return () => setAlertRestore(null)
  }, [mutate])
}
