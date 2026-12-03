"use client"

/**
 * Which Settings overlay is open. The page owns it, the blocks that open an overlay read it through a context, so no block
 * passes callbacks down by hand. Nothing here is persisted: a reload closes every overlay.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react"

import type { ExportKind, ProviderKey } from "./model"

export type ExportState = { step: "choose" | "reveal"; kind: ExportKind }

/** The inline forms that carry an amber button. Only one is open at a time (one amber button per view). */
export type InlineForm = "rename" | "passkey"

export interface SettingsUi {
  /** The inline form that is open now, or `null`. Opening one closes the other. */
  inlineForm: InlineForm | null
  openInlineForm: (form: InlineForm) => void
  /** Clears the slot only when `form` still holds it. */
  closeInlineForm: (form: InlineForm) => void
  /** The Export wallet flow. `null` is closed. */
  exporting: ExportState | null
  openExport: () => void
  setExportKind: (kind: ExportKind) => void
  /** Go to the reveal step (Continue) or back to the choose step (Back). */
  setExportStep: (step: ExportState["step"]) => void
  closeExport: () => void
  importOpen: boolean
  openImport: () => void
  closeImport: () => void
  /** The id of the passkey the Remove dialog is about. */
  removeId: string | null
  openRemove: (id: string) => void
  closeRemove: () => void
  /** The sign-in method the Disconnect dialog is about. */
  unlink: ProviderKey | null
  openUnlink: (key: ProviderKey) => void
  closeUnlink: () => void
}

const Ctx = createContext<SettingsUi | null>(null)

export function SettingsUiProvider({ children }: { children: ReactNode }) {
  const [exporting, setExporting] = useState<ExportState | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [removeId, setRemoveId] = useState<string | null>(null)
  const [unlink, setUnlink] = useState<ProviderKey | null>(null)
  const [inlineForm, setInlineForm] = useState<InlineForm | null>(null)
  const openInlineForm = useCallback((form: InlineForm) => setInlineForm(form), [])
  const closeInlineForm = useCallback((form: InlineForm) => setInlineForm((cur) => (cur === form ? null : cur)), [])

  const openExport = useCallback(() => setExporting({ step: "choose", kind: "seed" }), [])
  const setExportKind = useCallback((kind: ExportKind) => setExporting((s) => (s ? { ...s, kind } : s)), [])
  const setExportStep = useCallback((step: ExportState["step"]) => setExporting((s) => (s ? { ...s, step } : s)), [])
  const closeExport = useCallback(() => setExporting(null), [])
  const openImport = useCallback(() => setImportOpen(true), [])
  const closeImport = useCallback(() => setImportOpen(false), [])
  const openRemove = useCallback((id: string) => setRemoveId(id), [])
  const closeRemove = useCallback(() => setRemoveId(null), [])
  const openUnlink = useCallback((key: ProviderKey) => setUnlink(key), [])
  const closeUnlink = useCallback(() => setUnlink(null), [])

  const value = useMemo<SettingsUi>(
    () => ({ inlineForm, openInlineForm, closeInlineForm, exporting, openExport, setExportKind, setExportStep, closeExport, importOpen, openImport, closeImport, removeId, openRemove, closeRemove, unlink, openUnlink, closeUnlink }),
    [inlineForm, openInlineForm, closeInlineForm, exporting, openExport, setExportKind, setExportStep, closeExport, importOpen, openImport, closeImport, removeId, openRemove, closeRemove, unlink, openUnlink, closeUnlink]
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSettingsUi(): SettingsUi {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error("useSettingsUi must be used inside SettingsUiProvider")
  return ctx
}
