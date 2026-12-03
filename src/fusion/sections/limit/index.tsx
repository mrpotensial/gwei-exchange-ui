"use client"

/**
 * The limit section. Other sections import the parts they render:
 *   OpenOrdersTable, OrderHistoryTable   ./tables   (Trade bottom panel and mobile Tables tab, Portfolio tabs)
 *   OrderFundsCard, InOrdersNote         ./funds    (Portfolio, balance rows)
 *   LimitEventToasts, limitToast         ./toasts   (shell mounts LimitEventToasts once; the ticket calls limitToast)
 * The limit ticket itself is part of the order ticket (sections/ticket).
 */
export { OpenOrdersTable, OrderHistoryTable, type OpenOrdersTableProps, type OrderHistoryTableProps } from "./tables"
export { OrderFundsCard, InOrdersNote, type OrderFundsCardProps } from "./funds"
export { LimitEventToasts, limitToast } from "./toasts"
export { useCancelOrder, useCheckHistory, useExplorerHref, useRefreshOrders } from "./hooks"
