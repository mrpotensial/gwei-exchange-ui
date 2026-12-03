"use client"

/**
 * Export wallet and Import wallet (N-Account-Export, N-Account-Import and their mobile boards).
 *
 * Export has two steps. Step 1 chooses "Seed phrase" or "Private key" and shows the warning. Step 2 shows the secret inside the
 * Turnkey secure frame, with "Done". On desktop both steps are one dialog (the reveal step has a Back circle). On mobile step 1
 * is a panel on the Wallet screen and step 2 is a sheet.
 *
 * Import shows the secure frame, where the user pastes a seed phrase or a private key, and "Import" (label "Importing"). Success
 * shows the toast "Wallet imported".
 *
 * The secret never reaches React state or a log: only the adapter's frame holds it. `close()` clears the frame on Done, Cancel,
 * Back and unmount.
 */
import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"

import { keys, useExportSecret, usePrepareImport } from "@/fusion/data"
import type { ImportSession, SecretSession } from "@/fusion/data/contracts"
import { cn } from "@/fusion/lib/cn"
import type { Address } from "@/fusion/data/types"
import { shortAddress } from "@/fusion/lib/format"
import { toast } from "@/fusion/ui"
import { GlyphWarning } from "./glyphs"
import { ModalBody, ModalFrame, ModalHeader } from "./frame"
import {
  codeOf,
  EXPORT_KIND_LABEL,
  exportWarning,
  IMPORT_INTRO,
  IMPORT_INVALID,
  keyNote,
  messageOf,
  revealTitle,
  revealWarning,
  seedNote,
  type ExportKind,
  type Layout,
} from "./model"
import { BusyPill, ErrorLine, RadioMark, SecureFrame } from "./parts"
import { useSettingsUi } from "./state"
import { useWalletState } from "./wallets"

const KINDS: readonly ExportKind[] = ["seed", "key"]

/** The warning with the triangle icon (14/20). */
function Note({ children }: { children: React.ReactNode }) {
  return (
    <div role="note" className="flex flex-none items-start gap-3 rounded-fu-block px-4 py-3 text-fu-14">
      <span className="flex flex-none pt-px">
        <GlyphWarning size={20} />
      </span>
      <span>{children}</span>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------------------------------------------
/** Step 1 as radio tiles (the desktop dialog). */
function ChooseTiles({ kind, onKind, seedLine, keyLine }: { kind: ExportKind; onKind: (k: ExportKind) => void; seedLine: string; keyLine: string }) {
  return (
    <div role="radiogroup" aria-label="Export as" className="flex flex-col gap-2">
      {KINDS.map((k) => {
        const selected = kind === k
        return (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onKind(k)}
            className={cn("box-border flex min-h-[72px] cursor-pointer items-center gap-3 rounded-fu-block border-0 px-4 py-3 text-left text-fu-text hover:bg-fu-hover", selected ? "bg-fu-hover" : "bg-fu-chip")}
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-fu-16 font-bold leading-5">{EXPORT_KIND_LABEL[k]}</span>
              <span className="text-fu-13 text-fu-text-2">{k === "seed" ? seedLine : keyLine}</span>
            </span>
            <RadioMark checked={selected} />
          </button>
        )
      })}
    </div>
  )
}

/** Mobile step 1: the "Export as" panel on the Wallet screen. */
export function ExportChoicePanel() {
  const { exporting, setExportKind, setExportStep, closeExport } = useSettingsUi()
  if (!exporting) return null
  return (
    <div className="flex flex-col gap-3 rounded-fu-block bg-fu-panel p-4">
      <span id="exp-l" className="text-fu-15 font-semibold leading-5">
        Export as
      </span>
      <div role="radiogroup" aria-labelledby="exp-l" className="flex gap-2">
        {KINDS.map((k) => {
          const selected = exporting.kind === k
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setExportKind(k)}
              className={cn("h-11 flex-1 cursor-pointer rounded-fu-pill border-0 text-fu-14 font-semibold", selected ? "bg-fu-text text-fu-ink" : "bg-fu-chip text-fu-text hover:bg-fu-hover")}
            >
              {EXPORT_KIND_LABEL[k]}
            </button>
          )
        })}
      </div>
      <div role="note" className="flex items-start gap-2 text-fu-13 leading-[18px]">
        <span className="flex flex-none">
          <GlyphWarning size={18} />
        </span>
        <span>{exportWarning(exporting.kind)}</span>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={closeExport} className="h-11 flex-1 cursor-pointer rounded-fu-pill border-0 bg-fu-chip text-fu-14 font-semibold text-fu-text hover:bg-fu-hover">
          Cancel
        </button>
        <button type="button" onClick={() => setExportStep("reveal")} className="h-11 flex-1 cursor-pointer rounded-fu-pill border-0 bg-fu-amber text-fu-14 font-extrabold text-fu-ink hover:bg-fu-amber-hover">
          Continue
        </button>
      </div>
    </div>
  )
}

