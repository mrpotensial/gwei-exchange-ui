import type { ColumnKey } from "./helpers"
import type { MarketsParams, MarketsParamsApi } from "./params"
import type { MarketsView } from "./use-markets"

/** Everything that the two layouts of Markets need. The page builds it once. */
export interface MarketsUi {
  params: MarketsParams
  update: MarketsParamsApi["update"]
  clearSortFilter: MarketsParamsApi["clearSortFilter"]
  view: MarketsView
  /** The text of the Filter tokens field (typed, before the URL has it). */
  qText: string
  setQText: (value: string) => void
  /** Visible table columns (desktop). */
  columns: ReadonlySet<ColumnKey>
  toggleColumn: (key: ColumnKey) => void
  /** The 7d column has a data source. */
  sparkSource: boolean
  sortOpen: boolean
  setSortOpen: (open: boolean) => void
  /** Mobile: the filter field replaces the toolbar row. */
  filterOpen: boolean
  setFilterOpen: (open: boolean) => void
  loggedIn: boolean
  /** The state of the page is a failed read with no data: the primary button of the page is "Try again". */
  tryAgainPrimary: boolean
}
