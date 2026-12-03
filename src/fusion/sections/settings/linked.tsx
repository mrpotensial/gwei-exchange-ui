"use client"

/**
 * Linked accounts: Google, Apple and Email, each with "Connect" or "Disconnect", and the "Disconnect Google?" dialog
 * (G-Settings, G-Settings-Mobile). At least one sign-in method must stay linked: counted over the three accounts and the passkeys.
 *
 * States: loading (skeleton rows), the list, `linking` ("Linking" on the row, every other button off), `onlyMethod` ("Only sign-in
 * method", button off), `linkError` (red line). A closed or blocked sign-in window is not an error: the row goes back to idle.
 */
import { useRef, useState } from "react"

import { useLinkedMethodActions, useLinkedMethods } from "@/fusion/data"
import type { LinkedMethods } from "@/fusion/data/contracts"
import { cn } from "@/fusion/lib/cn"
import { IconCheck, Skeleton, SkeletonGroup, Spinner, toast } from "@/fusion/ui"
import { GlyphApple, GlyphEmail, GlyphGoogle } from "./glyphs"
import { ModalBody, ModalFrame, ModalTitle } from "./frame"
import { codeOf, isLinked, messageOf, methodCount, PROVIDER_NAME, PROVIDER_ORDER, type Layout, type ProviderKey } from "./model"
import { BusyPill, ErrorLine, RING, SectionPanel } from "./parts"
import { useSettingsUi } from "./state"

const GLYPH: Record<ProviderKey, (p: { size?: number }) => React.ReactElement> = {
  google: (p) => <GlyphGoogle {...p} />,
  apple: (p) => <GlyphApple {...p} />,
  email: (p) => <GlyphEmail {...p} />,
}

/** Codes of a sign-in window that the user closed or the browser blocked. Neutral, not an error line. */
const QUIET_CODES = new Set(["popup_closed", "popup_blocked", "passkey_cancelled"])

const ROW = "box-border flex flex-none items-center gap-3 rounded-fu-block bg-fu-panel py-2 pl-4 pr-2"

function LinkedRow({
  layout,
  keyName,
  linked,
  busy,
  anyBusy,
  onConnect,
  onDisconnect,
}: {
  layout: Layout
  keyName: ProviderKey
  linked: LinkedMethods
  busy: boolean
  anyBusy: boolean
  onConnect: () => void
  onDisconnect: () => void
}) {
  const on = isLinked(linked, keyName)
  const only = on && methodCount(linked) <= 1
  const name = PROVIDER_NAME[keyName]
  const off = !busy && (anyBusy || only)
  const status = only ? "Only sign-in method" : on ? "Connected" : "Not connected"
  const label = `${on ? "Disconnect" : "Connect"} ${name}`
  return (
    <div className={cn(ROW, layout === "desktop" ? "min-h-[72px]" : "min-h-16")}>
      <span className={cn("flex flex-none", on ? "text-fu-text" : "text-fu-text-2")}>{GLYPH[keyName]({ size: 24 })}</span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-fu-16 font-semibold leading-5">{name}</span>
        <span className={cn("flex items-center gap-1 text-fu-13", on ? "text-fu-text" : "text-fu-text-2")}>
          {on && <IconCheck size={14} strokeWidth={1.75} />}
          {status}
        </span>
      </div>
      {busy ? (
        <button type="button" disabled aria-busy="true" className="flex h-11 flex-none cursor-default items-center gap-2 rounded-fu-pill border-0 bg-fu-chip px-4 text-fu-14 font-semibold text-fu-text">
          <Spinner size={16} ring={RING} />
          Linking
        </button>
      ) : off ? (
        <button type="button" disabled aria-label={label} className="h-11 flex-none cursor-default rounded-fu-pill border-0 bg-fu-chip px-4 text-fu-14 font-semibold text-fu-text opacity-40">
          {on ? "Disconnect" : "Connect"}
        </button>
      ) : (
        <button type="button" aria-label={label} onClick={on ? onDisconnect : onConnect} className="h-11 flex-none cursor-pointer rounded-fu-pill border-0 bg-fu-chip px-4 text-fu-14 font-semibold text-fu-text hover:bg-fu-hover">
          {on ? "Disconnect" : "Connect"}
        </button>
      )}
    </div>
  )
}

