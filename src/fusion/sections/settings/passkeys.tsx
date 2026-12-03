"use client"

/**
 * Passkeys: the list, "Add passkey" and the Remove passkey dialog (G-Settings, N-Account-Passkey-Remove).
 *
 * States: loading (one skeleton row), empty ("No passkeys yet"), the list, `adding` (name field), `waiting` ("Waiting for your passkey"),
 * `cancelled` (red line). The delete icon is disabled (title "You need at least one passkey") when the account has one passkey. No amber button except "Add passkey" inside the field.
 */
import { useEffect, useRef, useState } from "react"

import { usePasskeys, useAddPasskey, useRemovePasskey } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { IconPasskey, IconPlus, IconShield, IconTrash, Skeleton, SkeletonGroup, Spinner, toast } from "@/fusion/ui"
import { ModalBody, ModalFrame, ModalTitle } from "./frame"
import { codeOf, messageOf, passkeyAge, passkeyCount, PASSKEY_NOT_ADDED, type Layout } from "./model"
import { BusyPill, ErrorLine, revealInScroller, RING, SectionPanel } from "./parts"
import { useSettingsUi } from "./state"

/** The reason the delete icon is off when the account has one passkey. */
const LAST_PASSKEY = "You need at least one passkey"
const SUBLINE = "Sign in with Face ID, Touch ID or a key."

type Adding = false | "form" | "waiting" | { error: string }

function AddPasskey() {
  const add = useAddPasskey()
  const [adding, setAdding] = useState<Adding>(false)
  const [name, setName] = useState("")
  /** A cancelled wait must ignore the answer of the browser prompt when it comes. */
  const token = useRef(0)
  const box = useRef<HTMLDivElement>(null)
  const { inlineForm, openInlineForm, closeInlineForm } = useSettingsUi()

  // Keep the form and its buttons in reach when it opens, and when the red line adds a row to it.
  const errorText = typeof adding === "object" ? adding.error : null
  const shown = adding !== false
  useEffect(() => {
    if (shown) revealInScroller(box.current)
  }, [shown, errorText])
  // The rename row took the amber slot: close this form (a pending browser prompt keeps its busy pill).
  useEffect(() => {
    if (inlineForm === "rename" && adding !== false && adding !== "waiting") {
      token.current += 1
      setAdding(false)
      setName("")
    }
  }, [inlineForm, adding])

  const submit = () => {
    const mine = ++token.current
    setAdding("waiting")
    add.mutate(
      { name: name.trim() || undefined },
      {
        onSuccess: () => {
          if (token.current !== mine) return
          setAdding(false)
          setName("")
          closeInlineForm("passkey")
        },
        onError: (e) => {
          if (token.current !== mine) return
          setAdding({ error: codeOf(e) === "passkey_cancelled" ? PASSKEY_NOT_ADDED : messageOf(e, PASSKEY_NOT_ADDED) })
        },
      }
    )
  }
  const cancel = () => {
    token.current += 1
    setAdding(false)
    setName("")
    closeInlineForm("passkey")
  }

  if (adding === false) {
    return (
      <button
        type="button"
        onClick={() => {
          openInlineForm("passkey")
          setAdding("form")
        }}
        className="flex h-12 flex-none cursor-pointer items-center justify-center gap-2 rounded-fu-pill border-0 bg-fu-chip text-fu-15 font-semibold text-fu-text hover:bg-fu-hover"
      >
        <IconPlus size={18} />
        Add passkey
      </button>
    )
  }
  const waiting = adding === "waiting"
  return (
    <div ref={box} className="flex flex-none flex-col gap-3 rounded-fu-block bg-fu-panel p-4">
      <div className="flex flex-col gap-2">
        <label htmlFor="pk-name" className="text-fu-13 font-semibold leading-4 text-fu-text-2">
          Passkey name
        </label>
        <div className="fu-field flex h-[52px] items-center rounded-fu-block bg-fu-chip px-4">
          <input
            id="pk-name"
            type="text"
            autoFocus
            autoComplete="off"
            data-no-ring=""
            placeholder="e.g. Work laptop"
            value={name}
            disabled={waiting}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !waiting) submit()
              else if (e.key === "Escape") cancel()
            }}
            className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-fu-16 text-fu-text outline-none placeholder:text-fu-text-2"
          />
        </div>
      </div>
      {typeof adding === "object" && <ErrorLine>{adding.error}</ErrorLine>}
      {waiting ? (
        <div className="flex gap-2">
          <button type="button" onClick={cancel} className="h-11 flex-none cursor-pointer rounded-fu-pill border-0 bg-fu-chip px-5 text-fu-14 font-semibold text-fu-text hover:bg-fu-hover">
            Cancel
          </button>
          <div role="status" aria-live="polite" className="flex h-11 min-w-0 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-fu-pill bg-fu-chip text-fu-14 font-bold text-fu-text">
            <Spinner size={16} ring={RING} />
            Waiting for your passkey
          </div>
        </div>
      ) : (
        <div className="flex justify-end gap-2">
          <button type="button" onClick={cancel} className="h-11 cursor-pointer rounded-fu-pill border-0 bg-fu-chip px-5 text-fu-14 font-semibold text-fu-text hover:bg-fu-hover">
            Cancel
          </button>
          <button type="button" onClick={submit} className="h-11 cursor-pointer rounded-fu-pill border-0 bg-fu-amber px-5 text-fu-14 font-extrabold text-fu-ink hover:bg-fu-amber-hover">
            Add passkey
          </button>
        </div>
      )}
    </div>
  )
}