/** Step 2: the secure frame. Mounted only while the reveal step is open, so the frame exists only then. */
function RevealBody({ layout, kind, address, onBack, onClose }: { layout: Layout; kind: ExportKind; address: Address; onBack: () => void; onClose: () => void }) {
  const { mutateAsync } = useExportSecret()
  const containerRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let cancelled = false
    let session: SecretSession | null = null
    setReady(false)
    setError(null)
    mutateAsync({ kind, address, container })
      .then((s) => {
        if (cancelled) {
          s.close()
          return
        }
        session = s
        setReady(true)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(messageOf(e, "Couldn’t open the secure frame."))
      })
    return () => {
      cancelled = true
      session?.close()
    }
  }, [kind, address, attempt, mutateAsync])

  const mobile = layout === "mobile"
  const fullSeed = mobile && kind === "seed"
  const frameHeight = mobile ? (kind === "seed" ? "100%" : 160) : kind === "seed" ? 200 : 120
  return (
    <>
      <ModalHeader layout={layout} title={revealTitle(kind)} onClose={onClose} onBack={mobile ? undefined : onBack} />
      <Note>{revealWarning(kind)}</Note>
      {fullSeed ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <SecureFrame mode="show" height="100%" ready={ready} containerRef={containerRef} className="flex-1" />
        </div>
      ) : (
        <SecureFrame mode="show" height={frameHeight} ready={ready} containerRef={containerRef} />
      )}
      {error && (
        <div className="flex items-center justify-between gap-3">
          <ErrorLine>{error}</ErrorLine>
          <button type="button" onClick={() => setAttempt((a) => a + 1)} className="h-9 flex-none cursor-pointer rounded-fu-pill border-0 bg-fu-chip px-4 text-fu-14 font-semibold text-fu-text hover:bg-fu-hover">
            Try again
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={onClose}
        className={cn("w-full flex-none cursor-pointer rounded-fu-pill border-0 bg-fu-amber text-fu-16 font-bold text-fu-ink hover:bg-fu-amber-hover", mobile ? "h-[52px]" : "h-12")}
      >
        Done
      </button>
    </>
  )
}

