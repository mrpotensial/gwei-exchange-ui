// app/v1/loading-bar.tsx
"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"
import NProgress from "nprogress"

import "nprogress/nprogress.css"
import "@/styles/nprogress.css"

export default function LoadingBar() {
  const pathname = usePathname()

  useEffect(() => {
    NProgress.start()
    const timer = setTimeout(() => {
      NProgress.done()
    }, 300) // Delay agar efek transisi terlihat

    return () => {
      clearTimeout(timer)
      NProgress.done()
    }
  }, [pathname])

  return null
}
