"use client"

import * as React from "react"
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu"
import { cn } from "../lib/cn"
import { layerClass } from "./layer"
import { IconCheck } from "./icons"

export const Menu = DropdownMenuPrimitive.Root
export const MenuTrigger = DropdownMenuPrimitive.Trigger
export const MenuRadioGroup = DropdownMenuPrimitive.RadioGroup
export const MenuGroup = DropdownMenuPrimitive.Group

export interface MenuContentProps extends React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content> {
  /** Width in px. Account menu 320, market picker 380. Default 320. */
  width?: number | string
}

/** Menu surface (account menu): r20, `--panel`, padding 8, `--shadow-menu`. */
export const MenuContent = React.forwardRef<React.ElementRef<typeof DropdownMenuPrimitive.Content>, MenuContentProps>(
  function MenuContent({ className, width = 320, sideOffset = 8, align = "end", style, ...props }, ref) {
    return (
      <DropdownMenuPrimitive.Portal>
        <DropdownMenuPrimitive.Content
          ref={ref}
          sideOffset={sideOffset}
          align={align}
          collisionPadding={8}
          className={cn(
            layerClass,
            "fu-float z-fu-float max-w-[calc(100vw-16px)] rounded-fu-panel bg-fu-panel p-2 text-fu-text shadow-fu-menu outline-none",
            className
          )}
          style={{ width, ...style }}
          {...props}
        />
      </DropdownMenuPrimitive.Portal>
    )
  }
)

const ROW = "flex w-full cursor-pointer select-none items-center gap-3 rounded-fu-block px-3 text-left text-fu-14 outline-none data-[highlighted]:bg-fu-chip data-[disabled]:pointer-events-none data-[disabled]:opacity-40"

export interface MenuItemProps extends React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item> {
  /** Icon at the left (18px grey). */
  icon?: React.ReactNode
  /** Content at the right (a chevron, a value). */
  trailing?: React.ReactNode
}

/** Action row: h44, r14, chip fill on highlight. "New wallet", "Log out". */
export const MenuItem = React.forwardRef<React.ElementRef<typeof DropdownMenuPrimitive.Item>, MenuItemProps>(
  function MenuItem({ className, icon, trailing, children, ...props }, ref) {
    return (
      <DropdownMenuPrimitive.Item ref={ref} className={cn(ROW, "h-11 font-semibold", className)} {...props}>
        {icon && <span className="flex w-6 flex-none justify-center text-fu-text-2">{icon}</span>}
        <span className="min-w-0 flex-1 truncate">{children}</span>
        {trailing}
      </DropdownMenuPrimitive.Item>
    )
  }
)

export interface MenuRadioItemProps extends React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.RadioItem> {
  /** Avatar or icon at the left. */
  leading?: React.ReactNode
  /** Second line: the address (13px grey). */
  description?: React.ReactNode
  /** Value at the right: the balance (13/500 grey). */
  balance?: React.ReactNode
  /** Replace the check with a spinner (switching). */
  busy?: React.ReactNode
}

/** Wallet row: `role="menuitemradio"`, h48, avatar, name over address, balance, 18px check when selected. */
export const MenuRadioItem = React.forwardRef<React.ElementRef<typeof DropdownMenuPrimitive.RadioItem>, MenuRadioItemProps>(
  function MenuRadioItem({ className, leading, description, balance, busy, children, ...props }, ref) {
    return (
      <DropdownMenuPrimitive.RadioItem ref={ref} className={cn(ROW, "h-12 data-[state=checked]:bg-fu-hover", className)} {...props}>
        {leading}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-fu-14 font-semibold leading-5">{children}</span>
          {description && <span className="truncate text-fu-13 leading-4 text-fu-text-2">{description}</span>}
        </span>
        {balance && <span className="flex-none text-fu-13 font-medium text-fu-text-2">{balance}</span>}
        <span className="flex h-[18px] w-[18px] flex-none items-center justify-center">
          {busy ?? (
            <DropdownMenuPrimitive.ItemIndicator>
              <IconCheck size={18} />
            </DropdownMenuPrimitive.ItemIndicator>
          )}
        </span>
      </DropdownMenuPrimitive.RadioItem>
    )
  }
)

/** Section label: 13/16/600 grey. "Wallets". */
export const MenuLabel = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Label>
>(function MenuLabel({ className, ...props }, ref) {
  return <DropdownMenuPrimitive.Label ref={ref} className={cn("px-3 pb-1 pt-2 text-fu-13 font-semibold text-fu-text-2", className)} {...props} />
})

/** 1px hairline with a 4px 12px margin. */
export const MenuSeparator = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Separator>
>(function MenuSeparator({ className, ...props }, ref) {
  return <DropdownMenuPrimitive.Separator ref={ref} className={cn("mx-3 my-1 h-px bg-fu-line", className)} {...props} />
})
