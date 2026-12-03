/**
 * A withdrawal draft that survives a closed dialog. The toast "Retry" button saves the draft, then opens the Withdraw overlay,
 * which takes the draft once and starts on the review step (N-Portfolio-Send-Progress: "Retry opens the dialog again on the review step").
 * Module state only: it never reaches storage.
 */
import type { Address } from "@/fusion/data"

export interface WithdrawDraft {
  to: string
  amount: string
  token?: Address
}

let draft: WithdrawDraft | null = null

export function saveWithdrawDraft(next: WithdrawDraft): void {
  draft = next
}

/** Reads the draft without clearing it. A render can run twice (Strict Mode), so the reader clears it later with `clearWithdrawDraft`. */
export function peekWithdrawDraft(): WithdrawDraft | null {
  return draft
}

export function clearWithdrawDraft(): void {
  draft = null
}
