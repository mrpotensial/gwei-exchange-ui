"use client"

/**
 * Profile card and the Active wallet picker (G-Settings, G-Settings-Mobile).
 *
 * - One wallet: "Wallet address" with Copy.
 * - More than one wallet: "Active wallet" with Copy and one radio row for each wallet. Each row except the Main wallet has
 *   "Rename". Rename lives here only (1 to 24 characters, unique, never the Main wallet) and never changes the active wallet.
 * - The wallet list is the one of the account menu and the account sheet (`useWallets`). The top bar keeps the ADDRESS.
 */
import { useEffect, useState } from "react"

import { useIdentity, useProfile, useRenameWallet, useSetActiveWallet, useWallets } from "@/fusion/data"
import type { WalletInfo } from "@/fusion/data/contracts"
import { validateWalletName } from "@/fusion/data/contracts/wallet"
import type { Address } from "@/fusion/data/types"
import { sameAddress } from "@/fusion/data/types"
import { cn } from "@/fusion/lib/cn"
import { useAnyPlanRunning } from "@/fusion/state/plans"
import { shortAddress } from "@/fusion/lib/format"
import { Skeleton, toast } from "@/fusion/ui"
import { codeOf, messageOf, nameInitials, RENAME_ERROR, type Layout, type RenameError } from "./model"
import { CopyChip, RadioMark } from "./parts"
import { useSettingsUi } from "./state"

/** The wallets of the account and the active one. `active` is null until the list is known. */
export function useWalletState() {
  const wallets = useWallets()
  const { activeAddress } = useIdentity()
  const list: WalletInfo[] = wallets.data ?? []
  const active = list.find((w) => sameAddress(w.address, activeAddress)) ?? list.find((w) => w.kind === "main") ?? list[0] ?? null
  return { wallets, list, active, multi: list.length > 1 }
}

