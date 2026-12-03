"use client"

/**
 * The chart toolbar menus and dialogs of N-Trade-ChartMenus: interval menu (and the mobile interval sheet), chart type menu,
 * indicators dialog, chart settings dialog and the "Go to" dialog. The "Chart theme tokens" panel of that board is a developer
 * reference and is not built here (see TradingChart.tsx THEME_TOKENS).
 */
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { useEffect, useState, type ReactNode } from "react"

import type { Resolution } from "@/fusion/data/types"
import { cn } from "@/fusion/lib/cn"
import {
  Button,
  IconButton,
  IconCalendar,
  IconCandles,
  IconCheck,
  IconChevronDown,
  IconClock,
  IconClose,
  IconPlus,
  IconSearch,
  Sheet,
  layerClass,
} from "@/fusion/ui"

import { INTERVALS, intervalChip, type ChartType, type IndicatorKey } from "../state"
import { DEFAULT_CHART_SETTINGS, type ChartSettings } from "./settings"

// ---------------------------------------------------------------------------------------------------------------
// Menus (interval, chart type)
// ---------------------------------------------------------------------------------------------------------------
const MENU_SURFACE = cn(layerClass, "fu-float z-fu-float rounded-fu-block bg-fu-panel p-1 text-fu-text shadow-fu-pop outline-none")
const MENU_ITEM =
  "flex h-9 w-full cursor-pointer select-none items-center justify-between gap-3 whitespace-nowrap rounded-fu-input border-0 px-3 text-left text-fu-14 font-medium outline-none data-[highlighted]:bg-fu-chip data-[state=checked]:bg-fu-hover"

