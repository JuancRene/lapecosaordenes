"use client"

import { useCallback, useEffect, useRef, useState } from "react"

export function useWakeLock() {
  const sentinelRef = useRef<WakeLockSentinel | null>(null)
  const allowRetryRef = useRef(false)
  const [held, setHeld] = useState(false)

  const acquire = useCallback(async () => {
    if (typeof navigator === "undefined" || !("wakeLock" in navigator)) return false
    if (sentinelRef.current) return true

    try {
      const sentinel = await navigator.wakeLock.request("screen")
      allowRetryRef.current = true
      sentinelRef.current = sentinel
      setHeld(true)
      sentinel.addEventListener("release", () => {
        if (sentinelRef.current === sentinel) sentinelRef.current = null
        setHeld(false)
      })
      return true
    } catch {
      setHeld(false)
      return false
    }
  }, [])

  useEffect(() => {
    void acquire()

    const onVisible = () => {
      if (document.visibilityState === "visible" && allowRetryRef.current) void acquire()
    }

    document.addEventListener("visibilitychange", onVisible)
    return () => {
      document.removeEventListener("visibilitychange", onVisible)
      const sentinel = sentinelRef.current
      sentinelRef.current = null
      setHeld(false)
      void sentinel?.release().catch(() => {})
    }
  }, [acquire])

  return { acquire, held }
}
