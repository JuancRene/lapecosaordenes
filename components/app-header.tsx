"use client"

import { Button } from "@/components/ui/button"
import { Home, ChefHat, FileText, Package, Scan, LogOut, ArrowLeft } from "lucide-react"

interface AppHeaderProps {
  employee: {
    nome: string
    rol: "admin" | "empleado"
  }
  currentView: string
  onNavigate: (view: string) => void
  onLogout: () => void
  onBarcodeScanner: () => void
  isEditMode?: boolean
  editingOrderId?: number
  onCancelEdit?: () => void
}

export function AppHeader({
  employee,
  currentView,
  onNavigate,
  onLogout,
  onBarcodeScanner,
  isEditMode = false,
  editingOrderId,
  onCancelEdit,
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

        <div className="flex gap-2">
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

          <Button
            variant="ghost"
            size="sm"
            onClick={onBarcodeScanner}
            className="text-white hover:bg-white/20"
            title="Escáner de Códigos de Barras"
          >
            <Scan className="h-4 w-4 mr-2" />
            Escáner
          </Button>
          <Button variant="ghost" size="sm" onClick={onLogout} className="text-white hover:bg-white/20">
            <LogOut className="h-4 w-4 mr-2" />
            Salir
          </Button>
        </div>
      </div>
    </header>
  )
}
