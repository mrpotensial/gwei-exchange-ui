"use client"

import * as React from "react"
import QRCodeSvg from "react-qr-code"
import { cn } from "../lib/cn"
import { Skeleton } from "./skeleton"

export interface QRCodeProps extends React.HTMLAttributes<HTMLDivElement> {
  /** The text to encode: the wallet address. Empty shows a loading tile. */
  value?: string | null
  /** Tile size in px. Boards use 200. */
  size?: number
  /** Accessible name. Default "QR code for the wallet address". */
  label?: string
}

/**
 * QR code on a light tile (a scanner needs dark on light). Without a value it shows a skeleton.
 */
export function QRCode({ value, size = 200, label = "QR code for the wallet address", className, ...props }: QRCodeProps) {
  if (!value) {
    return (
      <div
        role="img"
        aria-label="Loading QR code"
        className={cn("flex flex-none", className)}
        style={{ width: size, height: size }}
        {...props}
      >
        <Skeleton w="100%" h="100%" className="rounded-fu-panel" />
      </div>
    )
  }
  const pad = Math.round(size * 0.06)
  return (
    <div
      role="img"
      aria-label={label}
      className={cn("box-border flex items-center justify-center rounded-fu-panel bg-white", className)}
      style={{ width: size, height: size, padding: pad }}
      {...props}
    >
      <QRCodeSvg value={value} size={size - pad * 2} bgColor="#FFFFFF" fgColor="#08080E" level="M" />
    </div>
  )
}
