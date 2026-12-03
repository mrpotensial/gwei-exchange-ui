/**
 * Order book row tap. The Trade page (book panel, desktop and mobile) sends a price here; the order ticket reads it
 * and moves to Limit with that rate (N-Limit-BookTap-Mobile). The Trade unit writes, the ticket unit reads.
 *
 *   useBookTap.getState().tap("0.033000", "bid")       // Trade: on a book row tap
 *   const last = useBookTap((s) => s.last)             // Ticket: react to `last.at` changes, then call clear()
 */
import { create } from "zustand"

export interface BookTap {
  /** Price of the tapped row, as a decimal string in quote units. */
  price: string
  /** "bid" for a buy-side row, "ask" for a sell-side row. */
  side: "bid" | "ask"
  /** Time of the tap (ms). A new tap with the same price still changes `at`. */
  at: number
}

interface BookTapState {
  last: BookTap | null
  tap: (price: string, side: BookTap["side"]) => void
  clear: () => void
}

export const useBookTap = create<BookTapState>((set) => ({
  last: null,
  tap: (price, side) => set({ last: { price, side, at: Date.now() } }),
  clear: () => set({ last: null }),
}))
