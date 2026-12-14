"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { LogOut } from "lucide-react"
import { AdminPanel } from "@/components/admin-panel"
import { OrderChat } from "@/components/order-chat"
import { Button } from "@/components/ui/button"
import { isAdminRole } from "@/lib/pin"
import { vendorNumberForEmployee } from "@/lib/vendor-number"
import type { Empleado } from "@/lib/database"

export default function AdminPage() {
  const router = useRouter()
  const [ready, setReady] = useState(false)
  const [employee, setEmployee] = useState<Empleado | null>(null)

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
        setEmployee(data.employee)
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
    <div className="pecosa min-h-screen bg-[#f6f1e7]">
      <header className="border-b border-[#eadfce] bg-[#fffaf3] px-4 py-3">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#c23b2e]">Administración</p>
            <h1 className="font-display text-3xl leading-none">La Pecosa</h1>
          </div>
          <div className="flex items-center gap-2">
            {employee && (
              <OrderChat
                dock="inline"
                employee={employee}
                vendedorNumero={vendorNumberForEmployee(employee)}
                onEditDraft={(draft) => {
                  sessionStorage.setItem("pecosa-order-draft", JSON.stringify(draft))
                  router.push("/?borrador=1")
                }}
              />
            )}
            <Button type="button" variant="outline" className="h-12 rounded-2xl" onClick={() => void logout()}>
              <LogOut className="h-4 w-4" />
              Salir
            </Button>
          </div>
        </div>
      </header>
      <AdminPanel onBack={() => router.replace("/")} />
    </div>
  )
}
