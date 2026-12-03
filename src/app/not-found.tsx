import { FusionFrame } from "@/fusion/shell/FusionFrame"
import { ErrorView } from "@/fusion/shell/ErrorView"

/** A URL with no page (`kind: notfound`). It shows inside the shell, so the top bar and the tab bar stay. */
export default function NotFound() {
  return (
    <FusionFrame>
      <ErrorView kind="notfound" />
    </FusionFrame>
  )
}
