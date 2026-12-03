"use client"

/**
 * Token info panel under the order ticket (F-Trade): "About <TOKEN>", the contract address with copy and explorer, the
 * description, links and "Token safety". A safety row shows only when its value is known, and "Token safety" hides when no row
 * is known. A missing description shows no line. An unknown token shows the "Unknown" badge and a warning line.
 */
import type { ReactNode } from "react"

import { getMode, useExplorer, useTokenMetadata, useTokenSafety, type Address, type Token } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { shortAddress } from "@/fusion/lib/format"
import { Badge, CopyButton, IconButton, IconDiscord, IconExternal, IconGlobe, IconTelegram, IconX, Skeleton } from "@/fusion/ui"

import { symbolText } from "./lib"

const CHIP = "flex h-7 items-center gap-1 rounded-fu-pill bg-fu-chip pl-2 pr-3 text-fu-13 font-semibold leading-4 text-fu-text hover:bg-fu-hover"

function ExtLink({ href, icon, children, label }: { href: string; icon: ReactNode; children?: ReactNode; label?: string }) {
  const safe = /^https?:\/\//i.test(href) ? href : `https://${href}`
  return (
    <a href={safe} target="_blank" rel="noopener noreferrer" aria-label={label} className={cn(CHIP, !children && "px-2")}>
      {icon}
      {children}
    </a>
  )
}

function xUrl(handle: string): string {
  if (/^https?:\/\//i.test(handle)) return handle
  return `https://x.com/${handle.replace(/^@/, "")}`
}

function pct(n: number | null | undefined): string | null {
  return n == null ? null : `${Math.round(n * 100) / 100}%`
}

/**
 * `GET /api/tokens/{address}/safety` does not exist on the backend yet (this phase builds no routes). The live service would probe it and
 * log a 404 on every page load, so live mode skips the call and "Token safety" stays hidden. Flip this when the route ships.
 */
const SAFETY_ENDPOINT_READY = false

export interface TokenInfoProps {
  base: Address
  token: Token | null | undefined
  /** `true` when no source knows the token (N-Trade-NotFound `kind: unknown`). */
  unknown: boolean
  loading: boolean
}

export function TokenInfo({ base, token, unknown, loading }: TokenInfoProps) {
  const meta = useTokenMetadata(base).data
  const safety = useTokenSafety(SAFETY_ENDPOINT_READY || getMode("market") !== "live" ? base : null).data
  const { addressUrl } = useExplorer()
  const symbol = symbolText(token?.symbol, base)

  if (loading) {
    return (
      <section aria-label="Token info" className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden rounded-fu-panel bg-fu-panel px-4 py-3">
        <div role="status" aria-busy="true" aria-label="Loading token info" className="flex flex-col gap-3">
          <Skeleton w={120} h={12} />
          <Skeleton w="88%" h={10} faint />
          <Skeleton w="62%" h={10} faint />
        </div>
      </section>
    )
  }

  const rows: Array<[string, string | null | undefined]> = [
    ["Top 10 holders", pct(safety?.topHolders)],
    ["Dev holding", pct(safety?.devHolding)],
    ["Freeze authority", safety?.freezeAuthority],
    ["Mint authority", safety?.mintAuthority],
    ["DEX paid", safety?.dexPaid],
  ]
  const known = rows.filter(([, value]) => value != null)
  const addressActions = (
    <span className="flex items-center gap-0.5 font-fu-mono text-fu-12 text-fu-text-2">
      {shortAddress(base, 6, 4)}
      <CopyButton value={base} label="Copy contract address" />
      <IconButton aria-label="View on explorer" size={24} asChild>
        <a href={addressUrl(base)} target="_blank" rel="noopener noreferrer">
          <IconExternal size={14} />
        </a>
      </IconButton>
    </span>
  )

  return (
    <section aria-label="Token info" className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overflow-x-hidden rounded-fu-panel bg-fu-panel px-4 py-3">
      <div className={cn("flex flex-none items-center justify-between gap-2", unknown ? "h-[22px]" : "h-6")}>
        <span className="flex items-center gap-2 whitespace-nowrap text-fu-14 font-bold">
          About {symbol}
          {unknown && <Badge kind="unknown" />}
        </span>
        {!unknown && addressActions}
      </div>
      {unknown && <div className="-mt-1 flex flex-none">{addressActions}</div>}
      {unknown ? (
        <p className="m-0 flex-none text-fu-13 leading-[18px] text-fu-text">Unlisted token. Check the contract before you trade.</p>
      ) : (
        <>
          {meta?.description && <p className="m-0 h-[18px] flex-none truncate text-fu-13 leading-[18px] text-fu-text-2">{meta.description}</p>}
          {(meta?.website || meta?.twitter || meta?.telegram || meta?.discord) && (
            <div className="flex flex-none flex-wrap gap-2">
              {meta.website && (
                <ExtLink href={meta.website} icon={<IconGlobe size={14} />}>
                  Website
                </ExtLink>
              )}
              {meta.twitter && (
                <ExtLink href={xUrl(meta.twitter)} icon={<IconX size={14} />} label="X" />
              )}
              {meta.telegram && (
                <ExtLink href={meta.telegram} icon={<IconTelegram size={14} />}>
                  Telegram
                </ExtLink>
              )}
              {meta.discord && (
                <ExtLink href={meta.discord} icon={<IconDiscord size={14} />}>
                  Discord
                </ExtLink>
              )}
            </div>
          )}
        </>
      )}
      {known.length > 0 && (
        <div className="flex flex-none flex-col gap-1">
          <span className="h-4 text-fu-13 font-bold leading-4">Token safety</span>
          <dl className="m-0 flex flex-col">
            {known.map(([label, value]) => (
              <div key={label} className="flex h-[18px] items-center justify-between text-fu-13">
                <dt className="m-0 text-fu-text-2">{label}</dt>
                <dd className="m-0 font-semibold text-fu-text-2">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  )
}
