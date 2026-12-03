"use client"

/**
 * Ticket section: the order ticket (Pro, market and limit) and the swap card (Lite). Plan: docs/frontend/12-ticket.md.
 *
 * Cross-unit exports (BUILD-CONTEXT section 11):
 *   OrderTicket({ pair, layout })   Pro ticket, desktop right column and mobile Trade tab
 *   SwapCard({ pair, layout })      Lite card, desktop centred card and the whole mobile Lite screen
 * Also exported for the Trade section:
 *   useTicketLocked()               true while an order submits: lock the Lite/Pro switch and the pair switch with it
 *   The ticket reads `useBookTap` (state/bookTap.ts): a selected book row opens Limit with that rate
 *   deriveTicketState()             the pure state function (test table: derive.check.ts)
 */
export { OrderTicket } from "./OrderTicket"
export { SwapCard } from "./SwapCard"
export { useTicketLocked, openSlippagePopover } from "./bridge"
export { deriveTicketState, type DeriveInput, type TicketState, type TicketKind } from "./derive"
export type { TicketLayout } from "./useTicket"