// ---------------------------------------------------------------------------------------------------------------
// Rename row
// ---------------------------------------------------------------------------------------------------------------
function RenameRow({ wallet, list, layout, onDone }: { wallet: WalletInfo; list: WalletInfo[]; layout: Layout; onDone: () => void }) {
  const rename = useRenameWallet()
  const [draft, setDraft] = useState(wallet.name)
  const [error, setError] = useState<RenameError | null>(null)
  const errId = `wn-err-${wallet.address.slice(2, 8)}`

  const save = () => {
    const problem = validateWalletName(draft, list, wallet.address)
    if (problem) {
      setError(problem === "name_invalid" ? "invalid" : "duplicate")
      return
    }
    rename.mutate(
      { address: wallet.address, name: draft.trim() },
      {
        onSuccess: () => {
          toast.success({ title: "Wallet renamed" })
          onDone()
        },
        onError: (e) => {
          const code = codeOf(e)
          if (code === "name_invalid") setError("invalid")
          else if (code === "name_taken") setError("duplicate")
          else toast.error({ title: "Couldn’t rename wallet", line: messageOf(e, "Nothing changed. Try again.") })
        },
      }
    )
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault()
      save()
    } else if (e.key === "Escape") {
      e.preventDefault()
      e.stopPropagation()
      onDone()
    }
  }

  const field = (
    <label
      className={cn(
        "fu-field flex min-w-0 items-center rounded-fu-input bg-fu-chip px-3",
        layout === "desktop" ? "h-11 flex-1" : "h-12 flex-none",
        error && "shadow-[inset_0_0_0_1px_var(--down)]"
      )}
    >
      <input
        type="text"
        autoFocus
        autoComplete="off"
        spellCheck={false}
        data-no-ring=""
        aria-label="Wallet name"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errId : undefined}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value)
          setError(null)
        }}
        onFocus={(e) => e.target.select()}
        onKeyDown={onKeyDown}
        className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-fu-16 font-bold text-fu-text outline-none"
      />
    </label>
  )
  const busy = rename.isPending
  const cancel = (
    <button type="button" onClick={onDone} className={cn("h-11 cursor-pointer rounded-fu-pill border-0 bg-fu-chip text-fu-14 font-semibold text-fu-text hover:bg-fu-hover", layout === "desktop" ? "flex-none px-4" : "flex-1 px-4")}>
      Cancel
    </button>
  )
  const saveBtn = (
    <button
      type="button"
      onClick={save}
      aria-disabled={busy || undefined}
      className={cn("h-11 cursor-pointer rounded-fu-pill border-0 bg-fu-amber text-fu-14 font-extrabold text-fu-ink hover:bg-fu-amber-hover", layout === "desktop" ? "flex-none px-5" : "flex-1 px-5")}
    >
      Save
    </button>
  )
  return (
    <div className="flex flex-col gap-2 rounded-fu-block bg-fu-panel p-2">
      {layout === "desktop" ? (
        <div className="flex items-center gap-2">
          {field}
          {cancel}
          {saveBtn}
        </div>
      ) : (
        <>
          {field}
          {error && (
            <p id={errId} role="alert" className="m-0 px-1 text-fu-13 leading-[18px] text-fu-down">
              {RENAME_ERROR[error]}
            </p>
          )}
          <div className="flex gap-2">
            {cancel}
            {saveBtn}
          </div>
        </>
      )}
      {layout === "desktop" && error && (
        <p id={errId} role="alert" className="m-0 px-1 text-fu-13 leading-[18px] text-fu-down">
          {RENAME_ERROR[error]}
        </p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Active wallet picker
// ---------------------------------------------------------------------------------------------------------------
export function WalletPicker({ layout, list, active, labelledBy }: { layout: Layout; list: WalletInfo[]; active: WalletInfo | null; labelledBy: string }) {
  const setActive = useSetActiveWallet()
  const [renaming, setRenaming] = useState<Address | null>(null)
  const { inlineForm, openInlineForm, closeInlineForm } = useSettingsUi()
  // The Add passkey form took the amber slot: close the rename row.
  useEffect(() => {
    if (renaming !== null && inlineForm === "passkey") setRenaming(null)
  }, [renaming, inlineForm])
  const startRename = (address: Address) => {
    openInlineForm("rename")
    setRenaming(address)
  }
  const stopRename = () => {
    closeInlineForm("rename")
    setRenaming(null)
  }
  const switchingTo = setActive.isPending ? setActive.variables : null
  // No wallet switch while a transaction plan builds or runs: its steps must all sign with one wallet.
  const planRunning = useAnyPlanRunning()

  const pick = (address: Address) => {
    if (setActive.isPending || planRunning || (active && sameAddress(address, active.address))) return
    setActive.mutate(address, {
      onError: (e) => toast.error({ title: "Couldn’t switch wallet", line: messageOf(e, "Nothing changed. Try again.") }),
    })
  }

  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="flex flex-col gap-2">
      {list.map((w) => {
        const selected = !!active && sameAddress(w.address, active.address)
        const canRename = w.kind !== "main"
        const editing = renaming !== null && sameAddress(renaming, w.address)
        if (editing) {
          return <RenameRow key={w.address} wallet={w} list={list} layout={layout} onDone={stopRename} />
        }
        return (
          <div key={w.address} className="relative min-w-0">
            <button
              type="button"
              role="radio"
              aria-checked={selected}
              aria-disabled={planRunning && !selected ? true : undefined}
              onClick={() => pick(w.address)}
              className={cn(
                planRunning && !selected && "opacity-40",
                "box-border flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-fu-block border-0 px-4 text-left text-fu-text",
                layout === "desktop" ? "min-h-14 py-2" : "min-h-16 py-3",
                selected ? "bg-fu-hover" : "bg-fu-panel hover:bg-fu-chip"
              )}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-fu-16 font-bold leading-5">{w.name}</span>
                <span className="text-fu-13">
                  <span className="text-fu-text-2">{shortAddress(w.address)}</span>
                </span>
              </span>
              {canRename && <span aria-hidden="true" className="w-[76px] flex-none" />}
              <RadioMark checked={selected} busy={!!switchingTo && sameAddress(switchingTo, w.address)} />
            </button>
            {canRename && (
              <button
                type="button"
                aria-label={`Rename ${w.name}`}
                onClick={() => startRename(w.address)}
                className="absolute right-[52px] top-1/2 h-8 -translate-y-1/2 cursor-pointer before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-[''] rounded-fu-pill border-0 bg-fu-chip px-3 text-fu-13 font-semibold text-fu-text hover:bg-fu-hover"
              >
                Rename
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Profile card
// ---------------------------------------------------------------------------------------------------------------
/** Shown when the profile has no email to show and the account signed in with an Apple private relay address. */
const RELAY_LINE = "Apple private relay address"

function Identity({ layout }: { layout: Layout }) {
  const profile = useProfile()
  const data = profile.data
  const avatar = layout === "desktop" ? "h-16 w-16 text-fu-24" : "h-14 w-14 text-fu-20"
  return (
    <div className="flex items-center gap-4">
      <span aria-hidden="true" className={cn("flex flex-none items-center justify-center rounded-fu-round bg-fu-hover font-bold", avatar)}>
        {data ? nameInitials(data.displayName) : ""}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-fu-13 font-semibold leading-4 text-fu-text-2">Display name</span>
        {data ? (
          <>
            <span className={cn("truncate font-bold tracking-[-0.01em]", layout === "desktop" ? "text-fu-24" : "text-fu-22 leading-7")}>{data.displayName}</span>
            <span className="min-h-5 truncate text-fu-14 text-fu-text-2">{data.email ?? (data.emailIsPrivateRelay ? RELAY_LINE : "")}</span>
          </>
        ) : (
          <div role="status" aria-label="Loading profile" className="flex flex-col gap-2 py-1">
            <Skeleton w={96} h={14} />
            <Skeleton w={160} h={12} faint />
          </div>
        )}
      </div>
    </div>
  )
}

/** A card with the label, active address and Copy: "Wallet address" on one wallet, the wallet name on mobile with several. */
function AddressBox({ label, address }: { label: string; address: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-fu-block bg-fu-panel py-3 pl-4 pr-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-fu-13 font-semibold leading-4 text-fu-text-2">{label}</span>
        <span className="text-fu-16 font-semibold">{shortAddress(address)}</span>
      </div>
      <CopyChip value={address} label="Copy wallet address" size="md" />
    </div>
  )
}

/** Desktop profile card: the profile, the wallet block and the two wallet buttons. */
export function ProfileCard({ layout }: { layout: Layout }) {
  const { openImport, openExport, exporting } = useSettingsUi()
  const { wallets, list, active, multi } = useWalletState()

  const walletBlock = (() => {
    if (wallets.isPending && !wallets.data) return <Skeleton h={56} w="100%" className="rounded-fu-block" />
    if (!active) return null
    if (layout === "mobile") {
      return <AddressBox label={multi ? active.name : "Wallet address"} address={active.address} />
    }
    if (!multi) return <AddressBox label="Wallet address" address={active.address} />
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <span id="aw-l" className="text-fu-13 font-semibold leading-4 text-fu-text-2">
            Active wallet
          </span>
          <CopyChip value={active.address} label="Copy active wallet address" size="sm" />
        </div>
        <WalletPicker layout={layout} list={list} active={active} labelledBy="aw-l" />
      </div>
    )
  })()

  return (
    <section aria-label="Profile" className={cn("box-border flex flex-none flex-col gap-4 rounded-fu-panel", layout === "desktop" ? "p-6" : "p-4")}>
      <Identity layout={layout} />
      {walletBlock}
      {layout === "desktop" && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={openImport} className="flex h-11 cursor-pointer items-center justify-center rounded-fu-pill border-0 bg-fu-chip text-fu-14 font-semibold text-fu-text hover:bg-fu-hover">
            Import wallet
          </button>
          <button
            type="button"
            onClick={openExport}
            aria-expanded={exporting ? true : undefined}
            className="flex h-11 cursor-pointer items-center justify-center rounded-fu-pill border-0 bg-fu-chip text-fu-14 font-semibold text-fu-text hover:bg-fu-hover"
          >
            Export wallet
          </button>
        </div>
      )}
    </section>
  )
}

/** The mobile Wallet screen body: Active wallet (several wallets), then Import and Export (G-Settings-Mobile, `screen: wallet`). */
export function MobileWalletBody({ exportChoice }: { exportChoice: React.ReactNode }) {
  const { openImport, openExport, exporting } = useSettingsUi()
  const { list, active, multi } = useWalletState()
  const labelId = "aw-l-m"
  return (
    <>
      {multi && active && (
        <div className="flex flex-col gap-2">
          <span id={labelId} className="text-fu-15 font-semibold leading-5">
            Active wallet
          </span>
          <WalletPicker layout="mobile" list={list} active={active} labelledBy={labelId} />
        </div>
      )}
      <button type="button" onClick={openImport} className="flex h-14 flex-none cursor-pointer items-center justify-center rounded-fu-pill border-0 bg-fu-chip text-fu-16 font-semibold text-fu-text hover:bg-fu-hover">
        Import wallet
      </button>
      {exporting?.step === "choose" ? (
        exportChoice
      ) : (
        <button type="button" onClick={openExport} className="flex h-14 flex-none cursor-pointer items-center justify-center rounded-fu-pill border-0 bg-fu-chip text-fu-16 font-semibold text-fu-text hover:bg-fu-hover">
          Export wallet
        </button>
      )}
    </>
  )
}