export function IntervalMenu({ value, onChange, mobile }: { value: Resolution; onChange: (r: Resolution) => void; mobile?: boolean }) {
  const [open, setOpen] = useState(false)
  const name = INTERVALS.find((i) => i.value === value)?.menu ?? "4 hours"
  const trigger = (
    <button
      type="button"
      aria-haspopup="menu"
      aria-expanded={open}
      aria-label={`Interval, ${name}`}
      onClick={mobile ? () => setOpen(true) : undefined}
      className={cn(
        "flex flex-none items-center whitespace-nowrap rounded-fu-pill border-0 font-semibold",
        mobile ? "h-8 justify-center bg-transparent px-2 text-fu-14 font-bold text-fu-text" : "h-8 px-3 text-fu-14",
        !mobile && (open ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:bg-fu-chip hover:text-fu-text")
      )}
    >
      {intervalChip(value)}
    </button>
  )
  if (mobile) {
    return (
      <>
        {trigger}
        <Sheet open={open} onOpenChange={setOpen} title="Interval">
          <div role="menu" aria-label="Interval" className="flex flex-col">
            {INTERVALS.map((i) => (
              <button
                key={i.value}
                type="button"
                role="menuitemradio"
                aria-checked={i.value === value}
                onClick={() => {
                  onChange(i.value)
                  setOpen(false)
                }}
                className={cn(
                  "flex h-12 items-center justify-between rounded-fu-block border-0 px-3 text-fu-16 font-medium text-fu-text",
                  i.value === value ? "bg-fu-hover" : "bg-transparent"
                )}
              >
                {i.menu}
                {i.value === value && <IconCheck size={18} />}
              </button>
            ))}
          </div>
        </Sheet>
      </>
    )
  }
  return (
    <DropdownMenuPrimitive.Root open={open} onOpenChange={setOpen}>
      <DropdownMenuPrimitive.Trigger asChild>{trigger}</DropdownMenuPrimitive.Trigger>
      <DropdownMenuPrimitive.Portal>
        <DropdownMenuPrimitive.Content align="start" sideOffset={4} collisionPadding={8} aria-label="Interval" className={cn(MENU_SURFACE, "w-[168px]")}>
          <DropdownMenuPrimitive.RadioGroup value={value} onValueChange={(v) => onChange(v as Resolution)}>
            {INTERVALS.map((i) => (
              <DropdownMenuPrimitive.RadioItem key={i.value} value={i.value} className={MENU_ITEM}>
                {i.menu}
                <DropdownMenuPrimitive.ItemIndicator>
                  <IconCheck size={16} />
                </DropdownMenuPrimitive.ItemIndicator>
              </DropdownMenuPrimitive.RadioItem>
            ))}
          </DropdownMenuPrimitive.RadioGroup>
        </DropdownMenuPrimitive.Content>
      </DropdownMenuPrimitive.Portal>
    </DropdownMenuPrimitive.Root>
  )
}

function Svg({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

export function ChartTypeIcon({ type, size = 18 }: { type: ChartType; size?: number }) {
  switch (type) {
    case "candles":
      return <IconCandles size={size} />
    case "hollow":
      return (
        <Svg size={size}>
          <path d="M7 3v3M7 18v3M17 6v3M17 15v3" />
          <rect x="5" y="6" width="4" height="12" rx="1.5" />
          <rect x="15" y="9" width="4" height="6" rx="1.5" strokeDasharray="2 2" />
        </Svg>
      )
    case "bars":
      return (
        <Svg size={size}>
          <path d="M7 4v16M4 8h3M7 15h3M17 6v14M14 11h3M17 17h3" />
        </Svg>
      )
    case "line":
      return (
        <Svg size={size}>
          <path d="M4 17l5-6 4 3 7-8" />
        </Svg>
      )
    case "area":
      return (
        <Svg size={size}>
          <path d="M4 17l5-6 4 3 7-8v11H4z" />
        </Svg>
      )
    case "baseline":
      return (
        <Svg size={size}>
          <path d="M4 12h16M4 16l4-3 4 2 4-5 4 3" />
        </Svg>
      )
  }
}

const CHART_TYPES: ReadonlyArray<{ value: ChartType; label: string }> = [
  { value: "candles", label: "Candles" },
  { value: "hollow", label: "Hollow candles" },
  { value: "bars", label: "Bars" },
  { value: "line", label: "Line" },
  { value: "area", label: "Area" },
  { value: "baseline", label: "Baseline" },
]

export function ChartTypeMenu({ value, onChange }: { value: ChartType; onChange: (t: ChartType) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <DropdownMenuPrimitive.Root open={open} onOpenChange={setOpen}>
      <DropdownMenuPrimitive.Trigger asChild>
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label="Chart type"
          className={cn(
            "flex h-8 w-8 flex-none items-center justify-center rounded-fu-pill border-0",
            open ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:bg-fu-chip hover:text-fu-text"
          )}
        >
          <ChartTypeIcon type={value} />
        </button>
      </DropdownMenuPrimitive.Trigger>
      <DropdownMenuPrimitive.Portal>
        <DropdownMenuPrimitive.Content align="start" sideOffset={4} collisionPadding={8} aria-label="Chart type" className={cn(MENU_SURFACE, "w-[216px]")}>
          <DropdownMenuPrimitive.RadioGroup value={value} onValueChange={(v) => onChange(v as ChartType)}>
            {CHART_TYPES.map((t) => (
              <DropdownMenuPrimitive.RadioItem key={t.value} value={t.value} className={cn(MENU_ITEM, "justify-start")}>
                <span className="flex flex-none text-fu-text-2">
                  <ChartTypeIcon type={t.value} />
                </span>
                <span className="flex-1">{t.label}</span>
                <DropdownMenuPrimitive.ItemIndicator>
                  <IconCheck size={16} />
                </DropdownMenuPrimitive.ItemIndicator>
              </DropdownMenuPrimitive.RadioItem>
            ))}
          </DropdownMenuPrimitive.RadioGroup>
        </DropdownMenuPrimitive.Content>
      </DropdownMenuPrimitive.Portal>
    </DropdownMenuPrimitive.Root>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Dialog shell
// ---------------------------------------------------------------------------------------------------------------
function DialogShell({
  open,
  onOpenChange,
  title,
  width,
  height,
  padding,
  gap,
  children,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  width: number
  height?: number
  padding: number
  gap: number
  children: ReactNode
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={cn(layerClass, "fu-overlay fixed inset-0 z-fu-top bg-fu-scrim-dialog")} />
        <div className={cn(layerClass, "pointer-events-none fixed inset-0 z-fu-top-2 flex items-center justify-center p-4")}>
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fu-dialog pointer-events-auto flex max-h-full max-w-full flex-col overflow-hidden rounded-fu-panel bg-fu-panel text-fu-text shadow-fu-dialog outline-none"
            style={{ width, height, padding, gap }}
          >
            <div className="flex h-10 flex-none items-center justify-between gap-2">
              <DialogPrimitive.Title className="m-0 text-fu-20 font-bold text-fu-text">{title}</DialogPrimitive.Title>
              <DialogPrimitive.Close asChild>
                <IconButton aria-label="Close" size={40} tone="chip">
                  <IconClose size={20} />
                </IconButton>
              </DialogPrimitive.Close>
            </div>
            {children}
          </DialogPrimitive.Content>
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Indicators
// ---------------------------------------------------------------------------------------------------------------
export const INDICATORS: ReadonlyArray<{ key: IndicatorKey; name: string }> = [
  { key: "volume", name: "Volume" },
  { key: "ma", name: "Moving Average" },
  { key: "ema", name: "EMA" },
  { key: "rsi", name: "RSI" },
  { key: "macd", name: "MACD" },
  { key: "bb", name: "Bollinger Bands" },
  { key: "vwap", name: "VWAP" },
]

export function IndicatorsDialog({
  open,
  onOpenChange,
  on,
  onToggle,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  on: Record<IndicatorKey, boolean>
  onToggle: (k: IndicatorKey, v: boolean) => void
}) {
  const [q, setQ] = useState("")
  useEffect(() => {
    if (!open) setQ("")
  }, [open])
  const rows = INDICATORS.filter((i) => i.name.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <DialogShell open={open} onOpenChange={onOpenChange} title="Indicators" width={560} height={480} padding={20} gap={12}>
      <label className="fu-field flex h-10 flex-none items-center gap-2 rounded-fu-pill bg-fu-chip px-4 text-fu-text-2">
        <IconSearch size={18} />
        <input
          type="text"
          data-no-ring=""
          autoComplete="off"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search indicators"
          aria-label="Search indicators"
          className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-fu-14 text-fu-text outline-none placeholder:text-fu-text-2"
        />
      </label>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {rows.map((i) => (
          <button
            key={i.key}
            type="button"
            aria-pressed={on[i.key]}
            onClick={() => onToggle(i.key, !on[i.key])}
            className="flex h-12 flex-none items-center justify-between gap-3 rounded-fu-row border-0 bg-transparent px-4 text-left text-fu-14 font-semibold text-fu-text hover:bg-fu-chip"
          >
            <span>{i.name}</span>
            {on[i.key] ? (
              <span className="flex h-6 flex-none items-center rounded-fu-pill bg-fu-chip px-2 text-fu-13 font-semibold text-fu-text-2">On chart</span>
            ) : (
              <span className="flex flex-none text-fu-text-2">
                <IconPlus size={18} />
              </span>
            )}
          </button>
        ))}
      </div>
    </DialogShell>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Chart settings
// ---------------------------------------------------------------------------------------------------------------
type SettingsTab = "symbol" | "status" | "scales" | "canvas"

const S_TABS: ReadonlyArray<{ id: SettingsTab; label: string; icon: ReactNode }> = [
  { id: "symbol", label: "Symbol", icon: <IconCandles size={18} /> },
  { id: "status", label: "Status line", icon: <Svg><path d="M4 7h10M4 12h16M4 17h7" /></Svg> },
  { id: "scales", label: "Scales and lines", icon: <Svg><path d="M19 4v16M15 6h4M16 10h3M15 14h4M16 18h3M4 16l4-5 3 3 3-4" /></Svg> },
  { id: "canvas", label: "Canvas", icon: <Svg><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 15l5-5 4 4 2-2 5 5" /></Svg> },
]

function Head({ children }: { children: string }) {
  return <div className="flex h-7 flex-none items-end pb-1 text-fu-13 font-bold text-fu-text-2">{children}</div>
}

function Check({ checked, label, onChange }: { checked: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("flex h-5 w-5 flex-none items-center justify-center rounded-[6px] border-0 p-0 text-fu-ink", checked ? "bg-fu-text" : "bg-fu-chip hover:bg-fu-hover")}
      style={checked ? { boxShadow: "inset 0 0 0 1.5px var(--text)" } : undefined}
    >
      {checked && <IconCheck size={14} strokeWidth={2.5} />}
    </button>
  )
}

function Swatch({ color, label, onChange }: { color: string; label: string; onChange: (c: string) => void }) {
  return (
    <label className="relative flex h-8 w-8 flex-none cursor-pointer items-center justify-center rounded-fu-input bg-fu-chip hover:bg-fu-hover">
      <span className="h-5 w-5 rounded-[4px]" style={{ background: color, boxShadow: "inset 0 0 0 1px var(--line-2)" }} />
      <input type="color" aria-label={label} value={color} onChange={(e) => onChange(e.target.value.toUpperCase())} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
    </label>
  )
}

function PillSelect({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <label className="relative flex h-9 w-[148px] flex-none cursor-pointer items-center justify-between rounded-fu-pill bg-fu-chip pl-4 pr-3 text-fu-14 font-semibold hover:bg-fu-hover">
      {value}
      <span className="flex text-fu-text-2">
        <IconChevronDown size={16} />
      </span>
      <select aria-label={`${label}, ${value}`} value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  )
}

function Row({ label, check, swatches, select, children }: { label: string; check?: ReactNode; swatches?: ReactNode; select?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex h-11 flex-none items-center gap-3">
      {check}
      <span className="min-w-0 flex-1 whitespace-nowrap text-fu-14">{label}</span>
      {swatches}
      {select}
      {children}
    </div>
  )
}

export function SettingsDialog({
  open,
  onOpenChange,
  value,
  onApply,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  value: ChartSettings
  onApply: (s: ChartSettings) => void
}) {
  const [tab, setTab] = useState<SettingsTab>("symbol")
  const [draft, setDraft] = useState<ChartSettings>(value)
  useEffect(() => {
    if (open) {
      setDraft(value)
      setTab("symbol")
    }
  }, [open, value])
  const set = <K extends keyof ChartSettings>(k: K, v: ChartSettings[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const label = S_TABS.find((t) => t.id === tab)?.label ?? ""
  return (
    <DialogShell open={open} onOpenChange={onOpenChange} title="Chart settings" width={680} height={480} padding={24} gap={16}>
      <div className="flex min-h-0 flex-1 gap-6">
        <div role="tablist" aria-orientation="vertical" aria-label="Settings sections" className="flex w-[184px] flex-none flex-col gap-1">
          {S_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "flex h-10 flex-none items-center gap-3 whitespace-nowrap rounded-fu-row border-0 px-3 text-left text-fu-14 font-semibold",
                tab === t.id ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:bg-fu-chip hover:text-fu-text"
              )}
            >
              <span className="flex flex-none">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
        <div role="tabpanel" aria-label={label} className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          {tab === "symbol" && (
            <>
              <Head>Candles</Head>
              {(
                [
                  ["Body", "body"],
                  ["Borders", "borders"],
                  ["Wick", "wick"],
                ] as const
              ).map(([l, k]) => (
                <Row
                  key={k}
                  label={l}
                  check={<Check checked={draft[k]} label={l} onChange={(v) => set(k, v)} />}
                  swatches={
                    <>
                      <Swatch color={draft.upColor} label={`${l} up colour`} onChange={(c) => set("upColor", c)} />
                      <Swatch color={draft.downColor} label={`${l} down colour`} onChange={(c) => set("downColor", c)} />
                    </>
                  }
                />
              ))}
              <Head>Data</Head>
              <Row label="Precision" select={<PillSelect label="Precision" value={draft.precision} options={["Default", "2", "4", "6", "8"]} onChange={(v) => set("precision", v)} />} />
              <Row label="Timezone" select={<PillSelect label="Timezone" value={draft.timezone} options={["UTC", "Local"]} onChange={(v) => set("timezone", v as ChartSettings["timezone"])} />} />
            </>
          )}
          {tab === "status" && (
            <>
              <Head>Symbol</Head>
              <Row label="Title" check={<Check checked={draft.title} label="Title" onChange={(v) => set("title", v)} />} />
              <Row label="OHLC values" check={<Check checked={draft.ohlc} label="OHLC values" onChange={(v) => set("ohlc", v)} />} />
              <Row label="Bar change values" check={<Check checked={draft.barChange} label="Bar change values" onChange={(v) => set("barChange", v)} />} />
              <Row label="Volume" check={<Check checked={draft.volume} label="Volume" onChange={(v) => set("volume", v)} />} />
            </>
          )}
          {tab === "scales" && (
            <>
              <Head>Price scale</Head>
              <Row label="Last price label" check={<Check checked={draft.lastPriceLabel} label="Last price label" onChange={(v) => set("lastPriceLabel", v)} />} />
              <Row label="High and low labels" check={<Check checked={draft.highLowLabels} label="High and low labels" onChange={(v) => set("highLowLabels", v)} />} />
              <Row label="Countdown to bar close" check={<Check checked={draft.countdown} label="Countdown to bar close" onChange={(v) => set("countdown", v)} />} />
              <Head>Lines</Head>
              <Row
                label="Last price line"
                check={<Check checked={draft.lastPriceLine} label="Last price line" onChange={(v) => set("lastPriceLine", v)} />}
                swatches={<Swatch color={draft.lineColor} label="Last price line colour" onChange={(c) => set("lineColor", c)} />}
              />
            </>
          )}
          {tab === "canvas" && (
            <>
              <Head>Chart</Head>
              <Row label="Background" swatches={<Swatch color={draft.background} label="Background colour" onChange={(c) => set("background", c)} />} />
              <Row label="Grid lines" swatches={<Swatch color={draft.gridColor} label="Grid lines colour" onChange={(c) => set("gridColor", c)} />} />
              <Row label="Crosshair" swatches={<Swatch color={draft.crosshairColor} label="Crosshair colour" onChange={(c) => set("crosshairColor", c)} />} />
              <Head>Scales</Head>
              <Row label="Text" swatches={<Swatch color={draft.textColor} label="Text colour" onChange={(c) => set("textColor", c)} />} />
              <Row label="Font size" select={<PillSelect label="Font size" value={draft.fontSize} options={["11", "12", "13", "14"]} onChange={(v) => set("fontSize", v)} />} />
            </>
          )}
        </div>
      </div>
      <div className="flex flex-none justify-end gap-2">
        <Button variant="secondary" size="md" className="px-5 font-bold" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button
          variant="primary"
          size="md"
          className="min-w-[88px]"
          onClick={() => {
            onApply(draft)
            onOpenChange(false)
          }}
        >
          Ok
        </Button>
      </div>
    </DialogShell>
  )
}

export { DEFAULT_CHART_SETTINGS }

// ---------------------------------------------------------------------------------------------------------------
// Go to
// ---------------------------------------------------------------------------------------------------------------
const two = (n: number) => String(n).padStart(2, "0")

function parseStamp(date: string, time: string): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim())
  const t = /^(\d{1,2}):(\d{2})$/.exec(time.trim())
  if (!d || !t) return null
  const ms = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]))
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null
}

function Field({ id, label, value, onChange, icon, invalid }: { id: string; label: string; value: string; onChange: (v: string) => void; icon: ReactNode; invalid: boolean }) {
  return (
    <div className="fu-well flex min-w-0 flex-1 flex-col gap-0.5 rounded-fu-block bg-fu-chip px-4 py-2" style={invalid ? { boxShadow: "inset 0 0 0 1.5px var(--down)" } : undefined}>
      <label htmlFor={id} className="h-[18px] text-fu-13 leading-[18px] text-fu-text-2">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          data-no-ring=""
          aria-invalid={invalid || undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-7 min-w-0 flex-1 border-0 bg-transparent p-0 text-fu-16 font-semibold tabular-nums text-fu-text outline-none"
        />
        <span className="flex flex-none text-fu-text-2">{icon}</span>
      </div>
    </div>
  )
}

export function GotoDialog({ open, onOpenChange, onGo }: { open: boolean; onOpenChange: (o: boolean) => void; onGo: (from: number, to?: number) => void }) {
  const [mode, setMode] = useState<"date" | "range">("date")
  const now = new Date()
  const today = `${now.getUTCFullYear()}-${two(now.getUTCMonth() + 1)}-${two(now.getUTCDate())}`
  const clock = `${two(now.getUTCHours())}:${two(now.getUTCMinutes())}`
  const [date, setDate] = useState(today)
  const [time, setTime] = useState(clock)
  const [from, setFrom] = useState(today)
  const [fromTime, setFromTime] = useState("00:00")
  const [to, setTo] = useState(today)
  const [toTime, setToTime] = useState(clock)
  const [tried, setTried] = useState(false)
  useEffect(() => {
    if (open) setTried(false)
  }, [open])
  const single = parseStamp(date, time)
  const a = parseStamp(from, fromTime)
  const b = parseStamp(to, toTime)
  const go = () => {
    setTried(true)
    if (mode === "date") {
      if (single === null) return
      onGo(single)
    } else {
      if (a === null || b === null || b <= a) return
      onGo(a, b)
    }
    onOpenChange(false)
  }
  return (
    <DialogShell open={open} onOpenChange={onOpenChange} title="Go to" width={440} padding={24} gap={16}>
      <div role="group" aria-label="Go to mode" className="flex h-11 flex-none gap-1 rounded-fu-pill bg-fu-chip p-1">
        {(
          [
            ["date", "Date"],
            ["range", "Custom range"],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            type="button"
            aria-pressed={mode === v}
            onClick={() => setMode(v)}
            className={cn("h-9 flex-1 rounded-fu-pill border-0 text-fu-14 font-bold", mode === v ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:text-fu-text")}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === "date" ? (
        <div className="flex flex-none gap-2">
          <Field id="goto-date" label="Date" value={date} onChange={setDate} icon={<IconCalendar size={18} />} invalid={tried && single === null} />
          <Field id="goto-time" label="Time" value={time} onChange={setTime} icon={<IconClock size={18} />} invalid={tried && single === null} />
        </div>
      ) : (
        <div className="flex flex-none flex-col gap-2">
          <div className="flex gap-2">
            <Field id="goto-from" label="From" value={from} onChange={setFrom} icon={<IconCalendar size={18} />} invalid={tried && a === null} />
            <Field id="goto-from-time" label="Time" value={fromTime} onChange={setFromTime} icon={<IconClock size={18} />} invalid={tried && a === null} />
          </div>
          <div className="flex gap-2">
            <Field id="goto-to" label="To" value={to} onChange={setTo} icon={<IconCalendar size={18} />} invalid={tried && (b === null || (a !== null && b <= a))} />
            <Field id="goto-to-time" label="Time" value={toTime} onChange={setToTime} icon={<IconClock size={18} />} invalid={tried && (b === null || (a !== null && b <= a))} />
          </div>
        </div>
      )}
      <div className="flex flex-none justify-end gap-2 pt-2">
        <Button variant="secondary" size="md" className="px-5 font-bold" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button variant="primary" size="md" className="min-w-[88px]" onClick={go}>
          Go to
        </Button>
      </div>
    </DialogShell>
  )
}
