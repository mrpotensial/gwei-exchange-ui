"use client"

import * as React from "react"
import { useIsDesktop } from "../lib/useIsDesktop"
import { Dialog, type DialogProps } from "./dialog"
import { Sheet } from "./sheet"

export interface ResponsiveModalProps
  extends Pick<DialogProps, "open" | "onOpenChange" | "title" | "hideTitle" | "description" | "showClose" | "dismissible" | "className" | "children" | "trigger"> {
  /** Dialog width on desktop. */
  width?: number
  placement?: DialogProps["placement"]
  /** Sheet height on mobile. */
  tall?: boolean
}

/** A dialog from 1024px and a bottom sheet below it. One overlay, two layouts. */
export function ResponsiveModal({ width, placement, tall, ...rest }: ResponsiveModalProps) {
  const desktop = useIsDesktop()
  return desktop ? <Dialog width={width} placement={placement} {...rest} /> : <Sheet tall={tall} {...rest} />
}
