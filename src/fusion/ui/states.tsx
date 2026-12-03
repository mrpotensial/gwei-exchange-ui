import * as React from "react"
import { cn } from "../lib/cn"
import { Spinner } from "./spinner"
import { IconCheck, IconInfo, IconWarning } from "./icons"

// EmptyState -------------------------------------------------------------------------------------

export interface EmptyStateProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  /**
   * `inline`: one grey row, h44 ("Nothing supplied yet").
   * `card`: panel fill, centred, 44px icon circle ("No passkeys yet").
   * `panel`: a panel row with a sentence in `--text` ("Supply an asset to start earning.").
   */
  variant?: "inline" | "card" | "panel"
  /** The message. */
  title: React.ReactNode
  /** Second line under the title (card). */
  description?: React.ReactNode
  /** Icon inside the 44px circle (card). */
  icon?: React.ReactNode
  /** Button or link under the text (card). */
  action?: React.ReactNode
}

export function EmptyState({ variant = "inline", title, description, icon, action, className, ...props }: EmptyStateProps) {
  if (variant === "card") {
    return (
      <div
        className={cn("flex flex-col items-center gap-3 rounded-fu-block bg-fu-panel px-4 py-6 text-center", className)}
        {...props}
      >
        {icon && (
          <span className="flex h-11 w-11 items-center justify-center rounded-fu-round bg-fu-hover text-fu-text-2">{icon}</span>
        )}
        <div className="flex flex-col gap-1">
          <p className="m-0 text-fu-16 font-semibold leading-5 text-fu-text">{title}</p>
          {description && <p className="m-0 text-fu-14 text-fu-text-2">{description}</p>}
        </div>
        {action}
      </div>
    )
  }
  if (variant === "panel") {
    return (
      <div className={cn("flex min-h-16 items-center rounded-fu-panel bg-fu-panel px-6 py-4 text-fu-15 text-fu-text", className)} {...props}>
        <div className="flex flex-1 flex-col gap-1">
          <span>{title}</span>
          {description && <span className="text-fu-text-2">{description}</span>}
        </div>
        {action}
      </div>
    )
  }
  return (
    <div className={cn("flex h-11 items-center gap-3 text-fu-14 text-fu-text-2", className)} {...props}>
      <span>{title}</span>
      {action}
    </div>
  )
}

// ErrorState -------------------------------------------------------------------------------------

export interface ErrorStateProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  /**
   * `list`: centred column in a panel: 16/24/600 title and a "Try again" button.
   * `page`: 56px icon circle, h1 20/28/700, a line and a button.
   */
  variant?: "list" | "page"
  titleAs?: "h1" | "h2"
  /** "Couldn’t load lending markets." */
  title: React.ReactNode
  description?: React.ReactNode
  /** The button: "Try again" (failed load), "Reconnect" (connection), "Back to Lend" (not found). */
  action?: React.ReactNode
  icon?: React.ReactNode
}

export function ErrorState({ variant = "list", titleAs: Title = "h1", title, description, action, icon, className, ...props }: ErrorStateProps) {
  if (variant === "page") {
    return (
      <div role="alert" className={cn("flex flex-col items-center justify-center gap-4 px-6 py-10 text-center", className)} {...props}>
        <span className="flex h-14 w-14 items-center justify-center rounded-fu-round bg-fu-chip text-fu-text-2">
          {icon ?? <IconWarning size={24} />}
        </span>
        <div className="flex flex-col gap-1">
          <Title className="m-0 text-fu-20 font-bold text-fu-text">{title}</Title>
          {description && <p className="m-0 text-fu-14 text-fu-text-2">{description}</p>}
        </div>
        {action}
      </div>
    )
  }
  return (
    <div role="alert" className={cn("flex flex-col items-center justify-center gap-4 px-6 py-8 text-center", className)} {...props}>
      <p className="m-0 text-fu-16 font-semibold text-fu-text">{title}</p>
      {description && <p className="m-0 -mt-2 text-fu-14 text-fu-text-2">{description}</p>}
      {action}
    </div>
  )
}

// StatusLine -------------------------------------------------------------------------------------

export interface StatusLineProps extends React.HTMLAttributes<HTMLDivElement> {
  /**
   * `progress`: spinner ("Approving token…", "Transaction pending…").
   * `success`: check ("Supplied 100.00 tWMON2").
   * `warning`: triangle (failures and blocks).
   * `info`: circle with i (hints). The icon is never green or red.
   */
  kind: "progress" | "success" | "warning" | "info"
  /** The link at the end: "View on Monadscan", "Get test tokens". */
  link?: { label: string; href?: string; onClick?: () => void; external?: boolean }
}

/** One status line (DESIGN-SYSTEM 3.11): r14, min height 44, 13/18/600, 16px icon, optional link. */
export function StatusLine({ kind, link, className, children, ...props }: StatusLineProps) {
  return (
    <div
      role="status"
      className={cn("flex min-h-11 items-center gap-3 rounded-fu-block px-4 py-2.5 text-fu-13 font-semibold leading-[18px] text-fu-text", className)}
      {...props}
    >
      <span className="flex flex-none text-fu-text">
        {kind === "progress" ? (
          <Spinner size={16} />
        ) : kind === "success" ? (
          <IconCheck size={18} />
        ) : kind === "warning" ? (
          <IconWarning size={18} />
        ) : (
          <IconInfo size={18} />
        )}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
      {link &&
        (link.href ? (
          <a
            href={link.href}
            onClick={link.onClick}
            {...(link.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className="flex-none whitespace-nowrap font-semibold text-fu-text underline decoration-[rgba(245,245,247,0.4)] underline-offset-[3px] hover:decoration-fu-text"
          >
            {link.label}
          </a>
        ) : (
          <button
            type="button"
            onClick={link.onClick}
            className="flex-none whitespace-nowrap border-0 bg-transparent p-0 font-semibold text-fu-text underline decoration-[rgba(245,245,247,0.4)] underline-offset-[3px] hover:decoration-fu-text"
          >
            {link.label}
          </button>
        ))}
    </div>
  )
}
