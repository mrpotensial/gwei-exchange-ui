"use client"

import { useNetWorth } from "../data"
import type { WalletInfo } from "../data/contracts"
import { useHideBalances } from "../data/hooks/settings"
import { MISSING, formatUsd, shortAddress } from "../lib/format"
import { cn } from "../lib/cn"
import { IconLogout, IconPlus, Menu, MenuContent, MenuItem, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger, Skeleton, SkeletonGroup, Spinner } from "../ui"
import { useLogout, useWalletMenu } from "./account"
import { initialsOf, useAccountHeader, useAccountSummary } from "./hooks"

/** Net worth of one wallet, "••••" when balances are hidden. */
export function WalletWorth({ address }: { address: string }) {
  const hide = useHideBalances()
  const worth = useNetWorth(address as WalletInfo["address"])
  if (hide.hidden) return <>••••</>
  if (worth.isPending) return <Skeleton w={48} h={12} />
  return <>{worth.data?.usd != null ? formatUsd(worth.data.usd) : MISSING}</>
}

/** The account pill (avatar, active wallet address, net worth) and the account menu under it. Desktop only. */
export function AccountMenu() {
  const account = useAccountSummary()
  const header = useAccountHeader()
  const menu = useWalletMenu()
  const logout = useLogout()
  const list = menu.wallets.data ?? []

  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          type="button"
          aria-label={`Account ${account.shortAddress}`}
          className="flex h-10 min-w-0 flex-none items-center gap-2 rounded-fu-pill bg-fu-chip pl-1 pr-4 text-fu-14 font-semibold text-fu-text hover:bg-fu-hover data-[state=open]:bg-fu-hover"
        >
          <span aria-hidden="true" className="flex h-8 w-8 flex-none items-center justify-center rounded-fu-round bg-fu-chip-faint text-[13px] font-bold">
            {account.initials}
          </span>
          <span className="whitespace-nowrap">{account.shortAddress}</span>
          {menu.switchingTo || account.netWorthLoading ? (
            <Skeleton w={56} h={12} aria-label="Loading balance" />
          ) : (
            <span className="whitespace-nowrap font-medium text-fu-text-2">{account.netWorthText}</span>
          )}
        </button>
      </MenuTrigger>
      <MenuContent width={320} align="end" aria-label="Account">
        <div className="flex flex-none items-center gap-3 px-3 pb-3 pt-2">
          <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-14 font-bold">
            {account.initials}
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-fu-14 font-semibold leading-5">{header.name}</span>
            {header.email && <span className="truncate text-fu-13 leading-4 text-fu-text-2">{header.email}</span>}
          </div>
        </div>
        <MenuSeparator />
        <MenuLabel>Wallets</MenuLabel>
        {menu.listLoading ? (
          <SkeletonGroup label="Loading wallets" className="flex flex-col">
            {[0, 1].map((i) => (
              <div key={i} className="flex h-12 items-center gap-3 px-3">
                <Skeleton circle w={24} />
                <Skeleton w={112} h={12} />
                <span className="flex-1" />
                <Skeleton w={48} h={12} />
              </div>
            ))}
          </SkeletonGroup>
        ) : (
          <MenuRadioGroup value={menu.active ?? ""} onValueChange={menu.select}>
            {list.map((w) => {
              const switching = menu.switchingTo?.toLowerCase() === w.address.toLowerCase()
              return (
                <MenuRadioItem
                  key={w.address}
                  value={w.address}
                  // Switching greys the rows that are neither the active wallet nor the target. Creating greys no wallet row.
                  disabled={(!!menu.switchingTo || menu.locked) && !switching && w.address.toLowerCase() !== (menu.active ?? "").toLowerCase()}
                  // The highlighted row already shows focus (data-highlighted); no amber ring after a pointer selection.
                  data-no-ring=""
                  leading={
                    <span aria-hidden="true" className="flex h-6 w-6 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-12 font-bold text-fu-text">
                      {initialsOf(w.address)}
                    </span>
                  }
                  description={shortAddress(w.address)}
                  balance={<WalletWorth address={w.address} />}
                  busy={switching ? <Spinner size={16} /> : undefined}
                  // Keep the menu open: the row shows a spinner until the wallet is active.
                  onSelect={(e) => e.preventDefault()}
                >
                  {w.name}
                </MenuRadioItem>
              )
            })}
          </MenuRadioGroup>
        )}
        <MenuItem
          icon={menu.creating ? <Spinner size={16} /> : <IconPlus size={18} />}
          disabled={menu.busy && !menu.creating}
          data-no-ring=""
          className={cn(menu.creating && "opacity-100")}
          onSelect={(e) => {
            e.preventDefault()
            menu.newWallet()
          }}
        >
          {menu.creating ? "Creating wallet" : "New wallet"}
        </MenuItem>
        <MenuSeparator />
        <MenuItem icon={<IconLogout size={18} />} data-no-ring="" disabled={logout.pending} onSelect={() => void logout.run()}>
          Log out
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}
