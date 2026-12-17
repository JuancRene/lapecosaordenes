"use client"

import { Button } from "@/components/ui/button"
import { Home, ChefHat, FileText, Package, LogOut, ArrowLeft } from "lucide-react"
import type { Empleado } from "@/lib/database"

interface AppHeaderProps {
  employee: Empleado
  currentView: string
  onNavigate: (view: string) => void
  onLogout: () => void
  isEditMode?: boolean
  editingOrderId?: number
  onCancelEdit?: () => void
  sellerNumber?: string
  onSellerNumberChange?: (value: string) => void
}

export function AppHeader({
  employee,
  currentView,
  onNavigate,
  onLogout,
  isEditMode = false,
  editingOrderId,
  onCancelEdit,
  sellerNumber = "",
  onSellerNumberChange,
}: AppHeaderProps) {
  const handleInicioClick = () => {
    console.log("[v0] AppHeader - Inicio button clicked")
    console.log("[v0] AppHeader - currentView:", currentView)
    console.log("[v0] AppHeader - calling onNavigate('home')")
    onNavigate("home")
    console.log("[v0] AppHeader - onNavigate('home') called")
  }

  return (
    <header className="bg-red-600 text-white p-4 shadow-lg">
      <div className="flex items-center justify-between w-full max-w-7xl mx-auto">
        <div className="flex items-center gap-3">
          {isEditMode && onCancelEdit && (
            <Button variant="ghost" size="sm" onClick={onCancelEdit} className="text-white hover:bg-white/20">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Cancelar Edición
            </Button>
          )}
          <h1 className="text-xl font-bold">
            La Pecosa{" "}
            {isEditMode && editingOrderId && `- Editando Pedido #${editingOrderId.toString().padStart(4, "0")}`}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {onSellerNumberChange && (
            <label className="flex items-center gap-2 text-sm font-medium whitespace-nowrap">
              Vendedor
              <input
                value={sellerNumber}
                onChange={(event) => onSellerNumberChange(event.target.value.replace(/\D/g, "").slice(0, 10))}
                inputMode="numeric"
                aria-label="Número de vendedor"
                placeholder="N.º"
                className="h-9 w-20 rounded-md border border-white/40 bg-white px-2 text-center text-sm text-red-700 outline-none placeholder:text-red-300 focus:ring-2 focus:ring-white"
              />
            </label>
          )}
          {!isEditMode && (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleInicioClick}
                className={`text-white hover:bg-white/20 ${currentView === "home" ? "bg-white/20" : ""}`}
              >
                <Home className="h-4 w-4 mr-2" />
                Inicio
              </Button>
              {employee.rol === "admin" && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onNavigate("admin")}
                  className={`text-white hover:bg-white/20 ${currentView === "admin" ? "bg-white/20" : ""}`}
                >
                  <ChefHat className="h-4 w-4 mr-2" />
                  Admin
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onNavigate("orders")}
                className={`text-white hover:bg-white/20 ${currentView === "orders" ? "bg-white/20" : ""}`}
              >
                <FileText className="h-4 w-4 mr-2" />
                Pedidos
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onNavigate("products")}
                className={`text-white hover:bg-white/20 ${currentView === "products" ? "bg-white/20" : ""}`}
              >
                <Package className="h-4 w-4 mr-2" />
                Productos
              </Button>
            </>
          )}

          <Button variant="ghost" size="sm" onClick={onLogout} className="text-white hover:bg-white/20">
            <LogOut className="h-4 w-4 mr-2" />
            Salir
          </Button>
        </div>
      </div>
    </header>
  )
}
