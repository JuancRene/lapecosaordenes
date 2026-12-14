"use client"

import type { ReactNode } from "react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { ChefHat, FileText, Home, LogOut, Menu, Package, X } from "lucide-react"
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
  accessory?: ReactNode
  children?: ReactNode
}

const links = [
  { id: "home", label: "Pedido", icon: Home },
  { id: "orders", label: "Pedidos", icon: FileText },
  { id: "products", label: "Productos", icon: Package },
]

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
  accessory,
  children,
}: AppHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const go = (view: string) => {
    setMenuOpen(false)
    onNavigate(view)
  }

  const nav = (compact = false) => (
    <>
      {!isEditMode &&
        links.map((item) => {
          const Icon = item.icon
          const active = currentView === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => go(item.id)}
              className={`flex h-12 items-center justify-center gap-3 rounded-2xl px-3 text-left text-sm font-semibold transition xl:justify-start ${
                active ? "bg-[#c23b2e] text-white shadow-sm" : "text-[#3f342c] hover:bg-[#f3e7d8]"
              } ${compact ? "w-full justify-start" : ""}`}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className={compact ? "" : "hidden xl:inline"}>{item.label}</span>
            </button>
          )
        })}
      {!isEditMode && isAdminRole(employee.rol) && (
        <button
          type="button"
          onClick={() => go("admin")}
          className={`flex h-12 items-center justify-center gap-3 rounded-2xl px-3 text-left text-sm font-semibold transition xl:justify-start ${
            currentView === "admin" ? "bg-[#c23b2e] text-white shadow-sm" : "text-[#3f342c] hover:bg-[#f3e7d8]"
          } ${compact ? "w-full justify-start" : ""}`}
        >
          <ChefHat className="h-5 w-5" />
          <span className={compact ? "" : "hidden xl:inline"}>Admin</span>
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          setMenuOpen(false)
          onLogout()
        }}
        className={`flex h-12 items-center justify-center gap-3 rounded-2xl px-3 text-left text-sm font-semibold text-[#3f342c] hover:bg-[#f3e7d8] xl:justify-start ${compact ? "w-full justify-start" : ""}`}
      >
        <LogOut className="h-5 w-5" />
        <span className={compact ? "" : "hidden xl:inline"}>Salir</span>
      </button>
    </>
  )

  return (
    <div className="pecosa flex h-dvh bg-[#f6f1e7] text-[#1c1612]">
      <aside className="hidden w-[84px] shrink-0 flex-col border-r border-[#eadfce] bg-[#fffaf3] px-3 py-5 lg:flex xl:w-[232px] xl:px-4">
        <div className="px-1 xl:px-2">
          <p className="hidden text-[11px] font-semibold uppercase tracking-[0.18em] text-[#c23b2e] xl:block">Rotisería</p>
          <p className="font-display text-2xl leading-none text-[#1c1612] xl:text-3xl">
            <span className="xl:hidden">LP</span>
            <span className="hidden xl:inline">La Pecosa</span>
          </p>
        </div>
        <nav className="mt-8 flex flex-1 flex-col gap-1">{nav()}</nav>
        <div className="space-y-3 border-t border-[#eadfce] pt-4">
          {onSellerNumberChange && (
            <label className="hidden px-2 text-xs font-semibold text-[#5c534c] xl:block">
              Vendedor
              <input
                value={sellerNumber}
                onChange={(event) => onSellerNumberChange(event.target.value.replace(/\D/g, "").slice(0, 10))}
                inputMode="numeric"
                aria-label="Número de vendedor"
                placeholder="N.º"
                className="mt-1 h-12 w-full rounded-2xl border border-[#eadfce] bg-white px-3 text-center text-base text-[#1c1612] outline-none focus:ring-2 focus:ring-[#c23b2e]"
              />
            </label>
          )}
          <p className="hidden px-2 text-sm xl:block">
            <span className="block text-xs text-[#5c534c]">En el mostrador</span>
            <span className="font-semibold">{employee.nombre || "Equipo"}</span>
          </p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-[#eadfce] bg-[#fffaf3] px-4 py-3 lg:hidden">
          <div className="min-w-0">
            <p className="font-display text-2xl leading-none">La Pecosa</p>
            {isEditMode && editingOrderId ? (
              <p className="text-xs text-[#5c534c]">Pedido #{editingOrderId.toString().padStart(4, "0")}</p>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            {isEditMode && onCancelEdit && (
              <Button variant="outline" className="h-12 rounded-2xl" onClick={onCancelEdit}>
                Cancelar
              </Button>
            )}
            <button
              type="button"
              className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#eadfce] bg-white"
              aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </header>
        {menuOpen && <div className="flex flex-col gap-1 border-b border-[#eadfce] bg-[#fffaf3] p-3 lg:hidden">{nav(true)}</div>}
        {accessory ? (
          <div className="flex items-center justify-end border-b border-[#eadfce] bg-[#fffaf3] px-4 py-2">{accessory}</div>
        ) : null}
        <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
      </div>
    </div>
  )
}
