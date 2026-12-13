"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Settings, Users, Package, ShoppingCart, BarChart3, UserCheck, TrendingUp } from "lucide-react"
import { useState } from "react"
import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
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

export function AdminPanel({ onBack, onEditOrder }: AdminPanelProps) {
  const [currentSection, setCurrentSection] = useState<AdminSection>("main")
  const router = useRouter()

  const handleSectionChange = (section: AdminSection) => {
    setCurrentSection(section)
  }

  const handleBackToMain = () => {
    setCurrentSection("main")
  }

  if (currentSection === "employees") {
    return <EmployeesSection onBack={handleBackToMain} />
  }

  if (currentSection === "clients") {
    return <ClientsSection onBack={handleBackToMain} />
  }

  if (currentSection === "products") {
    return <ProductsSection onBack={handleBackToMain} />
  }

  if (currentSection === "orders") {
    return <OrdersSection onBack={handleBackToMain} onEditOrder={onEditOrder} />
  }

  if (currentSection === "production") {
    return <ProductionReportSection onBack={handleBackToMain} />
  }

  if (currentSection === "stats") {
    return <StatsSection onBack={handleBackToMain} />
  }

  if (currentSection === "settings") {
    return <SettingsSection onBack={handleBackToMain} />
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card">
        
      </header>

      {/* Main Content */}
      <main className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4 gap-6">
          <Card
            className="hover:shadow-lg transition-shadow cursor-pointer"
            onClick={() => handleSectionChange("employees")}
          >
            <CardHeader className="text-center">
              <div className="bg-primary/10 rounded-full p-4 w-16 h-16 mx-auto flex items-center justify-center">
                <Users className="h-8 w-8 text-primary" />
              </div>
              <CardTitle>Empleados</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground text-center">Gestionar empleados y PINs de acceso</p>
            </CardContent>
          </Card>

          <Card
            className="hover:shadow-lg transition-shadow cursor-pointer"
            onClick={() => handleSectionChange("clients")}
          >
            <CardHeader className="text-center">
              <div className="bg-primary/10 rounded-full p-4 w-16 h-16 mx-auto flex items-center justify-center">
                <UserCheck className="h-8 w-8 text-primary" />
              </div>
              <CardTitle>Clientes</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground text-center">Gestionar base de datos de clientes</p>
            </CardContent>
          </Card>

          <Card
            className="hover:shadow-lg transition-shadow cursor-pointer"
            onClick={() => handleSectionChange("products")}
          >
            <CardHeader className="text-center">
              <div className="rounded-full p-4 w-16 h-16 mx-auto flex items-center justify-center-center bg-[rgba(212,8,36,0.1)]">
                <Package className="h-8 w-8 text-primary" />
              </div>
              <CardTitle>Productos</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground text-center">Administrar productos, precios y categorías</p>
            </CardContent>
          </Card>

          <Card
            className="hover:shadow-lg transition-shadow cursor-pointer"
            onClick={() => handleSectionChange("orders")}
          >
            <CardHeader className="text-center">
              <div className="bg-accent/10 rounded-full p-4 w-16 h-16 mx-auto flex items-center justify-center">
                <ShoppingCart className="h-8 w-8 text-accent" />
              </div>
              <CardTitle>Pedidos</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground text-center">Ver y gestionar todos los pedidos</p>
            </CardContent>
          </Card>

          <Card
            className="hover:shadow-lg transition-shadow cursor-pointer"
            onClick={() => handleSectionChange("production")}
          >
            <CardHeader className="text-center">
              <div className="rounded-full p-4 w-16 h-16 mx-auto flex items-center justify-center bg-[rgba(252,224,224,1)]">
                <BarChart3 className="h-8 w-8 text-primary" />
              </div>
              <CardTitle>Producción</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground text-center">Reportes de totales por fecha para cocina</p>
            </CardContent>
          </Card>

          <Card
            className="hover:shadow-lg transition-shadow cursor-pointer"
            onClick={() => handleSectionChange("stats")}
          >
            <CardHeader className="text-center">
              <div className="bg-primary/10 rounded-full p-4 w-16 h-16 mx-auto flex items-center justify-center">
                <TrendingUp className="h-8 w-8 text-primary" />
              </div>
              <CardTitle>Estadísticas</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground text-center">Ventas por día y turno, productos e historial</p>
            </CardContent>
          </Card>

          <Card
            className="hover:shadow-lg transition-shadow cursor-pointer"
            onClick={() => handleSectionChange("settings")}
          >
            <CardHeader className="text-center">
              <div className="bg-primary/10 rounded-full p-4 w-16 h-16 mx-auto flex items-center justify-center">
                <Settings className="h-5 w-5 text-primary" />
              </div>
              <CardTitle>Configuración</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground text-center">Configurar costo de envío y otros ajustes</p>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}
