"use client"

import Link from "next/link"

import { shortAddress } from "../lib/format"
import { cn } from "../lib/cn"
import { overlays, useOverlayOpen } from "../state/overlays"
import { IconButton, IconChevronRight, IconClose, IconGear, IconGlobe, IconLogout, IconPlus, Sheet, SheetClose, Skeleton, SkeletonGroup, Spinner } from "../ui"
import { useIdentity } from "../data"
import { NETWORKS } from "./network"
import { WalletWorth } from "./AccountMenu"
import { useLogout, useWalletMenu } from "./account"
import { initialsOf, useAccountHeader, useDisplayNetwork } from "./hooks"

const ROW = "flex h-14 w-full items-center gap-3 border-0 bg-transparent pl-3 pr-4 text-left text-fu-16 font-semibold text-fu-text hover:bg-fu-chip"

function Separator() {
  return <div aria-hidden="true" className="ml-[60px] h-px bg-fu-line" />
}

/**
 * Mobile account sheet: the account, the Wallets list, "New wallet", Network, Settings and "Log out".
 * It opens from the avatar in the mobile header (`overlays.open("account")`). Always mounted by the shell.
 */
export function AccountSheet() {
  const open = useOverlayOpen("account")
  const { status, activeAddress } = useIdentity()
  const network = useDisplayNetwork()
  const header = useAccountHeader()
  const menu = useWalletMenu()
  const logout = useLogout()
  const list = menu.wallets.data ?? []
  const netName = NETWORKS.find((n) => n.id === network)?.name ?? ""

  if (status !== "loggedIn") return null

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && overlays.close("account")}
      title="Account"
      gap={16}
      header={
        <div className="flex flex-none items-center gap-3">
          <span aria-hidden="true" className="flex h-12 w-12 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-16 font-bold">
            {initialsOf(activeAddress).toUpperCase()}
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <h2 className="m-0 truncate text-fu-17 font-semibold leading-[22px]">{header.name}</h2>
            {header.email && <span className="truncate text-fu-15 leading-5 text-fu-text-2">{header.email}</span>}
          </div>
          <SheetClose asChild>
            <IconButton aria-label="Close" size={44} tone="chip">
              <IconClose size={20} />
            </IconButton>
          </SheetClose>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span id="acct-wallets" className="text-fu-13 font-semibold leading-4 text-fu-text-2">
            Wallets
          </span>
          <div role="radiogroup" aria-labelledby="acct-wallets" className="flex flex-col overflow-hidden rounded-fu-panel">
            {menu.listLoading ? (
              <SkeletonGroup label="Loading wallets">
                {[0, 1].map((i) => (
                  <div key={i} className="flex h-14 items-center gap-3 pl-3 pr-4">
                    <Skeleton circle w={36} />
                    <Skeleton w={112} h={12} />
                    <span className="flex-1" />
                    <Skeleton w={56} h={12} />
                  </div>
                ))}
              </SkeletonGroup>
            ) : (
              list.map((w) => {
                const checked = w.address.toLowerCase() === (menu.active ?? "").toLowerCase()
                const switching = menu.switchingTo?.toLowerCase() === w.address.toLowerCase()
                // Switching greys the rows that are neither the active wallet nor the target; the active row keeps full colour.
                // Creating greys no wallet row. Logging out greys every row but the active wallet (board `sheet: loggingout`).
                const dimmed = ((!!menu.switchingTo || menu.locked) && !switching && !checked) || (logout.pending && !checked)
                return (
                  <div key={w.address}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      aria-disabled={dimmed ? true : undefined}
                      onClick={() => !logout.pending && menu.select(w.address)}
                      className={cn(ROW, dimmed && "opacity-40")}
                    >
                      <span aria-hidden="true" className="flex h-9 w-9 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-[13px] font-bold">
                        {initialsOf(w.address).toUpperCase()}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate leading-5">{w.name}</span>
                        <span className="text-fu-13 font-medium leading-4 text-fu-text-2">{shortAddress(w.address)}</span>
                      </span>
                      <span className="flex-none text-fu-15 font-medium text-fu-text-2">
                        <WalletWorth address={w.address} />
                      </span>
                      <span className="flex h-5 w-5 flex-none items-center justify-center">
                        {switching ? (
                          <Spinner size={18} />
                        ) : checked ? (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M5 12.5l4.5 4.5L19 7.5" />
                          </svg>
                        ) : null}
                      </span>
                    </button>
                    <Separator />
                  </div>
                )
              })
            )}
            <button
              type="button"
              aria-disabled={(menu.busy && !menu.creating) || logout.pending ? true : undefined}
              onClick={() => !logout.pending && menu.newWallet()}
              className={cn(ROW, ((menu.busy && !menu.creating) || logout.pending) && "opacity-40")}
            >
              <span aria-hidden="true" className="flex h-9 w-9 flex-none items-center justify-center rounded-fu-round bg-fu-chip">
                {menu.creating ? <Spinner size={18} /> : <IconPlus size={18} />}
              </span>
              <span>{menu.creating ? "Creating wallet" : "New wallet"}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col overflow-hidden rounded-fu-panel">
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              overlays.close("account")
              overlays.open("network")
            }}
            className={ROW}
          >
            <span aria-hidden="true" className="flex w-9 flex-none justify-center text-fu-text-2">
              <IconGlobe size={22} />
            </span>
            <span className="flex-1">Network</span>
            <span className="flex-none text-fu-15 font-medium text-fu-text-2">{netName}</span>
            <span className="flex text-fu-text-2">
              <IconChevronRight size={18} />
            </span>
          </button>
          <Separator />
          <Link href="/settings" onClick={() => overlays.close("account")} className={ROW}>
            <span aria-hidden="true" className="flex w-9 flex-none justify-center text-fu-text-2">
              <IconGear size={22} />
            </span>
            <span className="flex-1">Settings</span>
            <span className="flex text-fu-text-2">
              <IconChevronRight size={18} />
            </span>
          </Link>
          <Separator />
          <button
            type="button"
            aria-disabled={logout.pending || undefined}
            onClick={async () => {
              if (await logout.run()) overlays.close("account")
            }}
            className={ROW}
          >
            <span aria-hidden="true" className="flex w-9 flex-none justify-center text-fu-text-2">
              {logout.pending ? <Spinner size={18} /> : <IconLogout size={22} />}
            </span>
            <span>{logout.pending ? "Logging out" : "Log out"}</span>
          </button>
        </div>
      </div>
    </Sheet>
  )
}
