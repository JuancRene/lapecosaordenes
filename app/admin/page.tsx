"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { LogOut } from "lucide-react"
import { AdminPanel } from "@/components/admin-panel"
import { Button } from "@/components/ui/button"
import { isAdminRole } from "@/lib/pin"

export default function AdminPage() {
  const router = useRouter()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function check() {
      try {
        const response = await fetch("/api/auth/session")
        if (!response.ok) {
          router.replace("/")
          return
        }
        const data = await response.json()
        if (cancelled) return
        if (!isAdminRole(data.employee?.rol)) {
          router.replace("/")
          return
        }
        setReady(true)
      } catch {
        if (!cancelled) router.replace("/")
      }
    }

    void check()
    return () => {
      cancelled = true
    }
  }, [router])

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" })
    router.replace("/")
  }

  if (!ready) return <div className="min-h-screen bg-background" />

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-red-600 px-4 py-3 text-white shadow">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <h1 className="text-xl font-bold">La Pecosa</h1>
          <Button type="button" variant="ghost" className="text-white hover:bg-white/20" onClick={() => void logout()}>
            <LogOut className="h-4 w-4" />
            Salir
          </Button>
        </div>
      </header>
      <AdminPanel onBack={() => router.replace("/")} />
    </div>
  )
}