export function PasskeysPanel({ layout }: { layout: Layout }) {
  const passkeys = usePasskeys()
  const { openRemove } = useSettingsUi()
  const list = passkeys.data
  const many = (list?.length ?? 0) > 1

  const subtitle = list && list.length > 0 ? `${passkeyCount(list.length)}. ${SUBLINE}` : SUBLINE

  return (
    <SectionPanel id="passkeys" title="Passkeys" subtitle={subtitle} layout={layout} className={layout === "desktop" ? "min-h-[321px] flex-1" : undefined}>
      {/* Desktop: the list and the form share one scroll region (room for 2 rows and the button); the button or form sticks to its bottom. Mobile: the screen scrolls. */}
      <div className={layout === "desktop" ? "flex min-h-[209px] flex-1 flex-col overflow-y-auto [scrollbar-color:var(--hover)_transparent] [scrollbar-width:thin]" : "contents"}>
      <div className={cn("flex flex-col gap-1", layout === "desktop" ? "flex-none" : "min-h-0 overflow-y-auto [scrollbar-color:var(--hover)_transparent] [scrollbar-width:thin]")}>
        {passkeys.isPending ? (
          <SkeletonGroup label="Loading passkeys" className="box-border flex min-h-[72px] flex-none items-center gap-3 rounded-fu-block bg-fu-panel px-4 py-2">
            <Skeleton circle w={22} />
            <span aria-hidden="true" className="flex flex-1 flex-col gap-1.5">
              <Skeleton w={128} h={12} />
              <Skeleton w={88} h={10} />
            </span>
          </SkeletonGroup>
        ) : passkeys.isError ? (
          <div className="flex flex-none flex-col items-center gap-3 rounded-fu-block bg-fu-panel px-4 py-6 text-center">
            <span className="text-fu-16 font-semibold leading-5">Couldn’t load your passkeys.</span>
            <button type="button" onClick={() => void passkeys.refetch()} className="h-10 cursor-pointer rounded-fu-pill border-0 bg-fu-chip px-5 text-fu-14 font-semibold text-fu-text hover:bg-fu-hover">
              Try again
            </button>
          </div>
        ) : list && list.length === 0 ? (
          <div className="flex flex-none flex-col items-center gap-3 rounded-fu-block bg-fu-panel px-4 py-6 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-fu-round text-fu-text">
              <IconShield size={22} />
            </span>
            <span className="text-fu-16 font-semibold leading-5">No passkeys yet</span>
          </div>
        ) : (
          list?.map((p) => (
            <div key={p.id} className="box-border flex min-h-[72px] flex-none items-center gap-3 rounded-fu-block bg-fu-panel py-2 pl-4 pr-2">
              <span className="flex flex-none text-fu-text-2">
                <IconPasskey size={22} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-fu-16 font-semibold leading-5">{p.name}</span>
                <span className="text-fu-13 text-fu-text-2">{passkeyAge(p.createdAt)}</span>
              </div>
              <button
                type="button"
                aria-label={`Delete passkey ${p.name}`}
                title={many ? undefined : LAST_PASSKEY}
                disabled={!many}
                onClick={() => openRemove(p.id)}
                className="flex h-11 w-11 flex-none cursor-pointer items-center justify-center rounded-fu-pill border-0 bg-transparent text-fu-text-2 hover:bg-fu-chip hover:text-fu-text disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-fu-text-2"
              >
                <IconTrash size={18} />
              </button>
            </div>
          ))
        )}
      </div>
      <div className={layout === "desktop" ? "sticky bottom-0 z-[1] flex flex-none flex-col bg-fu-ground pt-4" : "contents"}>
        <AddPasskey />
      </div>
      </div>
    </SectionPanel>
  )
}

