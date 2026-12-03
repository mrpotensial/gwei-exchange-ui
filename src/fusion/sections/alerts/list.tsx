"use client"

/**
 * The "Price alerts" list (N-Alerts-List, N-Alerts-List-Mobile): a panel with the summary line and one row for each alert.
 * A row has the base token logo, the pair, an arrow with the condition, the status and the time, and a remove button.
 * Remove has no confirm step: the row goes at once and the "Alert removed" toast offers Undo for 5 s.
 * The state keys of the boards: `alerts: list | removed | empty`. `removed` is a list after a remove, and `empty` is the `empty` mock scenario.
 */
import { useAlerts, useRemoveAlert, useToken, type PriceAlert } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { Button, ErrorState, IconArrowDown, IconArrowUp, IconButton, IconClose, Skeleton, TokenIcon } from "@/fusion/ui"
import { GlyphEmptyBell } from "./glyphs"
import { COPY, conditionText, stampText, summaryText, triggeredText } from "./model"
import { alertToasts } from "./toast-store"

type Layout = "desktop" | "mobile"

function AlertRow({ alert, layout, onRemove, removing }: { alert: PriceAlert; layout: Layout; onRemove: (alert: PriceAlert) => void; removing: boolean }) {
  const desktop = layout === "desktop"
  const token = useToken(alert.pair.base).data
  const active = alert.status === "active"
  const Arrow = alert.condition === "above" ? IconArrowUp : IconArrowDown
  return (
    <li className={cn("flex flex-none items-center gap-3 rounded-fu-block bg-fu-panel py-2 pl-4 pr-2", desktop ? "min-h-16" : "min-h-[76px]")}>
      <TokenIcon src={token?.logoUrl ?? null} symbol={token?.symbol ?? alert.pairLabel} size={desktop ? 32 : 36} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={cn("truncate font-semibold", desktop ? "text-fu-15 leading-5" : "text-fu-16 leading-5")}>{alert.pairLabel}</span>
        <span className={cn("flex min-w-0 items-center gap-1 text-fu-text", desktop ? "text-fu-14 leading-5" : "text-fu-15 leading-5")}>
          <span className="flex flex-none text-fu-text-2">
            <Arrow size={16} strokeWidth={2} />
          </span>
          <span className="min-w-0 truncate">{conditionText(alert)}</span>
        </span>
        {/* Below 1300 px the desktop row has no room for the right column: the status stacks under the condition, as on mobile. */}
        <span className={cn("text-fu-13 leading-4 text-fu-text-2", desktop && "min-[1300px]:hidden")}>
            {active ? (
              <>
                <span className="font-semibold text-fu-text">Active</span> · Set {stampText(alert.createdAt)}
              </>
            ) : (
              triggeredText(alert)
            )}
        </span>
      </div>
      {desktop ? (
        <div className="hidden flex-none flex-col items-end gap-0.5 min-[1300px]:flex text-right">
          <span className={cn("whitespace-nowrap text-fu-13 font-semibold leading-5", active ? "text-fu-text" : "text-fu-text-2")}>{active ? "Active" : triggeredText(alert)}</span>
          {active ? (
            <span className="whitespace-nowrap text-fu-13 leading-5 text-fu-text-2">
              <span className="hidden min-[1400px]:inline">Created </span>
              {stampText(alert.createdAt)}
            </span>
          ) : null}
        </div>
      ) : null}
      <IconButton aria-label={COPY.remove} size={desktop ? 40 : 44} tone="ghost" className={desktop ? "h-9 w-9" : undefined} disabled={removing} onClick={() => onRemove(alert)}>
        <IconClose size={desktop ? 16 : 18} />
      </IconButton>
    </li>
  )
}

function Empty({ layout }: { layout: Layout }) {
  const desktop = layout === "desktop"
  return (
    <div className="flex flex-none flex-col items-center gap-3 rounded-fu-block bg-fu-panel px-4 py-6 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-fu-round text-fu-text">
        <GlyphEmptyBell size={22} />
      </span>
      <span className="flex flex-col gap-1">
        <span className={cn("font-semibold !leading-5", desktop ? "text-fu-15" : "text-fu-16")}>{COPY.emptyTitle}</span>
        <span className={cn("leading-5 text-fu-text-2", desktop ? "text-fu-14" : "text-fu-15")}>{COPY.emptyLine}</span>
      </span>
    </div>
  )
}

function SkeletonRows({ layout }: { layout: Layout }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-1">
      {[0, 1, 2].map((i) => (
        <div key={i} className={cn("flex flex-none items-center gap-3 rounded-fu-block bg-fu-panel py-2 pl-4 pr-3", layout === "desktop" ? "min-h-16" : "min-h-[76px]")}>
          <Skeleton w={layout === "desktop" ? 32 : 36} circle />
          <span className="flex flex-1 flex-col gap-1.5">
            <Skeleton w={96} h={12} />
            <Skeleton w={120} h={10} faint />
          </span>
          <Skeleton w={64} h={12} />
        </div>
      ))}
    </div>
  )
}

/** The panel of the Settings section (desktop) and of the Settings sub screen (mobile). */
export function AlertsListPanel({ layout }: { layout: Layout }) {
  const desktop = layout === "desktop"
  const list = useAlerts()
  const remove = useRemoveAlert()

  const onRemove = (alert: PriceAlert) => {
    remove.mutate(alert.id, {
      onSuccess: (removed) => alertToasts.removed(removed),
      onError: () => alertToasts.failed(COPY.removeFailed),
    })
  }

  const alerts = [...(list.data?.alerts ?? [])].sort((a, b) => b.createdAt - a.createdAt)
  return (
    <section
      id="settings-alerts"
      aria-labelledby="h-alerts"
      className={cn("box-border flex min-h-0 flex-col gap-4 rounded-fu-panel", desktop ? "flex-1 p-6" : "p-4")}
    >
      <div className="flex flex-none flex-col gap-1">
        <h2 id="h-alerts" className="m-0 text-fu-18 font-bold text-fu-text">
          {COPY.sectionTitle}
        </h2>
        {list.data && alerts.length > 0 ? <p className="m-0 text-fu-13 leading-5 text-fu-text-2">{summaryText(list.data.summary)}</p> : null}
      </div>
      {list.isPending ? (
        <SkeletonRows layout={layout} />
      ) : list.isError ? (
        <ErrorState
          title={COPY.loadFailed}
          className="rounded-fu-block bg-fu-panel"
          action={
            <Button variant="secondary" size="lg" onClick={() => void list.refetch()}>
              {COPY.tryAgain}
            </Button>
          }
        />
      ) : alerts.length === 0 ? (
        <Empty layout={layout} />
      ) : (
        <ul aria-label={COPY.sectionTitle} className="m-0 flex min-h-0 list-none flex-col gap-1 overflow-y-auto p-0">
          {alerts.map((alert) => (
            <AlertRow key={alert.id} alert={alert} layout={layout} onRemove={onRemove} removing={remove.isPending && remove.variables === alert.id} />
          ))}
        </ul>
      )}
    </section>
  )
}
