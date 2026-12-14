"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Home, ChefHat, FileText, Package, LogOut, ArrowLeft, Menu, X } from "lucide-react"
import { isAdminRole } from "@/lib/pin"

interface AppHeaderProps {
  employee: {
    nombre?: string
    rol?: string
  }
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
  const [menuOpen, setMenuOpen] = useState(false)
  const go = (view: string) => {
    setMenuOpen(false)
    onNavigate(view)
  }
  const itemClass = (view: string) =>
    currentView === view
      ? "h-11 justify-start rounded-full bg-white px-4 text-red-700 hover:bg-white hover:text-red-700 lg:justify-center"
      : "h-11 justify-start rounded-full px-4 text-white hover:bg-white/15 lg:justify-center"

  const links = () => (
    <>
      {!isEditMode && (
        <>
          <Button variant="ghost" onClick={() => go("home")} className={itemClass("home")}>
            <Home className="h-4 w-4" />
            Inicio
          </Button>
          {isAdminRole(employee.rol) && (
            <Button variant="ghost" onClick={() => go("admin")} className={itemClass("admin")}>
              <ChefHat className="h-4 w-4" />
              Admin
            </Button>
          )}
          <Button variant="ghost" onClick={() => go("orders")} className={itemClass("orders")}>
            <FileText className="h-4 w-4" />
            Pedidos
          </Button>
          <Button variant="ghost" onClick={() => go("products")} className={itemClass("products")}>
            <Package className="h-4 w-4" />
            Productos
          </Button>
        </>
      )}
      <Button
        variant="ghost"
        onClick={() => {
          setMenuOpen(false)
          onLogout()
        }}
        className="h-11 justify-start text-white hover:bg-white/20"
      >
        <LogOut className="h-4 w-4" />
        Salir
      </Button>
    </>
  )

  return (
    <header className="relative bg-red-600 text-white shadow-md">
      <div className="flex w-full items-center justify-between gap-4 px-4 py-3 xl:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {isEditMode && onCancelEdit && (
            <Button variant="ghost" onClick={onCancelEdit} className="h-11 rounded-full text-white hover:bg-white/15">
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Cancelar</span>
            </Button>
          )}
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/75">Mostrador</p>
            <h1 className="truncate text-2xl font-bold leading-none">
              La Pecosa
              {isEditMode && editingOrderId ? ` #${editingOrderId.toString().padStart(4, "0")}` : ""}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onSellerNumberChange && (
            <label className="flex items-center gap-2 text-sm font-medium whitespace-nowrap">
              <span className="hidden sm:inline">Vendedor</span>
              <input
                value={sellerNumber}
                onChange={(event) => onSellerNumberChange(event.target.value.replace(/\D/g, "").slice(0, 10))}
                inputMode="numeric"
                aria-label="Número de vendedor"
                placeholder="N.º"
                className="h-11 w-16 rounded-md border border-white/40 bg-white px-2 text-center text-sm text-red-700 outline-none placeholder:text-red-300 focus:ring-2 focus:ring-white sm:w-20"
              />
            </label>
          )}

          <div className="hidden items-center gap-1 lg:flex">{links()}</div>

          <Button
            variant="ghost"
            className="h-11 w-11 p-0 text-white hover:bg-white/20 lg:hidden"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {menuOpen && (
        <div className="absolute inset-x-0 top-full z-50 flex flex-col gap-1 border-t border-white/20 bg-red-700 p-3 shadow-lg lg:hidden">
          {links()}
        </div>
      )}
    </header>
  )
}
