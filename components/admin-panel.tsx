"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Settings, Users, Package, ShoppingCart, BarChart3, UserCheck, TrendingUp, ArrowLeft } from "lucide-react"
import { useEffect, useState } from "react"
import { cordobaToday } from "@/lib/stats-format"
import { formatPrice } from "@/lib/utils"
import dynamic from "next/dynamic"
import { EmployeesSection } from "./admin/employees-section"
import { ProductsSection } from "./admin/products-section"
import OrdersSection from "./admin/orders-section"
import { ProductionReportSection } from "./admin/production-report-section"
import { SettingsSection } from "./admin/settings-section"
import { ClientsSection } from "./admin/clients-section"

const StatsSection = dynamic(() => import("./admin/stats-section").then((mod) => mod.StatsSection), {
  ssr: false,
  loading: () => <p className="p-6 text-sm text-muted-foreground">Cargando estadísticas…</p>,
})

interface AdminPanelProps {
  onBack: () => void
  onEditOrder?: (orderId: number, employeeId: number) => void
}

type AdminSection = "main" | "employees" | "clients" | "products" | "orders" | "production" | "stats" | "settings"

const SECTIONS: AdminSection[] = ["employees", "clients", "products", "orders", "production", "stats", "settings"]

function readSection(): AdminSection {
  if (typeof window === "undefined") return "main"
  const value = new URLSearchParams(window.location.search).get("seccion")
  return SECTIONS.includes(value as AdminSection) ? (value as AdminSection) : "main"
}

const tiles: Array<{
  id: AdminSection
  title: string
  description: string
  icon: typeof Users
}> = [
  { id: "employees", title: "Empleados", description: "Quién entra y con qué PIN.", icon: Users },
  { id: "clients", title: "Clientes", description: "Teléfonos y direcciones que ya usaron.", icon: UserCheck },
  { id: "products", title: "Productos", description: "Precios, categorías y qué se vende.", icon: Package },
  { id: "orders", title: "Pedidos", description: "Todos los pedidos, por el día en que se cargaron.", icon: ShoppingCart },
  { id: "production", title: "Producción", description: "Qué hay que preparar, por fecha y turno.", icon: BarChart3 },
  { id: "stats", title: "Estadísticas", description: "Ventas, turnos y el historial.", icon: TrendingUp },
  { id: "settings", title: "Configuración", description: "Envío, horarios y pedidos online.", icon: Settings },
]

export function AdminPanel({ onBack, onEditOrder }: AdminPanelProps) {
  const [currentSection, setCurrentSection] = useState<AdminSection>("main")
  const [today, setToday] = useState<{ pedidos: number; ventas: number; ticketPromedio: number } | null>(null)

  useEffect(() => {
    const day = cordobaToday()
    void fetch(`/api/admin/stats?desde=${day}&hasta=${day}&turno=todos`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (data?.resumen) setToday(data.resumen)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    setCurrentSection(readSection())
    const onPop = () => setCurrentSection(readSection())
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [])

  const goTo = (section: AdminSection) => {
    const url = new URL(window.location.href)
    if (section === "main") url.searchParams.delete("seccion")
    else url.searchParams.set("seccion", section)
    window.history.pushState({}, "", url)
    setCurrentSection(section)
  }

  if (currentSection === "employees") return <EmployeesSection onBack={() => goTo("main")} />
  if (currentSection === "clients") return <ClientsSection onBack={() => goTo("main")} />
  if (currentSection === "products") return <ProductsSection onBack={() => goTo("main")} />
  if (currentSection === "orders") return <OrdersSection onBack={() => goTo("main")} onEditOrder={onEditOrder} />
  if (currentSection === "production") return <ProductionReportSection onBack={() => goTo("main")} />
  if (currentSection === "stats") return <StatsSection onBack={() => goTo("main")} />
  if (currentSection === "settings") return <SettingsSection onBack={() => goTo("main")} />

  return (
    <div className="min-h-full bg-transparent">
      <header className="border-b border-[#eadfce] bg-[#fffaf3]">
        <div className="mx-auto flex w-full max-w-[1400px] items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">Administración</p>
            <h1 className="text-3xl font-bold tracking-tight text-foreground">La Pecosa</h1>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Empleados, productos, pedidos y lo que hay que producir. Elegí una tarjeta.
            </p>
          </div>
          <Button type="button" variant="outline" className="h-11 shrink-0" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" />
            Volver
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1400px] space-y-6 p-4 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-3">
          <article className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-[#eadfce]">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#5c534c]">Ventas de hoy</p>
            <p className="font-display mt-2 text-4xl">${today ? formatPrice(today.ventas) : "—"}</p>
          </article>
          <article className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-[#eadfce]">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#5c534c]">Pedidos</p>
            <p className="font-display mt-2 text-4xl">{today ? today.pedidos : "—"}</p>
          </article>
          <article className="rounded-3xl bg-[#241c17] p-5 text-[#f6f1e7] shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#e7b2a8]">Ticket promedio</p>
            <p className="font-display mt-2 text-4xl">${today ? formatPrice(today.ticketPromedio) : "—"}</p>
          </article>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {tiles.map((tile) => {
          const Icon = tile.icon
          return (
            <Card
              key={tile.id}
              className="cursor-pointer border bg-card shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
              onClick={() => goTo(tile.id)}
            >
              <CardHeader className="flex flex-row items-center gap-4 space-y-0">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
                  <Icon className="h-7 w-7 text-primary" />
                </div>
                <CardTitle className="text-xl">{tile.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed text-muted-foreground">{tile.description}</p>
              </CardContent>
            </Card>
          )
        })}
        </div>
      </main>
    </div>
  )
}
