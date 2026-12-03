"use client"

/**
 * Development gallery of every Fusion primitive (route `/dev/kit`). It is not exported from the
 * barrel and the route calls notFound() in a production build.
 */

import * as React from "react"
import {
  AmountField,
  AmountOutput,
  Avatar,
  Badge,
  Button,
  Card,
  ChangeBadge,
  ChangeText,
  Checkbox,
  Chip,
  CopyButton,
  DetailRow,
  DetailsList,
  Dialog,
  Divider,
  EmptyState,
  ErrorState,
  GweiMark,
  HealthBar,
  HealthFactor,
  IconApple,
  IconBell,
  IconCandles,
  IconCamera,
  IconCalendar,
  IconChevronDown,
  IconClose,
  IconCopy,
  IconDeposit,
  IconDiscord,
  IconExternal,
  IconFilter,
  IconFlip,
  IconFullscreen,
  IconGear,
  IconGlobe,
  IconGoogle,
  IconIndicators,
  IconInfo,
  IconLightning,
  IconLogout,
  IconMail,
  IconPasskey,
  IconPlus,
  IconQr,
  IconRefresh,
  IconSearch,
  IconSliders,
  IconStar,
  IconTabLend,
  IconTabMarkets,
  IconTabPortfolio,
  IconTabTrade,
  IconTelegram,
  IconWallet,
  IconWarning,
  IconWithdraw,
  IconX,
  Input,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
  Panel,
  PairIcon,
  Popover,
  PopoverContent,
  PopoverTrigger,
  PriceText,
  DimNumber,
  ProgressBlock,
  QRCode,
  Radio,
  RadioGroup,
  RadioTile,
  ResponsiveModal,
  SearchField,
  Segmented,
  Sheet,
  Skeleton,
  SkeletonGroup,
  SkeletonRow,
  Spark,
  Spinner,
  StatusLine,
  Switch,
  TableFooter,
  TableScroll,
  Td,
  Th,
  THead,
  Tabs,
  TextLink,
  LinkButton,
  Toaster,
  ToastView,
  TokenChip,
  TokenIcon,
  Tooltip,
  Tr,
  Well,
  toast,
  IconButton,
  Kbd,
  type AmountShortcutKey,
  type ProgressStep,
  type SortDirection,
} from "./index"
import { formatAmount, formatCompact, formatPct, formatPrice, formatUsd, shortAddress } from "../lib/format"
import { HF_SAMPLES } from "./kit-data"

