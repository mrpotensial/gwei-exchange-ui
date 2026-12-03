import { notFound } from "next/navigation"

import V1Chrome from "./V1Chrome"

export default function V1Layout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound()
  return <V1Chrome>{children}</V1Chrome>
}