export function LinkedPanel({ layout }: { layout: Layout }) {
  const query = useLinkedMethods()
  const actions = useLinkedMethodActions()
  const { openUnlink } = useSettingsUi()
  const [linking, setLinking] = useState<ProviderKey | null>(null)
  const [error, setError] = useState<string | null>(null)
  const linked = query.data

  const connect = async (key: ProviderKey) => {
    if (linking) return
    setError(null)
    if (key === "email") {
      // Linking an email needs a code step that no board draws yet (open item in docs/frontend/20-settings.md).
      toast.error({ title: "Email linking isn’t available yet", line: "Connect Google or Apple instead." })
      return
    }
    setLinking(key)
    try {
      await actions.linkProvider(key)
    } catch (e) {
      const code = codeOf(e)
      if (code === "already_linked") setError(`This ${PROVIDER_NAME[key]} account is already linked to another Gwei account.`)
      else if (!QUIET_CODES.has(code)) toast.error({ title: `Couldn’t connect ${PROVIDER_NAME[key]}`, line: messageOf(e, "Nothing changed. Try again.") })
    } finally {
      setLinking(null)
    }
  }

  const rowMin = layout === "desktop" ? "min-h-[72px]" : "min-h-16"
  return (
    <SectionPanel id="linked" title="Linked accounts" subtitle="At least one sign-in method must stay linked." layout={layout}>
      <div className="grid grid-cols-1 gap-2">
        {query.isPending ? (
          <SkeletonGroup label="Loading linked accounts" className="contents">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} aria-hidden="true" className={cn(ROW, rowMin)}>
                <Skeleton circle w={24} />
                <span className="flex flex-1 flex-col gap-1.5">
                  <Skeleton w={72} h={12} />
                  <Skeleton w={96} h={10} />
                </span>
                <Skeleton w={104} h={44} />
              </div>
            ))}
          </SkeletonGroup>
        ) : query.isError || !linked ? (
          <div className="flex flex-col items-center gap-3 rounded-fu-block bg-fu-panel px-4 py-6 text-center">
            <span className="text-fu-16 font-semibold leading-5">Couldn’t load your linked accounts.</span>
            <button type="button" onClick={() => void query.refetch()} className="h-10 cursor-pointer rounded-fu-pill border-0 bg-fu-chip px-5 text-fu-14 font-semibold text-fu-text hover:bg-fu-hover">
              Try again
            </button>
          </div>
        ) : (
          PROVIDER_ORDER.map((key) => (
            <LinkedRow
              key={key}
              layout={layout}
              keyName={key}
              linked={linked}
              busy={linking === key}
              anyBusy={linking !== null}
              onConnect={() => void connect(key)}
              onDisconnect={() => openUnlink(key)}
            />
          ))
        )}
      </div>
      {error && <ErrorLine>{error}</ErrorLine>}
    </SectionPanel>
  )
}

/** "Disconnect Google?" with "Disconnect" (white) and "Cancel". */
export function DisconnectDialog({ layout }: { layout: Layout }) {
  const { unlink, closeUnlink } = useSettingsUi()
  const actions = useLinkedMethodActions()
  const [busy, setBusy] = useState(false)
  const lastKey = useRef<ProviderKey>("google")
  if (unlink) lastKey.current = unlink
  const name = PROVIDER_NAME[unlink ?? lastKey.current]
  const desktop = layout === "desktop"

  const close = () => {
    if (!busy) closeUnlink()
  }
  const go = async () => {
    if (!unlink || busy) return
    setBusy(true)
    try {
      await actions.unlinkMethod(unlink)
      closeUnlink()
    } catch (e) {
      toast.error({ title: `Couldn’t disconnect ${PROVIDER_NAME[unlink]}`, line: messageOf(e, "Nothing changed. Try again.") })
      closeUnlink()
    } finally {
      setBusy(false)
    }
  }

  const cancelBtn = (
    <button
      type="button"
      onClick={close}
      aria-disabled={busy || undefined}
      className={cn(
        "flex flex-1 items-center justify-center rounded-fu-pill border-0 bg-fu-chip text-fu-16 font-bold text-fu-text",
        desktop ? "h-12" : "h-[52px]",
        busy ? "cursor-default opacity-40" : "cursor-pointer hover:bg-fu-hover"
      )}
    >
      Cancel
    </button>
  )
  const goBtn = busy ? (
    <BusyPill size={desktop ? 48 : 52}>Disconnecting</BusyPill>
  ) : (
    <button
      type="button"
      onClick={() => void go()}
      className={cn("flex flex-1 cursor-pointer items-center justify-center rounded-fu-pill border-0 bg-fu-text text-fu-16 font-bold text-fu-ink hover:bg-fu-brand-white-hover", desktop ? "h-12" : "h-[52px]")}
    >
      Disconnect
    </button>
  )
  return (
    <ModalFrame open={unlink !== null} onOpenChange={(o) => !o && close()} layout={layout} width={400} role="alertdialog" dismissible={!busy}>
      <div className={cn("flex flex-col gap-2", !desktop && "pt-2")}>
        <ModalTitle layout={layout} size="confirm">
          Disconnect {name}?
        </ModalTitle>
        <ModalBody layout={layout}>You will no longer sign in with this {name} account.</ModalBody>
      </div>
      {desktop ? (
        <div className="flex gap-2 pt-2">
          {cancelBtn}
          {goBtn}
        </div>
      ) : (
        <div className="flex flex-col gap-2 [&>*]:!flex-none">
          {goBtn}
          {cancelBtn}
        </div>
      )}
    </ModalFrame>
  )
}