// Layout helpers ---------------------------------------------------------------------------------

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="flex flex-col gap-4 border-t border-solid border-fu-line pt-8">
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-h`} className="m-0 text-fu-22 font-bold">
          {title}
        </h2>
        {note && <p className="m-0 max-w-[880px] text-fu-14 text-fu-text-2">{note}</p>}
      </div>
      {children}
    </section>
  )
}

function Cap({ children }: { children: React.ReactNode }) {
  return <span className="text-fu-12 font-medium text-fu-text-2">{children}</span>
}

function Row({ label, children, className }: { label?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className="flex flex-col gap-2">
      {label && <Cap>{label}</Cap>}
      <div className={className ?? "flex flex-wrap items-center gap-3"}>{children}</div>
    </div>
  )
}

/** A 390px wide frame on the ground: where the mobile variants are shown at desktop width. */
function Phone({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 max-w-full flex-col gap-2">
      <Cap>{label}</Cap>
      <div className="relative box-border w-[390px] max-w-full overflow-hidden rounded-fu-panel bg-fu-ground p-[17px]">
        {children}
      </div>
    </div>
  )
}

const LOGO_USDC = "/coins/USDC.png"
const LOGO_MON = "/coins/MON.png"

const SWATCHES: Array<[string, string]> = [
  ["ground", "--ground"],
  ["panel", "--panel"],
  ["raised", "--raised"],
  ["hover", "--hover"],
  ["chip", "--chip"],
  ["text", "--text"],
  ["text-2", "--text-2"],
  ["amber", "--amber"],
  ["up", "--up"],
  ["down", "--down"],
  ["hf-caution", "--hf-caution"],
  ["bar-1", "--bar-1"],
  ["bar-2", "--bar-2"],
  ["bar-3", "--bar-3"],
  ["series-2", "--series-2"],
  ["radio-ring", "--radio-ring"],
]

const TYPE_SCALE: Array<[string, string, string]> = [
  ["Display 44/48/800", "text-fu-44 font-extrabold", "$397.53"],
  ["Mobile amount 36/44/700", "text-fu-36 font-bold", "1,000"],
  ["h1 28/36/700", "text-fu-28 font-bold", "Markets"],
  ["Dialog title 22/28/700", "text-fu-22 font-bold", "Log in to Gwei"],
  ["Section 18/24/700", "text-fu-18 font-bold", "Your lending"],
  ["Body 14/20/400", "text-fu-14", "Wrapped MON, Monad's native token as an ERC-20."],
  ["Label 13/16/400", "text-fu-13 text-fu-text-2", "Price impact"],
  ["Tab bar 11/14/600", "text-fu-11 font-semibold", "Markets"],
]

// Gallery ----------------------------------------------------------------------------------------

export function KitGallery() {
  const [seg, setSeg] = React.useState("pro")
  const [side, setSide] = React.useState("buy")
  const [tab, setTab] = React.useState("balances")
  const [pill, setPill] = React.useState("all")
  const [sw1, setSw1] = React.useState(true)
  const [sw2, setSw2] = React.useState(false)
  const [radio, setRadio] = React.useState("mainnet")
  const [check, setCheck] = React.useState<boolean | "indeterminate">(true)
  const [amount, setAmount] = React.useState("100")
  const [amountM, setAmountM] = React.useState("1000")
  const [amountC, setAmountC] = React.useState("")
  const [active, setActive] = React.useState<AmountShortcutKey | null>(null)
  const [search, setSearch] = React.useState("")
  const [dialog, setDialog] = React.useState(false)
  const [sheet, setSheet] = React.useState(false)
  const [modal, setModal] = React.useState(false)
  const [wallet, setWallet] = React.useState("main")
  const [sort, setSort] = React.useState<{ key: string; dir: SortDirection }>({ key: "vol", dir: "desc" })
  const [steps, setSteps] = React.useState<ProgressStep[]>([
    { id: "a", label: "Approving USDC", status: "done" },
    { id: "b", label: "Buying WMON", status: "active" },
  ])

  const rows = [
    { sym: "WMON", name: "Wrapped MON", price: "0.034336", chg: -2.82, vol: "25630", spark: [5, 6, 5.5, 7, 6.2, 5.1, 4.8, 4.4] },
    { sym: "USDC", name: "USD Coin", price: "0.9999", chg: 0, vol: "601300", spark: [1, 1, 1, 1, 1, 1, 1, 1] },
    { sym: "APR", name: "Apriori", price: "0.13691", chg: 1.64, vol: "3110000", spark: [3, 3.2, 3.1, 3.6, 3.9, 4.4, 4.2, 5] },
    { sym: "NADS", name: "NADS", price: "0.000015", chg: -10.64, vol: "537.54", spark: [9, 8, 8.4, 7, 6.1, 5.5, 4, 3] },
  ]

  const toggleSort = (key: string) => setSort((s) => (s.key === key ? { key, dir: s.dir === "desc" ? "asc" : "desc" } : { key, dir: "desc" }))
  const sortLabel = (key: string, label: string) =>
    sort.key === key ? `Sorted by ${label}, ${sort.dir === "desc" ? "highest" : "lowest"} first` : `Sort by ${label}`

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-10 px-4 py-8 text-fu-14 lg:px-8">
      <Toaster desktopPosition={{ top: 16, right: 16 }} />
      <header className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <GweiMark />
          <h1 className="m-0 text-fu-28 font-bold">Fusion kit</h1>
          <Chip variant="outline">Development only</Chip>
        </div>
        <p className="m-0 max-w-[880px] text-fu-14 text-fu-text-2">
          Every primitive in every variant and state. Boxes marked 390 show the mobile variants at any viewport width. Resize the window below
          1024px to see the responsive pieces switch layout.
        </p>
      </header>

      {/* Tokens --------------------------------------------------------------------------------- */}
      <Section id="tokens" title="Tokens" note="Surface ladder, text, brand, direction, bars. Radii and shadows. Type scale.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {SWATCHES.map(([name, v]) => (
            <div key={name} className="flex flex-col gap-1.5">
              <div className="h-14 rounded-fu-block shadow-[inset_0_-1px_var(--line)]" style={{ background: `var(${v})` }} />
              <span className="text-fu-12 font-semibold">{name}</span>
              <span className="text-fu-12 text-fu-text-2">{v}</span>
            </div>
          ))}
        </div>
        <Row label="Radii: panel 20, block 14, row 12, sm 8, xs 6, input 10, pill, round">
          {[
            ["rounded-fu-panel", "20"],
            ["rounded-fu-block", "14"],
            ["rounded-fu-row", "12"],
            ["rounded-fu-sm", "8"],
            ["rounded-fu-xs", "6"],
            ["rounded-fu-input", "10"],
            ["rounded-fu-pill", "pill"],
            ["rounded-fu-round", "round"],
          ].map(([c, l]) => (
            <div key={c} className={`${c} flex h-14 w-20 items-center justify-center bg-fu-panel text-fu-12 text-fu-text-2`}>
              {l}
            </div>
          ))}
        </Row>
        <Row label="Shadows: toast, menu, pop, dialog">
          {["shadow-fu-toast", "shadow-fu-menu", "shadow-fu-pop", "shadow-fu-dialog"].map((c) => (
            <div key={c} className={`${c} flex h-14 w-28 items-center justify-center rounded-fu-block bg-fu-panel text-fu-12 text-fu-text-2`}>
              {c.replace("shadow-fu-", "")}
            </div>
          ))}
        </Row>
        <div className="flex flex-col gap-2">
          {TYPE_SCALE.map(([label, cls, sample]) => (
            <div key={label} className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="w-56 flex-none text-fu-12 text-fu-text-2">{label}</span>
              <span className={cls}>{sample}</span>
            </div>
          ))}
          <div className="flex items-baseline gap-4">
            <span className="w-56 flex-none text-fu-12 text-fu-text-2">Mono 13/400 (JetBrains Mono)</span>
            <span className="font-fu-mono text-fu-13">0.041834 &nbsp; 10.00K &nbsp; 535.45K</span>
          </div>
        </div>
      </Section>

      {/* Buttons -------------------------------------------------------------------------------- */}
      <Section id="buttons" title="Buttons" note="One amber primary button per view. Disabled and busy keep focus (aria-disabled) and ignore clicks.">
        <Row label="Primary by size: xs 28, sm 32, md 40, lg 44, xl 48, 2xl 52, 3xl 56">
          {(["xs", "sm", "md", "lg", "xl", "2xl", "3xl"] as const).map((s) => (
            <Button key={s} variant="primary" size={s}>
              {s}
            </Button>
          ))}
        </Row>
        <Row label="Variants">
          <Button variant="primary">Log in</Button>
          <Button variant="secondary">Deposit</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="pill">Pill</Button>
          <Button variant="light">Remove</Button>
          <Button variant="danger-text">Disconnect</Button>
          <Button variant="secondary" leadingIcon={<IconWallet size={16} />}>
            With icon
          </Button>
        </Row>
        <Row label="States: default, disabled, busy">
          <Button variant="primary" size="xl">Buy 2,903.70 WMON</Button>
          <Button variant="primary" size="xl" disabled>Enter amount</Button>
          <Button variant="primary" size="xl" loading>Approving</Button>
          <Button variant="secondary" disabled>Disabled</Button>
          <Button variant="secondary" loading>Busy</Button>
        </Row>
        <Row label="Ticket button (cta): 56/18/800 below 1024px, 48/16/700 from 1024px" className="flex w-full max-w-[420px] flex-col gap-3">
          <Button variant="primary" size="cta" fullWidth>Buy 2,903.70 WMON</Button>
          <Button variant="primary" size="cta" fullWidth disabled>Insufficient USDC</Button>
        </Row>
        <Row label="Brand buttons (login)" className="flex w-full max-w-[392px] flex-col gap-3">
          <Button variant="brand" size="2xl" fullWidth leadingIcon={<IconGoogle size={20} />}>Continue with Google</Button>
          <Button variant="brand" size="2xl" fullWidth leadingIcon={<IconApple size={20} />}>Continue with Apple</Button>
        </Row>
        <Row label="Icon buttons: 24, 28, 32, 40, 44, 56 (ghost, chip, solid, raised, amber)">
          {([24, 28, 32, 40, 44, 56] as const).map((s) => (
            <IconButton key={s} aria-label={`Settings ${s}`} size={s}><IconGear size={s >= 44 ? 20 : 16} /></IconButton>
          ))}
          <IconButton aria-label="Settings chip" tone="chip"><IconSliders size={20} /></IconButton>
          <IconButton aria-label="Flip" tone="solid" size={32}><IconFlip size={16} /></IconButton>
          <IconButton aria-label="Flip raised" tone="raised" size={44}><IconFlip size={18} /></IconButton>
          <IconButton aria-label="Withdraw" tone="amber" size={56}><IconWithdraw size={24} /></IconButton>
          <IconButton aria-label="Busy" loading><IconGear size={16} /></IconButton>
        </Row>
        <Row label="Quick buy (row and mobile), text links">
          <Button variant="secondary" size="sm" className="pl-3" leadingIcon={<IconLightning size={16} />}>Buy</Button>
          <IconButton aria-label="Quick buy" tone="chip" size={44}><IconLightning size={20} /></IconButton>
          <TextLink href="#kit">View on explorer</TextLink>
          <TextLink href="#kit" tone="muted">Muted underline</TextLink>
          <LinkButton>Use market rate</LinkButton>
          <Button variant="secondary" asChild size="sm"><a href="#kit">asChild link</a></Button>
        </Row>
        <Row label="Token chips: desktop (hover fill), mobile (chip fill), locked">
          <TokenChip symbol="USDC" src={LOGO_USDC} />
          <TokenChip symbol="WMON" src={LOGO_MON} locked />
          <TokenChip symbol="MON" src={LOGO_MON} size="lg" tone="chip" />
          <TokenChip symbol="tWETH" size="lg" tone="chip" />
        </Row>
      </Section>

      {/* Icons ---------------------------------------------------------------------------------- */}
      <Section id="icons" title="Icons" note="Copied from the boards. 24px viewBox, stroke 1.75. Tab bar icons are filled.">
        <div className="flex flex-wrap gap-4 text-fu-text">
          {[
            IconSearch, IconGear, IconSliders, IconBell, IconFilter, IconCandles, IconIndicators, IconFullscreen, IconCamera, IconCalendar,
            IconCopy, IconExternal, IconDeposit, IconWithdraw, IconWallet, IconPasskey, IconMail, IconInfo, IconWarning, IconFlip, IconRefresh,
            IconQr, IconGlobe, IconLogout, IconPlus, IconClose, IconChevronDown, IconX, IconTelegram, IconDiscord,
          ].map((I, i) => (
            <I key={i} size={22} />
          ))}
          <IconStar size={22} />
          <IconStar size={22} filled />
          <IconLightning size={22} />
          <IconGoogle size={22} />
          <IconApple size={22} />
          <span className="flex gap-4 text-[rgba(255,255,255,0.68)]">
            <IconTabTrade size={24} />
            <IconTabMarkets size={24} />
            <IconTabLend size={24} />
            <IconTabPortfolio size={24} />
          </span>
          <GweiMark />
        </div>
      </Section>

      {/* Chips ---------------------------------------------------------------------------------- */}
      <Section id="chips" title="Chips, badges, change">
        <Row label="Chip: info, outline, solid, interactive (asChild)">
          <Chip>Test tokens</Chip>
          <Chip variant="outline">Example data</Chip>
          <Chip variant="solid">Selected</Chip>
          <Chip asChild variant="info"><button type="button">Button chip</button></Chip>
          <span className="relative inline-flex h-11 w-11 items-center justify-center rounded-fu-round bg-fu-chip">
            <IconFilter size={20} />
            <Badge count={2} className="absolute right-0 top-0" />
          </span>
          <Badge kind="verified" />
          <Badge kind="known" />
          <Badge kind="unknown" />
        </Row>
        <Row label="ChangeBadge: md (desktop), sm (mobile row), lg (mobile header). Up, down, flat, stablecoin neutral, no data">
          <ChangeBadge value="1.64" />
          <ChangeBadge value="-2.82" />
          <ChangeBadge value="0" />
          <ChangeBadge value="12.4" neutral />
          <ChangeBadge value={null} />
          <ChangeBadge value="1.64" size="sm" />
          <ChangeBadge value="-10.64" size="sm" />
          <ChangeBadge value="-2.82" size="lg" />
        </Row>
        <Row label="ChangeText (ticker, trades)">
          <ChangeText value="1.64" />
          <ChangeText value="-2.82" />
          <ChangeText value="0" />
          <ChangeText value="-12.3" arrow />
          <ChangeText value="3.2" arrow />
        </Row>
      </Section>

      {/* Selection controls --------------------------------------------------------------------- */}
      <Section id="controls" title="Segmented, tabs, switch, radio, checkbox">
        <Row label="Segmented: sm (Lite / Pro, 4H / 1D), md side tabs (Buy / Sell), mobile (stretch)">
          <Segmented aria-label="Trading mode" value={seg} onValueChange={setSeg} options={[{ value: "lite", label: "Lite" }, { value: "pro", label: "Pro" }]} />
          <Segmented
            aria-label="Side"
            size="md"
            value={side}
            onValueChange={setSide}
            options={[
              { value: "buy", label: "Buy", tone: "up", icon: <IconWithdraw size={14} /> },
              { value: "sell", label: "Sell", tone: "down", icon: <IconDeposit size={14} /> },
            ]}
          />
          <Segmented aria-label="Mode locked" value="lite" onValueChange={() => {}} disabled options={[{ value: "lite", label: "Lite" }, { value: "pro", label: "Pro" }]} />
        </Row>
        <Row label="Tabs: pill 32, 36, 40, 44; with counts; underline" className="flex max-w-full flex-col gap-3 overflow-x-auto">
          <Tabs aria-label="Account tables" value={tab} onValueChange={setTab} items={[{ value: "balances", label: "Balances" }, { value: "lending", label: "Lending" }, { value: "open", label: "Open orders", count: 3 }, { value: "history", label: "History" }]} />
          <Tabs aria-label="Popover tabs" size={36} value={tab} onValueChange={setTab} items={[{ value: "balances", label: "Balances" }, { value: "lending", label: "Lending" }]} />
          <Tabs aria-label="Page filters" size={40} value={pill} onValueChange={setPill} items={[{ value: "all", label: "All", count: 52 }, { value: "trending", label: "Trending" }, { value: "new", label: "New" }, { value: "watch", label: "Watchlist" }]} />
          <Tabs aria-label="Underline" variant="underline" value={tab} onValueChange={setTab} items={[{ value: "balances", label: "Balances" }, { value: "lending", label: "Lending" }]} />
        </Row>
        <Row label="Switch: on, off, busy, locked">
          <Switch aria-label="On" checked={sw1} onCheckedChange={setSw1} />
          <Switch aria-label="Off" checked={sw2} onCheckedChange={setSw2} />
          <Switch aria-label="Busy" checked busy />
          <Switch aria-label="Locked" checked locked />
        </Row>
        <div className="grid max-w-[720px] gap-6 md:grid-cols-2">
          <RadioGroup aria-label="Network" value={radio} onValueChange={setRadio}>
            <RadioTile value="mainnet" label="Monad Mainnet" description="Chain ID 143" />
            <RadioTile value="testnet" label="Monad Testnet" description="Chain ID 10143" />
          </RadioGroup>
          <div className="flex flex-col gap-3">
            <RadioGroup aria-label="Bare radios" value={radio} onValueChange={setRadio}>
              <Radio value="mainnet" label="Mainnet" />
              <Radio value="testnet" label="Testnet" />
            </RadioGroup>
            <Checkbox label="Use as collateral" checked={check} onCheckedChange={setCheck} />
            <Checkbox label="Unchecked" checked={false} onCheckedChange={() => {}} />
          </div>
        </div>
      </Section>

      {/* Surfaces ------------------------------------------------------------------------------- */}
      <Section id="surfaces" title="Panel, card, well, rows">
        <div className="grid gap-3 md:grid-cols-3">
          <Panel padding={4} className="bg-transparent">
            <Cap>Panel, padding 16</Cap>
            <Card className="mt-3" padding="sm">Card on a panel (raised, r14)</Card>
            <Card className="mt-2" padding="sm" interactive>Interactive card</Card>
            <Divider className="my-3" />
            <div className="flex h-8 items-center gap-3">
              <Cap>Stat</Cap>
              <Divider orientation="vertical" strong />
              <Kbd>/</Kbd>
            </div>
          </Panel>
          <Panel padding={4}>
            <DetailsList>
              <DetailRow label="Rate">1 WMON = 0.03434 USDC</DetailRow>
              <DetailRow label="Price impact">&lt; 0.01%</DetailRow>
              <DetailRow label="Min. received">2,889.18 WMON</DetailRow>
              <DetailRow label="Network fee">&asymp; 0.0021 MON</DetailRow>
              <DetailRow label="Price impact" highlight>
                <span className="inline-flex items-center gap-1"><IconWarning size={14} />2.84%</span>
              </DetailRow>
            </DetailsList>
          </Panel>
          <Panel padding={4}>
            <Well>
              <Cap>Well, focus shows the white inset ring</Cap>
              <input aria-label="Demo input" data-no-ring="" className="mt-2 h-10 w-full border-0 bg-transparent p-0 text-fu-24 font-bold text-fu-text outline-none" defaultValue="Try focus" />
            </Well>
          </Panel>
        </div>
      </Section>

      {/* Inputs --------------------------------------------------------------------------------- */}
      <Section id="inputs" title="Inputs and amount fields" note="inputmode decimal, pasted text is cleaned (try 1,000.50 or abc12.3.4), decimals are cut at the token limit (6 here).">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="flex flex-col gap-4">
            <Input label="Email" placeholder="you@example.com" leadingIcon={<IconMail size={18} />} />
            <Input label="Wallet name" tone="hover" fieldSize={44} defaultValue="Main wallet" />
            <Input label="With error" defaultValue="x" error="Use 1 to 24 characters." />
            <Input label="With hint" hint="Shown to you only." placeholder="Hint" />
            <Input label="Disabled" disabled defaultValue="Locked" />
            <SearchField aria-label="Search tokens and pairs" placeholder="Search tokens and pairs" kbd="/" value={search} onValueChange={setSearch} />
            <SearchField aria-label="Search tokens" placeholder="Search tokens" tone="chip" size="mobile" value={search} onValueChange={setSearch} />
          </div>
          <div className="flex flex-col gap-3">
            <Cap>Desktop wells (size sm)</Cap>
            <div className="relative flex w-[340px] max-w-full flex-col gap-1 rounded-fu-panel bg-fu-panel p-4">
              <AmountField
                size="sm"
                label="You pay"
                value={amount}
                onValueChange={setAmount}
                maxDecimals={6}
                balance="312.40 USDC"
                onBalanceClick={() => setAmount("312.40")}
                balanceLabel="Use full balance, 312.40 USDC"
                token={<TokenChip symbol="USDC" src={LOGO_USDC} />}
                shortcuts="percent"
                onShortcut={(k) => setAmount(k === "max" ? "312.40" : String((312.4 * Number(k)) / 100))}
              />
              <AmountOutput size="sm" label="You receive" aria-label="You receive estimate" value="2,903.70" token={<TokenChip symbol="WMON" src={LOGO_MON} locked />} />
            </div>
            <div className="flex w-[340px] max-w-full flex-col gap-2 rounded-fu-panel bg-fu-panel p-4">
              <Cap>Locked (quote locked) and Lend chips with active state</Cap>
              <AmountField size="sm" label="You pay" value="100" onValueChange={() => {}} locked token={<TokenChip symbol="USDC" src={LOGO_USDC} locked />} shortcuts="percent" />
              <AmountField size="sm" label="Amount" value="50" onValueChange={() => {}} shortcuts="percent" activeShortcut={active ?? "50"} onShortcut={setActive} footer={<div className="flex h-5 items-center justify-between text-fu-13 text-fu-text-2"><span>$50.00</span><span>Variable</span></div>} />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-6">
          <Phone label="390 mobile: lg card, Max chips 44">
            <div className="flex flex-col gap-2">
              <AmountField
                size="lg"
                label="You pay"
                value={amountM}
                onValueChange={setAmountM}
                balance="Balance: 2,480.00 MON"
                token={<TokenChip symbol="MON" src={LOGO_MON} size="lg" tone="chip" />}
                shortcuts="percent"
              />
              <AmountOutput size="lg" label="You receive" aria-label="Amount you receive in USDC" value="34.23" balance="Balance: 312.40 USDC" token={<TokenChip symbol="USDC" src={LOGO_USDC} size="lg" tone="chip" />} />
            </div>
          </Phone>
          <Phone label="390 mobile Pro: compact h64 with Half and Max">
            <div className="flex flex-col gap-2">
              <AmountField size="compact" label="You pay" value={amountC} onValueChange={setAmountC} shortcuts="half-max" token={<TokenChip symbol="USDC" src={LOGO_USDC} size="lg" tone="chip" className="px-2" />} />
              <AmountOutput size="compact" label="You receive" aria-label="You receive estimate" value="" />
            </div>
          </Phone>
        </div>
      </Section>

      {/* Token, price, spark -------------------------------------------------------------------- */}
      <Section id="data" title="Token icon, avatar, price text, sparkline, formatting">
        <Row label="TokenIcon: logo, broken URL (monogram), no logo, sizes 20 to 44">
          <TokenIcon src={LOGO_MON} symbol="MON" size={20} />
          <TokenIcon src={LOGO_USDC} symbol="USDC" size={24} />
          <TokenIcon src={LOGO_USDC} symbol="USDC" size={32} />
          <TokenIcon src="/missing.png" symbol="tWETH" size={36} />
          <TokenIcon symbol="EURm" size={40} />
          <TokenIcon symbol="GBPm" size={44} monogramTone="strong" />
          <PairIcon base={{ symbol: "WMON", src: LOGO_MON }} />
          <PairIcon base={{ symbol: "WMON", src: LOGO_MON }} quote={{ symbol: "USDC", src: LOGO_USDC }} overlap />
          <Avatar label="8f" />
          <Avatar address="0x5d0c000000000000000000000000000000a7e3" size={40} />
          <Avatar address="0x5d0c000000000000000000000000000000a7e3" size={40} identicon />
          <Avatar label="zee" size={48} />
        </Row>
        <Row label="PriceText: hero 6 decimals dim 2, auto rule, subscript zeros, dimmed decimals, DimNumber">
          <span className="text-fu-20 font-bold"><PriceText value="0.034336" decimals={6} dim={2} /></span>
          <PriceText value="0.034336" />
          <PriceText value="1.119" />
          <PriceText value="1.1190" keepZeros />
          <PriceText value="0.000015" />
          <PriceText value="0.0025" />
          <PriceText value="2903.7" />
          <span className="text-fu-24 font-bold"><PriceText value="397.53" dim="decimals" /></span>
          <span className="text-fu-24 font-bold"><DimNumber text="2,903.70" dim={3} /></span>
        </Row>
        <Row label="Format helpers">
          <span>{formatAmount("2480", { minDecimals: 2 })}</span>
          <span>{formatAmount("0.00210000")}</span>
          <span>{formatUsd("85.15")}</span>
          <span>{formatPct(1.64)}</span>
          <span>{formatPct(-2.82)}</span>
          <span>{formatCompact(3110000)}</span>
          <span>{formatCompact(586100)}</span>
          <span>{formatCompact(25630, { precise: true })}</span>
          <span>{formatPrice("0.0000000123").text}</span>
          <span>{shortAddress("0x7c1e00000000000000000000000000000000a94b")}</span>
        </Row>
        <Row label="Spark: up, down, flat, no area">
          <Spark series={[1, 2, 1.6, 3, 2.8, 4]} />
          <Spark series={[4, 3.2, 3.5, 2, 2.2, 1]} />
          <Spark series={[1, 1, 1, 1, 1, 1]} trend="flat" />
          <Spark series={[1, 2, 1.6, 3, 2.8, 4]} area={false} />
        </Row>
      </Section>

      {/* Table ---------------------------------------------------------------------------------- */}
      <Section id="table" title="Table" note="Sticky header, sortable columns, hover row, link row. Narrow containers scroll sideways inside the panel.">
        <Panel padding={2} className="flex h-[336px] flex-col">
          <TableScroll aria-label="Tokens" cols="minmax(200px,2fr) 1fr 1fr 1fr 120px 96px" minWidth={760}>
            <THead>
              <Th>Token</Th>
              <Th align="right" sort={sort.key === "price" ? sort.dir : null} onSort={() => toggleSort("price")} sortLabel={sortLabel("price", "price")}>Price</Th>
              <Th align="right" sort={sort.key === "chg" ? sort.dir : null} onSort={() => toggleSort("chg")} sortLabel={sortLabel("chg", "24h")}>24h</Th>
              <Th align="right" sort={sort.key === "vol" ? sort.dir : null} onSort={() => toggleSort("vol")} sortLabel={sortLabel("vol", "volume")}>Volume</Th>
              <Th align="right">7d</Th>
              <Th align="right">Last</Th>
            </THead>
            {rows.map((r) => (
              <Tr key={r.sym}>
                <Td className="gap-3">
                  <TokenIcon src={r.sym === "USDC" ? LOGO_USDC : r.sym === "WMON" ? LOGO_MON : null} symbol={r.sym} size={32} />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-fu-14 font-bold leading-5">{r.sym}</span>
                    <span className="truncate text-fu-13 text-fu-text-2">{r.name}</span>
                  </span>
                  <CopyButton value="0x3bd359c1119da7da1d913d1c4d2b7c461115433a" className="ml-1" />
                </Td>
                <Td align="right" className="font-semibold"><PriceText value={r.price} /></Td>
                <Td align="right"><ChangeBadge value={r.chg} neutral={r.sym === "USDC"} /></Td>
                <Td align="right" muted>{formatCompact(r.vol)}</Td>
                <Td align="right"><Spark series={r.spark} trend={r.chg === 0 ? "flat" : r.chg > 0 ? "up" : "down"} /></Td>
                <Td align="right" interactive>
                  <Button variant="secondary" size="sm" className="pl-3" leadingIcon={<IconLightning size={16} />}>Buy</Button>
                </Td>
              </Tr>
            ))}
            {[0, 1].map((i) => (
              <div key={i} role="row" className="grid grid-cols-[var(--fu-cols)] items-center gap-x-4 px-4" style={{ height: 56 }}>
                <SkeletonRow className="col-span-6 !px-0" />
              </div>
            ))}
          </TableScroll>
          <TableFooter>Showing 4 of 52<Button variant="ghost" size="xs">Load more</Button></TableFooter>
        </Panel>
      </Section>

      {/* Overlays ------------------------------------------------------------------------------- */}
      <Section id="overlays" title="Dialog, sheet, popover, menu, tooltip, copy, QR">
        <Row label="Open each overlay">
          <Button variant="secondary" onClick={() => setDialog(true)}>Dialog</Button>
          <Button variant="secondary" onClick={() => setSheet(true)}>Sheet</Button>
          <Button variant="secondary" onClick={() => setModal(true)}>ResponsiveModal</Button>
          <Popover>
            <PopoverTrigger asChild><Button variant="secondary">Popover</Button></PopoverTrigger>
            <PopoverContent width={360} padding={20} elevation="pop">
              <div className="flex flex-col gap-3">
                <h3 className="m-0 text-fu-18 font-bold">Slippage</h3>
                <p className="m-0 text-fu-13 text-fu-text-2">Applies to this order only</p>
                <Segmented aria-label="Tolerance" size="sm" value="0.5" onValueChange={() => {}} options={[{ value: "0.1", label: "0.1%" }, { value: "0.5", label: "0.5%" }, { value: "1", label: "1%" }]} />
              </div>
            </PopoverContent>
          </Popover>
          <Menu>
            <MenuTrigger asChild>
              <button type="button" aria-label="Account menu" className="flex h-10 items-center gap-2 rounded-fu-pill border-0 bg-fu-chip pl-1 pr-4 text-fu-14 font-semibold text-fu-text">
                <Avatar label="8f" size={32} />0x8f3a…41c2<span className="font-medium text-fu-text-2">$397.53</span>
              </button>
            </MenuTrigger>
            <MenuContent width={320}>
              <div className="flex items-center gap-3 px-3 py-2">
                <Avatar label="8f" size={40} />
                <div className="flex flex-col"><span className="text-fu-14 font-semibold leading-5">zee</span><span className="text-fu-13 text-fu-text-2">zee@example.com</span></div>
              </div>
              <MenuSeparator />
              <MenuLabel>Wallets</MenuLabel>
              <MenuRadioGroup value={wallet} onValueChange={setWallet}>
                <MenuRadioItem value="main" leading={<Avatar label="8f" size={24} />} description="0x8f3a…41c2" balance="$397.53">Main wallet</MenuRadioItem>
                <MenuRadioItem value="w2" leading={<Avatar label="5d" size={24} />} description="0x5d0c…a7e3" balance="$0.00">Wallet 2</MenuRadioItem>
              </MenuRadioGroup>
              <MenuItem icon={<IconPlus size={18} />}>New wallet</MenuItem>
              <MenuSeparator />
              <MenuItem icon={<IconLogout size={18} />}>Log out</MenuItem>
            </MenuContent>
          </Menu>
          <Tooltip content="Copied"><Button variant="secondary" aria-label="Hover for tooltip">Tooltip</Button></Tooltip>
          <CopyButton value="0x3bd359c1119da7da1d913d1c4d2b7c461115433a" />
        </Row>
        <Row label="QR code, placeholder">
          <QRCode value="0x3bd359c1119da7da1d913d1c4d2b7c461115433a" size={160} />
          <QRCode value={null} size={160} />
        </Row>
        <Dialog open={dialog} onOpenChange={setDialog} title="Log in to Gwei" description="Use a passkey, Google, Apple or email.">
          <Button variant="primary" size="2xl" fullWidth>Continue</Button>
          <Button variant="brand" size="2xl" fullWidth leadingIcon={<IconGoogle size={20} />}>Continue with Google</Button>
        </Dialog>
        <Sheet open={sheet} onOpenChange={setSheet} title="Account">
          <div className="flex flex-col rounded-fu-panel">
            {["Network", "Settings", "Log out"].map((t) => (
              <div key={t} className="flex h-14 items-center gap-3 border-b border-solid border-fu-line px-3 text-fu-16 font-semibold last:border-b-0">
                <IconGlobe size={22} className="text-fu-text-2" />{t}
              </div>
            ))}
          </div>
        </Sheet>
        <ResponsiveModal open={modal} onOpenChange={setModal} title="Responsive" description="A dialog at 1024px and wider, a sheet below.">
          <Button variant="secondary" size="lg" fullWidth onClick={() => setModal(false)}>Close</Button>
        </ResponsiveModal>
      </Section>

      {/* Status --------------------------------------------------------------------------------- */}
      <Section id="status" title="Skeleton, empty, error, status line, health factor, progress">
        <div className="grid gap-4 md:grid-cols-2">
          <Panel padding={2}>
            <SkeletonGroup label="Loading markets">
              <SkeletonRow />
              <SkeletonRow pulse />
              <div className="flex flex-col gap-2 px-4 py-2">
                <Skeleton w={136} />
                <Skeleton w={96} h={10} faint />
                <Skeleton w={32} circle />
              </div>
            </SkeletonGroup>
          </Panel>
          <div className="flex flex-col gap-3">
            <EmptyState title="Nothing supplied yet" />
            <EmptyState variant="card" icon={<IconPasskey size={22} />} title="No passkeys yet" description="Add one to log in without a password." action={<Button variant="secondary" size="lg">Add passkey</Button>} />
            <EmptyState variant="panel" title="Supply an asset to start earning. What you supply can also back a loan." />
          </div>
          <Panel className="min-h-[200px]"><ErrorState title="Couldn’t load lending markets." action={<Button variant="secondary" size="lg">Try again</Button>} /></Panel>
          <Panel className="min-h-[200px]"><ErrorState variant="page" title="Couldn’t load tWMON2." description="Check your connection and try again." action={<Button variant="secondary" size="lg">Try again</Button>} /></Panel>
        </div>
        <div className="flex max-w-[640px] flex-col gap-2">
          <StatusLine kind="progress">Approving token…</StatusLine>
          <StatusLine kind="success" link={{ label: "View on Monadscan", href: "#kit" }}>Supplied 100.00 tWMON2</StatusLine>
          <StatusLine kind="warning">Supply failed. Couldn’t reach the network, so nothing was sent.</StatusLine>
          <StatusLine kind="info" link={{ label: "Get test tokens", href: "#kit" }}>You need 40.00 tWMON2 more.</StatusLine>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Panel className="flex flex-col gap-4">
            <Cap>Health factor tiers</Cap>
            {HF_SAMPLES.map((v, i) => (
              <div key={i} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-6">
                  <HealthFactor value={v} variant="stat" />
                  <HealthFactor value={v} variant="inline" />
                </div>
                <HealthBar value={v} />
              </div>
            ))}
          </Panel>
          <div className="flex flex-col gap-3">
            <Panel className="flex flex-col gap-3">
              <HealthFactor value={1.8} next={1.35} variant="meter" />
              <HealthFactor value={null} next={2.4} variant="meter" />
              <HealthFactor value={1.1} variant="row" />
              <HealthFactor value={null} variant="row" />
            </Panel>
            <Panel className="flex flex-col gap-3">
              <Cap>ProgressBlock (idle, active, done, failed, skipped)</Cap>
              <ProgressBlock steps={steps} />
              <div className="flex gap-2">
                <Button size="xs" variant="secondary" onClick={() => setSteps([{ id: "a", label: "Approving USDC", status: "active" }, { id: "b", label: "Buying WMON", status: "idle" }])}>Step 1</Button>
                <Button size="xs" variant="secondary" onClick={() => setSteps([{ id: "a", label: "Approving USDC", status: "done" }, { id: "b", label: "Buying WMON", status: "active" }])}>Step 2</Button>
                <Button size="xs" variant="secondary" onClick={() => setSteps([{ id: "a", label: "Approving USDC", status: "done" }, { id: "b", label: "Buying WMON", status: "failed" }])}>Failed</Button>
              </div>
              <ProgressBlock steps={[{ id: "x", label: "Wrapping", status: "done" }, { id: "y", label: "Approving", status: "skipped" }, { id: "z", label: "Swapping to USDC", status: "active" }]} />
              <ProgressBlock steps={[{ id: "s", label: "Placing limit order", status: "active" }]} />
            </Panel>
          </div>
        </div>
        <Row label="Spinner sizes 14, 16, 20; ink tone"><Spinner size={14} /><Spinner /><Spinner size={20} /><span className="inline-flex rounded-fu-pill bg-fu-amber p-2"><Spinner tone="ink" /></span></Row>
      </Section>

      {/* Toasts --------------------------------------------------------------------------------- */}
      <Section id="toasts" title="Toasts" note="Static views first, then the store: the buttons fire real toasts in the top right (desktop) or top (mobile).">
        <div className="flex flex-wrap gap-6">
          <div className="flex max-w-full flex-col gap-3 overflow-x-auto">
            <Cap>Desktop 448 x 64</Cap>
            <ToastView kind="progress" title="Wrapping 100 MON" line="Waiting for confirmation" />
            <ToastView kind="success" title="Wrap complete" line="Wrapped 100.00 MON to WMON" actions={[{ label: "View on explorer", href: "#kit" }]} countdown={{ ms: 5000, staticShare: 0.8 }} />
            <ToastView kind="error" title="Sell failed" line={<>Price moved past your <TextLink href="#kit" tone="muted">0.5% slippage</TextLink></>} actions={[{ label: "Retry", onClick: () => {} }]} />
            <ToastView kind="error" title="Buy failed" line="No MON for the network fee" actions={[{ label: "Deposit MON", onClick: () => {} }]} />
            <ToastView kind="error" title="Buy cancelled" line="Signing was cancelled. Nothing was sent." />
            <ToastView kind="progress" title="Still confirming" line="Taking longer than usual" actions={[{ label: "View on explorer", href: "#kit" }]} />
          </div>
          <Phone label="390 mobile">
            <div className="flex flex-col gap-3">
              <ToastView layout="mobile" kind="progress" title="Wrapping 100 MON" line="Waiting for confirmation" />
              <ToastView layout="mobile" kind="success" title="Limit order filled" line="Bought 3,030.30 WMON at 0.033000" actions={[{ label: "View on explorer", href: "#kit" }]} />
              <ToastView layout="mobile" kind="error" title="Buy failed" line="Price moved past your 0.5% slippage. Only the network fee was spent." actions={[{ label: "Retry", onClick: () => {} }, { label: "Slippage", href: "#kit" }]} />
              <ToastView layout="mobile" kind="error" title="Buy failed" line="No MON for the network fee." actions={[{ label: "Deposit MON", onClick: () => {} }]} />
              <div className="relative pb-2">
                <div aria-hidden="true" className="absolute -bottom-0 left-2 right-2 top-2 rounded-fu-panel bg-fu-panel" />
                <ToastView layout="mobile" kind="success" title="Limit order filled" line="Bought 3,030.30 WMON at 0.033000" />
              </div>
            </div>
          </Phone>
        </div>
        <div className="mt-6 flex flex-wrap gap-6">
          <div className="flex max-w-full flex-col gap-3 overflow-x-auto">
            <Cap>Stacked, no countdown (N-Account-Welcome)</Cap>
            <ToastView kind="success" arrange="stacked" dismissible title="Wallet ready" line="Deposit to start trading." actions={[{ label: "Deposit", variant: "button", onClick: () => {} }]} />
            <Cap>Stacked with detail and countdown, 360 wide (N-Limit-Filled-Markets)</Cap>
            <ToastView
              kind="success"
              arrange="stacked"
              dismissible
              className="w-[360px]"
              title="Limit order filled"
              line="3,030.30 WMON for 100.00 USDC"
              detail="WMON / USDC · 0.033000"
              actions={[{ label: "View on explorer", href: "#kit" }]}
              countdown={{ ms: 5000, staticShare: 0.8 }}
            />
            <Cap>Three lines (T-QuickBuy failed)</Cap>
            <ToastView kind="error" lines={3} title="Quick buy failed" line="Price moved past your 0.5% slippage. Only the network fee (about 0.0021 MON) was spent. Try again." actions={[{ label: "Retry", onClick: () => {} }]} />
            <Cap>Compact (N-Alerts-List)</Cap>
            <ToastView kind="success" arrange="compact" title="Alert removed" actions={[{ label: "Undo", onClick: () => {} }]} />
            <Cap>Pill (G-Faucet)</Cap>
            <ToastView kind="success" arrange="pill" dismissible title="Claimed 1,000 tUSDC2" actions={[{ label: "View on explorer", href: "#kit" }]} />
          </div>
          <Phone label="390 mobile, actions aside">
            <div className="flex flex-col gap-3">
              <ToastView layout="mobile" kind="success" arrange="stacked" mobileActions="aside" title="Wallet ready" line="Deposit to start trading." actions={[{ label: "Deposit", variant: "button", onClick: () => {} }]} />
              <ToastView layout="mobile" kind="success" arrange="compact" title="Alert removed" actions={[{ label: "Undo", onClick: () => {} }]} />
            </div>
          </Phone>
        </div>
        <Row label="Fire from the store">
          <Button variant="secondary" size="sm" onClick={() => toast.success({ id: "kit-centre", title: "Limit order filled", line: "3,030.30 WMON for 100.00 USDC", detail: "WMON / USDC · 0.033000", layout: "stacked", placement: "top-centre", dismissible: true, actions: [{ label: "View on explorer", href: "#kit" }] })}>Top centre</Button>
          <Button variant="secondary" size="sm" onClick={() => toast.success({ id: "kit-bottom", title: "Claimed 1,000 tUSDC2", layout: "pill", placement: "bottom-centre", dismissible: true, countdown: false, actions: [{ label: "View on explorer", href: "#kit" }] })}>Bottom centre</Button>
          <Button variant="secondary" size="sm" onClick={() => toast.success({ title: "Swap complete", line: "Received 2,903.70 WMON for 100 USDC", actions: [{ label: "View on explorer", href: "#kit" }] })}>Success</Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const id = toast.progress({ title: "Swapping 1,000 MON", line: "For USDC, waiting for confirmation" })
              setTimeout(() => toast.update(id, { kind: "success", title: "Swap complete", line: "Received 34.23 USDC for 1,000 MON", actions: [{ label: "View on explorer", href: "#kit" }] }), 2000)
            }}
          >
            Progress then success
          </Button>
          <Button variant="secondary" size="sm" onClick={() => toast.error({ title: "Swap failed", line: "Price moved past your 0.5% slippage", actions: [{ label: "Retry", onClick: () => toast.dismiss() }] })}>Error</Button>
          <Button variant="secondary" size="sm" onClick={() => { toast.error({ title: "Buy cancelled", line: "Signing was cancelled. Nothing was sent." }); toast.success({ title: "Order cancelled" }) }}>Stack of 2</Button>
          <Button variant="ghost" size="sm" onClick={() => toast.dismiss()}>Dismiss all</Button>
        </Row>
      </Section>

      {/* Glass ---------------------------------------------------------------------------------- */}
      <Section id="glass" title="Glass tab bar and scroll edge" note="Utilities .fu-glass-bar, .fu-scroll-edge and .fu-fade-bottom. The shell builds the real tab bar on top of them.">
        <div className="flex flex-wrap gap-6">
          <Phone label="390 mobile: regular glass over scrolling rows">
            <div className="relative h-[320px] overflow-hidden rounded-fu-block bg-fu-ground">
              <div className="flex flex-col gap-1 overflow-hidden px-1 pt-1">
                {rows.concat(rows).map((r, i) => (
                  <div key={i} className="flex h-16 items-center gap-3">
                    <TokenIcon symbol={r.sym} size={40} src={null} />
                    <div className="flex flex-1 flex-col"><span className="text-fu-16 font-semibold">{r.sym}</span><span className="text-fu-13 text-fu-text-2">Vol $3.11M</span></div>
                    <ChangeBadge value={r.chg} size="sm" />
                  </div>
                ))}
              </div>
              <div className="fu-fade-bottom" />
              <div className="fu-scroll-edge" aria-hidden="true" />
              <nav aria-label="Primary" className="fu-glass-bar absolute bottom-5 left-4 right-4 z-fu-sticky flex h-[62px] rounded-fu-tabbar p-1">
                {[
                  ["Trade", IconTabTrade, false],
                  ["Markets", IconTabMarkets, true],
                  ["Lend", IconTabLend, false],
                  ["Portfolio", IconTabPortfolio, false],
                ].map(([label, I, on]) => {
                  const Icon = I as typeof IconTabTrade
                  return (
                    <a
                      key={label as string}
                      href="#glass"
                      aria-current={on ? "page" : undefined}
                      className={`flex h-[54px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[27px] text-fu-11 font-semibold ${on ? "text-fu-amber" : "text-[rgba(255,255,255,0.68)]"}`}
                    >
                      <Icon size={24} />
                      {label as string}
                    </a>
                  )
                })}
              </nav>
            </div>
          </Phone>
        </div>
      </Section>
    </div>
  )
}
