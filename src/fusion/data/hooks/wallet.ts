/**
 * Wallet hooks. STUB (thin, working): turnkey-writes replaces or extends this file. Keep the names and the signatures.
 * Contract: ../contracts/wallet.ts.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"

import type { ExportRequest, ImportRequest } from "../contracts"
import { keys } from "../keys"
import { useIdentity, useService } from "../ServicesProvider"
import type { Address } from "../types"

/** All wallets of the account (Main, sub, imported). Lists show `name`. */
export function useWallets() {
  const svc = useService("wallet")
  const { status, accountKey } = useIdentity()
  const queryClient = useQueryClient()
  useEffect(() => svc.subscribe(() => void queryClient.invalidateQueries({ queryKey: keys.wallet.all })), [svc, queryClient])
  return useQuery({ queryKey: [...keys.wallet.list, accountKey], queryFn: () => svc.list(), enabled: status === "loggedIn", staleTime: 5_000 })
}

export function useActiveWallet() {
  const svc = useService("wallet")
  const { status, activeAddress } = useIdentity()
  return useQuery({ queryKey: [...keys.wallet.active, activeAddress], queryFn: () => svc.getActive(), enabled: status === "loggedIn", staleTime: 5_000 })
}

function useWalletMutation<V, R>(fn: (v: V) => Promise<R>) {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.wallet.all }) })
}

/** Switch the active wallet. No prompt. */
export function useSetActiveWallet() {
  const svc = useService("wallet")
  return useWalletMutation((address: Address) => svc.setActive(address))
}

/** "New wallet". The new wallet becomes active. */
export function useCreateWallet() {
  const svc = useService("wallet")
  return useWalletMutation((opts?: { name?: string }) => svc.create(opts))
}

/** Settings only. Errors `name_invalid`, `name_taken`. Validate first with `validateWalletName`. */
export function useRenameWallet() {
  const svc = useService("wallet")
  return useWalletMutation((v: { address: Address; name: string }) => svc.rename(v.address, v.name))
}

/** Show a secret in the Turnkey secure frame. Never put the secret in React state. */
export function useExportSecret() {
  const svc = useService("wallet")
  return useMutation({ mutationFn: (request: ExportRequest) => svc.exportSecret(request) })
}

export function usePrepareImport() {
  const svc = useService("wallet")
  return useMutation({ mutationFn: (request: ImportRequest) => svc.prepareImport(request) })
}
