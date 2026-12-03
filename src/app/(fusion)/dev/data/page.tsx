import { notFound } from "next/navigation"
import { DataProbe } from "./probe"

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound()
  return <DataProbe />
}
