/**
 * Icons that only Settings draws, with the exact paths of the boards (G-Settings, G-Settings-Mobile).
 * The kit icons are used for everything it already has (check, close, chevron, plus, passkey, trash, shield).
 */
import type { SVGProps } from "react"

interface GlyphProps extends Omit<SVGProps<SVGSVGElement>, "ref"> {
  size?: number
}

function Stroke({ size = 20, children, ...rest }: GlyphProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  )
}

/** Google, drawn as a single stroke "G" (the Linked accounts rows). */
export function GlyphGoogle(props: GlyphProps) {
  return (
    <Stroke {...props}>
      <path d="M19.2 8.5A8 8 0 1 0 20 12h-7.5" />
    </Stroke>
  )
}

/** Apple, a filled mark. */
export function GlyphApple({ size = 24, ...rest }: GlyphProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true" focusable="false" {...rest}>
      <path d="M12 8.4c.9-.7 2.1-1.1 3.2-.8 1 .3 1.7.9 2.2 1.6-1.9 1.2-2 3.8.2 5-.3.9-.9 1.9-1.5 2.7-.7 1-1.4 1.6-2.2 1.6-.7 0-1.1-.4-1.9-.4s-1.2.4-1.9.4c-.8 0-1.5-.7-2.2-1.7C6.5 15.5 5.5 12.2 6.9 10c.8-1.2 2-1.7 3.2-1.6.7 0 1.3.3 1.9.5zM12.6 6.2c-.1-1.5.8-2.8 2.3-3.2.1 1.5-.7 3-2.3 3.2z" />
    </svg>
  )
}

export function GlyphEmail(props: GlyphProps) {
  return (
    <Stroke {...props}>
      <path d="M4.5 5.5h15a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17V7a1.5 1.5 0 0 1 1.5-1.5zM3.5 7l8.5 6 8.5-6" />
    </Stroke>
  )
}

/** The copy icon of the boards (rounded square behind a corner). */
export function GlyphCopy(props: GlyphProps) {
  return (
    <Stroke {...props}>
      <rect x="9" y="9" width="11" height="11" rx="3" />
      <path d="M5 15V7a3 3 0 0 1 3-3h8" />
    </Stroke>
  )
}

/** Circle with an exclamation mark: the inline error and notice lines. */
export function GlyphAlertCircle(props: GlyphProps) {
  return (
    <Stroke {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5M12 16.5h.01" />
    </Stroke>
  )
}

/** Triangle warning of the export dialog. */
export function GlyphWarning(props: GlyphProps) {
  return (
    <Stroke {...props}>
      <path d="M10.3 4.3L2.6 18a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0z" />
      <path d="M12 9.5v4M12 17h.01" />
    </Stroke>
  )
}

export function GlyphLock(props: GlyphProps) {
  return (
    <Stroke {...props}>
      <rect x="5" y="11" width="14" height="9" rx="2.5" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </Stroke>
  )
}
