import { ErrorView } from "@/fusion/shell/ErrorView"

/**
 * A `notFound()` call inside any Fusion route (`/trade/<bad>`, `/settings/<bad>` and so on). The (fusion) layout already draws
 * the shell, so this file renders the page body only. A URL that matches no route at all uses the root `not-found.tsx`,
 * which draws its own shell.
 */
export default function FusionNotFound() {
  return <ErrorView kind="notfound" />
}
