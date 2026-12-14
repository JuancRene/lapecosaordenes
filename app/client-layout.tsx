"use client"

import type React from "react"

import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/toaster"
import { demoAllowed } from "@/lib/demo/guard"
import { useEffect } from "react"
import { Suspense } from "react"

export default function ClientLayout({
  children,
}: {
  children: React.ReactNode
}) {
  useEffect(() => {
    const originalFetch = window.fetch
    let redirecting = false
    const demo = demoAllowed(process.env.NODE_ENV, process.env.NEXT_PUBLIC_DEMO)
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      if (demo) {
        const { handleDemoFetch } = await import("@/lib/demo/handle")
        const mocked = await handleDemoFetch(input, init)
        if (mocked) return mocked
      }
      const response = await originalFetch(input, init)
      const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url
      let path = rawUrl
      try {
        path = new URL(rawUrl, window.location.origin).pathname
      } catch {
        path = rawUrl
      }
      if (
        response.status === 401 &&
        path.startsWith("/api/") &&
        !path.startsWith("/api/auth/session") &&
        !path.startsWith("/api/auth/login") &&
        !path.startsWith("/api/public/") &&
        !redirecting
      ) {
        redirecting = true
        if (window.location.pathname === "/") {
          window.location.reload()
        } else {
          window.location.assign("/")
        }
      }
      return response
    }

    // Sobrescribir ResizeObserver para interceptar errores en su origen
    const OriginalResizeObserver = window.ResizeObserver

    window.ResizeObserver = class extends OriginalResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        const wrappedCallback: ResizeObserverCallback = (entries, observer) => {
          window.requestAnimationFrame(() => {
            try {
              callback(entries, observer)
            } catch (error) {
              // Suprimir errores de ResizeObserver
              if (
                error instanceof Error &&
                (error.message.includes("ResizeObserver") || error.message.includes("resize observer"))
              ) {
                return
              }
              throw error
            }
          })
        }
        super(wrappedCallback)
      }
    }

    // Sobrescribir window.onerror como última línea de defensa
    const originalOnError = window.onerror
    window.onerror = (message, source, lineno, colno, error) => {
      const msg = typeof message === "string" ? message : String(message || "")
      if (
        msg.includes("ResizeObserver loop completed") ||
        msg.includes("ResizeObserver loop limit exceeded") ||
        msg.includes("ResizeObserver") ||
        msg.includes("resize observer")
      ) {
        return true // Suprimir el error
      }
      if (originalOnError) {
        return originalOnError(message, source, lineno, colno, error)
      }
      return false
    }

    const handleError = (e: ErrorEvent) => {
      const message = e.message || ""
      if (
        message.includes("ResizeObserver loop completed") ||
        message.includes("ResizeObserver loop limit exceeded") ||
        message.includes("ResizeObserver") ||
        message.includes("resize observer")
      ) {
        e.stopImmediatePropagation()
        e.preventDefault()
        return false
      }
    }

    const handleRejection = (e: PromiseRejectionEvent) => {
      const message = e.reason?.message || e.reason || ""
      if (typeof message === "string" && (message.includes("ResizeObserver") || message.includes("resize observer"))) {
        e.stopImmediatePropagation()
        e.preventDefault()
        return false
      }
    }

    // Suppress ResizeObserver errors in console
    const originalError = console.error
    const originalWarn = console.warn

    console.error = (...args: unknown[]) => {
      const message = String(args[0] || "")
      if (
        message.includes("ResizeObserver") ||
        message.includes("resize observer") ||
        message.includes("ResizeObserver loop")
      ) {
        return
      }
      originalError.apply(console, args)
    }

    console.warn = (...args: unknown[]) => {
      const message = String(args[0] || "")
      if (message.includes("ResizeObserver") || message.includes("resize observer")) {
        return
      }
      originalWarn.apply(console, args)
    }

    window.addEventListener("error", handleError, true)
    window.addEventListener("unhandledrejection", handleRejection)

    return () => {
      window.fetch = originalFetch
      window.removeEventListener("error", handleError, true)
      window.removeEventListener("unhandledrejection", handleRejection)
      window.ResizeObserver = OriginalResizeObserver
      window.onerror = originalOnError
      console.error = originalError
      console.warn = originalWarn
    }
  }, [])

  return (
    <>
      <Suspense fallback={null}>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
          {children}
          <Toaster />
        </ThemeProvider>
      </Suspense>
    </>
  )
}
