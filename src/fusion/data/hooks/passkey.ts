/**
 * Passkey hooks. STUB (thin, working): turnkey-writes replaces or extends this file. Keep the names and the signatures.
 * Contract: ../contracts/passkey.ts.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { keys } from "../keys"
import { useIdentity, useService } from "../ServicesProvider"

export function usePasskeys() {
  const svc = useService("passkey")
  const { status } = useIdentity()
  return useQuery({ queryKey: keys.passkey.list, queryFn: () => svc.list(), enabled: status === "loggedIn", staleTime: 15_000 })
}

export function usePasskeySupported() {
  const svc = useService("passkey")
  return useQuery({ queryKey: keys.passkey.supported, queryFn: () => svc.isSupported(), staleTime: Infinity })
}

/** The mutation state gives the board states: `isPending` is `adding: waiting`, `error.code === "passkey_cancelled"` is `adding: cancelled`. */
export function useAddPasskey() {
  const svc = useService("passkey")
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (opts?: { name?: string }) => svc.add(opts),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.passkey.all })
      void queryClient.invalidateQueries({ queryKey: keys.auth.linkedMethods })
    },
  })
}

export function useRemovePasskey() {
  const svc = useService("passkey")
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => svc.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.passkey.all })
      void queryClient.invalidateQueries({ queryKey: keys.auth.linkedMethods })
    },
  })
}