export function ExportDialog({ layout }: { layout: Layout }) {
  const { exporting, setExportKind, setExportStep, closeExport } = useSettingsUi()
  const { active } = useWalletState()
  const mobile = layout === "mobile"
  const reveal = exporting?.step === "reveal"
  // Mobile shows only the reveal step as a sheet; step 1 is the panel on the Wallet screen.
  const open = !!exporting && (mobile ? reveal : true)
  const keep = useRef<ExportKind>("seed")
  if (exporting) keep.current = exporting.kind
  const kind: ExportKind = exporting?.kind ?? keep.current

  return (
    <ModalFrame open={open && !!active} onOpenChange={(o) => !o && closeExport()} layout={layout} width={440} fullHeight={mobile && reveal && kind === "seed"}>
      {active && reveal ? (
        <RevealBody layout={layout} kind={kind} address={active.address} onBack={() => setExportStep("choose")} onClose={closeExport} />
      ) : (
        <>
          <ModalHeader layout={layout} title="Export wallet" onClose={closeExport} />
          <ChooseTiles kind={kind} onKind={setExportKind} seedLine={seedNote(active)} keyLine={keyNote(shortAddress(active?.address))} />
          <Note>{exportWarning(kind)}</Note>
          <div className="flex gap-2">
            <button type="button" onClick={closeExport} className="h-12 flex-1 cursor-pointer rounded-fu-pill border-0 bg-fu-chip text-fu-16 font-bold text-fu-text hover:bg-fu-hover">
              Cancel
            </button>
            <button type="button" onClick={() => setExportStep("reveal")} className="h-12 flex-1 cursor-pointer rounded-fu-pill border-0 bg-fu-amber text-fu-16 font-bold text-fu-ink hover:bg-fu-amber-hover">
              Continue
            </button>
          </div>
        </>
      )}
    </ModalFrame>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------------------------------------------
type ImportStep = "paste" | "importing" | "error"

function ImportBody({ layout, onClose, onBusy }: { layout: Layout; onClose: () => void; onBusy: (busy: boolean) => void }) {
  const { mutateAsync } = usePrepareImport()
  const queryClient = useQueryClient()
  const containerRef = useRef<HTMLDivElement>(null)
  const session = useRef<ImportSession | null>(null)
  const [ready, setReady] = useState(false)
  const [step, setStep] = useState<ImportStep>("paste")
  const [error, setError] = useState<string>(IMPORT_INVALID)
  const [attempt, setAttempt] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)
  const mobile = layout === "mobile"

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let cancelled = false
    let mine: ImportSession | null = null
    setReady(false)
    setLoadError(null)
    mutateAsync({ container })
      .then((s) => {
        if (cancelled) {
          s.close()
          return
        }
        mine = s
        session.current = s
        setReady(true)
      })
      .catch((e: unknown) => {
        if (!cancelled) setLoadError(messageOf(e, "Couldn’t open the secure frame."))
      })
    return () => {
      cancelled = true
      mine?.close()
      session.current = null
    }
  }, [attempt, mutateAsync])

  const go = async () => {
    const s = session.current
    if (!s || step === "importing") return
    setStep("importing")
    onBusy(true)
    try {
      await s.submit()
      void queryClient.invalidateQueries({ queryKey: keys.wallet.all })
      toast.success({ title: "Wallet imported" })
      onClose()
    } catch (e) {
      setError(codeOf(e) === "invalid_secret" ? IMPORT_INVALID : messageOf(e, IMPORT_INVALID))
      setStep("error")
      onBusy(false)
    }
  }

  const busy = step === "importing"
  const size = mobile ? "h-[52px]" : "h-12"
  return (
    <>
      <ModalHeader layout={layout} title="Import wallet" onClose={() => !busy && onClose()} />
      <ModalBody layout={layout}>{IMPORT_INTRO}</ModalBody>
      <SecureFrame mode="paste" height={mobile ? 160 : 140} ready={ready} containerRef={containerRef} />
      {step === "error" && <ErrorLine>{error}</ErrorLine>}
      {loadError && (
        <div className="flex items-center justify-between gap-3">
          <ErrorLine>{loadError}</ErrorLine>
          <button type="button" onClick={() => setAttempt((a) => a + 1)} className="h-9 flex-none cursor-pointer rounded-fu-pill border-0 bg-fu-chip px-4 text-fu-14 font-semibold text-fu-text hover:bg-fu-hover">
            Try again
          </button>
        </div>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onClose}
          aria-disabled={busy || undefined}
          className={cn("flex flex-1 items-center justify-center rounded-fu-pill border-0 bg-fu-chip text-fu-16 font-bold text-fu-text", size, busy ? "pointer-events-none cursor-default opacity-40" : "cursor-pointer hover:bg-fu-hover")}
        >
          Cancel
        </button>
        {busy ? (
          <BusyPill size={mobile ? 52 : 48}>Importing</BusyPill>
        ) : (
          <button
            type="button"
            onClick={() => void go()}
            aria-disabled={!ready || undefined}
            className={cn("flex flex-1 items-center justify-center rounded-fu-pill border-0 bg-fu-amber text-fu-16 font-bold text-fu-ink", size, ready ? "cursor-pointer hover:bg-fu-amber-hover" : "cursor-default")}
          >
            Import
          </button>
        )}
      </div>
    </>
  )
}

export function ImportDialog({ layout }: { layout: Layout }) {
  const { importOpen, closeImport } = useSettingsUi()
  const [busy, setBusy] = useState(false)
  const close = () => {
    setBusy(false)
    closeImport()
  }
  return (
    <ModalFrame open={importOpen} onOpenChange={(o) => !o && !busy && close()} layout={layout} width={440} dismissible={!busy}>
      <ImportBody layout={layout} onClose={close} onBusy={setBusy} />
    </ModalFrame>
  )
}
