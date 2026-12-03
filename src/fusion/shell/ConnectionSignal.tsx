"use client"

import { useEffect } from "react"

import { useConnection } from "../data"

/**
 * The shared "not live" signal for every page. While the connection is `reconnecting` or `offline`, `<html>` carries
 * `data-connection="reconnecting|offline"` (the attribute is absent while live or before the first answer). The rules below grey every
 * element with the class `fu-live-grey`: price text turns grey and a change chip loses its red or green tint (board rule: "Old prices go
 * grey, not red"). Portaled overlays sit under `<html>` too, so one class works everywhere.
 *
 * A page opts in by adding `LIVE_GREY` to a price or a 24h chip. Red and green rows of the order book, candles and bars keep their colour
 * (boards N-Global-Connection and N-Global-Connection-Mobile).
 */
export const LIVE_GREY = "fu-live-grey"

const RULES = `
html[data-connection="reconnecting"] .${LIVE_GREY}, html[data-connection="offline"] .${LIVE_GREY},
html[data-connection="reconnecting"] .${LIVE_GREY} :is(.text-fu-up, .text-fu-down), html[data-connection="offline"] .${LIVE_GREY} :is(.text-fu-up, .text-fu-down) {
  color: var(--text-2);
}
html[data-connection="reconnecting"] .${LIVE_GREY}:is(.bg-fu-up-fill, .bg-fu-down-fill), html[data-connection="offline"] .${LIVE_GREY}:is(.bg-fu-up-fill, .bg-fu-down-fill) {
  background-color: var(--chip);
}
`

export function ConnectionSignal() {
  const status = useConnection().data?.status
  useEffect(() => {
    const root = document.documentElement
    if (status === "reconnecting" || status === "offline") root.setAttribute("data-connection", status)
    else root.removeAttribute("data-connection")
    return () => root.removeAttribute("data-connection")
  }, [status])
  return <style dangerouslySetInnerHTML={{ __html: RULES }} />
}