/** "Remove passkey?" The white "Remove" is the confirm. No amber here. */
export function RemovePasskeyDialog({ layout }: { layout: Layout }) {
  const { removeId, closeRemove } = useSettingsUi()
  const passkeys = usePasskeys()
  const remove = useRemovePasskey()
  const nameRef = useRef("")
  const pk = passkeys.data?.find((p) => p.id === removeId)
  if (pk) nameRef.current = pk.name
  const busy = remove.isPending
  const open = removeId !== null
  const desktop = layout === "desktop"

  const go = () => {
    if (!removeId || busy) return
    remove.mutate(removeId, {
      onSuccess: () => closeRemove(),
      onError: (e) => {
        toast.error({ title: "Couldn’t remove passkey", line: messageOf(e, "Nothing changed. Try again.") })
        closeRemove()
      },
    })
  }
  const close = () => {
    if (!busy) closeRemove()
  }

  const cancelBtn = (
    <button
      type="button"
      onClick={close}
      aria-disabled={busy || undefined}
      className={cn(
        "flex flex-1 items-center justify-center rounded-fu-pill border-0 bg-fu-chip font-bold text-fu-text",
        desktop ? "h-12 text-fu-16" : "h-[52px] text-fu-16",
        busy ? "cursor-default opacity-40" : "cursor-pointer hover:bg-fu-hover"
      )}
    >
      Cancel
    </button>
  )
  const removeBtn = busy ? (
    <BusyPill size={desktop ? 48 : 52}>Removing</BusyPill>
  ) : (
    <button
      type="button"
      onClick={go}
      className={cn("flex flex-1 cursor-pointer items-center justify-center rounded-fu-pill border-0 bg-fu-text text-fu-16 font-bold text-fu-ink hover:bg-fu-brand-white-hover", desktop ? "h-12" : "h-[52px]")}
    >
      Remove
    </button>
  )

  return (
    <ModalFrame open={open} onOpenChange={(o) => !o && close()} layout={layout} width={400} role="alertdialog" dismissible={!busy}>
      <div className={cn("flex flex-col gap-2", !desktop && "pt-2")}>
        <ModalTitle layout={layout} size="confirm">
          Remove passkey?
        </ModalTitle>
        <ModalBody layout={layout}>{nameRef.current} will no longer sign in to Gwei. You can add it again later.</ModalBody>
      </div>
      {desktop ? (
        <div className="flex gap-2 pt-2">
          {cancelBtn}
          {removeBtn}
        </div>
      ) : (
        <div className="flex flex-col gap-2 [&>*]:!flex-none">
          {removeBtn}
          {cancelBtn}
        </div>
      )}
    </ModalFrame>
  )
}
