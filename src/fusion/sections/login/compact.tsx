"use client"

import type { LoginMethod } from "../../data"
import { IconApple, IconGoogle, IconMail } from "../../ui"
import { IconKey } from "./parts"

const LABEL: Record<LoginMethod, string> = {
  passkey: "Logs in with a passkey",
  google: "Logs in with Google",
  apple: "Logs in with Apple",
  email: "Logs in with email",
}

/** The 32px round mark at the end of the session-ended account card: a key for a passkey, the brand mark for Google or Apple. */
export function MethodIconPill({ method }: { method: LoginMethod }) {
  return (
    <span role="img" aria-label={LABEL[method]} className="flex h-8 w-8 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-text-2">
      {method === "passkey" ? <IconKey size={18} /> : method === "google" ? <IconGoogle size={18} /> : method === "apple" ? <IconApple size={18} className="text-fu-text" /> : <IconMail size={18} />}
    </span>
  )
}
