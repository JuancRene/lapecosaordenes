"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { ArrowLeft, RefreshCw, Search } from "lucide-react"
import { formatPrice } from "@/lib/utils"
import type { Produto } from "@/lib/database"
import type { CustomerData } from "@/components/order/types"
import { createLocalDate } from "@/components/order/pickup-dates"

  const getProductEmoji = (produto: Produto) => {
    const name = produto.nome?.toLowerCase() || ""
    const category = produto.categoria?.toLowerCase() || ""

    // Define categories for Argentine rotisserie
    const categories = {
      carnes: "🥩", // All beef cuts (vacío, bife, asado, costilla, etc.)
      pollo: "🍗", // All chicken products
      empanadas: "🥟", // All empanadas
      achuras: "🫀", // Organ meats (morcilla, chinchulin, riñón, etc.)
      milanesas: "🍖", // Breaded cutlets
      tartas: "🍕", // Pies and pizzas
      ensaladas: "🥗", // Salads
      guarniciones: "🍟", // Side dishes (papas, pure, etc.)
      panaderia: "🥖", // Bread products
      bebidas: "🥤", // Beverages
      postres: "🍰", // Desserts
      pastas: "🍝", // Pasta dishes
      sandwiches: "🥪", // Sandwiches and similar
    }

    // Carnes (Beef) - All beef cuts get the same emoji
    if (
      name.includes("vacío") ||
      name.includes("bife") ||
      name.includes("costilla") ||
      name.includes("asado") ||
      name.includes("carne") ||
      name.includes("matambre") ||
      name.includes("entraña") ||
      name.includes("ojo de bife") ||
      category.includes("carne")
    ) {
      return categories.carnes
    }

    // Pollo (Chicken)
    if (name.includes("pollo") || name.includes("gallina") || category.includes("pollo")) {
      return categories.pollo
    }

    // Empanadas - All empanadas get the same emoji regardless of filling
    if (name.includes("empanada") || category.includes("empanada")) {
      return categories.empanadas
    }

    // Achuras (Organ meats)
    if (
      name.includes("morcilla") ||
      name.includes("chinchulin") ||
      name.includes("riñón") ||
      name.includes("molleja") ||
      name.includes("corazón") ||
      category.includes("achura")
    ) {
      return categories.achuras
    }

    // Milanesas
    if (name.includes("milanesa") || category.includes("milanesa")) {
      return categories.milanesas
    }

    // Tartas y Pizzas
    if (
      name.includes("tarta") ||
      name.includes("pizza") ||
      name.includes("fugazza") ||
      category.includes("tarta") ||
      category.includes("pizza")
    ) {
      return categories.tartas
    }

    // Ensaladas
    if (name.includes("ensalada") || category.includes("ensalada")) {
      return categories.ensaladas
    }

    // Guarniciones (Side dishes)
    if (
      name.includes("papa") ||
      name.includes("pure") ||
      name.includes("frita") ||
      name.includes("batata") ||
      category.includes("guarnicion")
    ) {
      return categories.guarniciones
    }

    // Panadería
    if (name.includes("pan") || name.includes("factura") || category.includes("panaderia")) {
      return categories.panaderia
    }

    // Bebidas
    if (
      name.includes("gaseosa") ||
      name.includes("agua") ||
      name.includes("jugo") ||
      name.includes("cerveza") ||
      name.includes("vino") ||
      category.includes("bebida")
    ) {
      return categories.bebidas
    }

    // Postres
    if (
      name.includes("flan") ||
      name.includes("postre") ||
      name.includes("helado") ||
      name.includes("torta") ||
      category.includes("postre")
    ) {
      return categories.postres
    }

    // Pastas
    if (
      name.includes("pasta") ||
      name.includes("ñoqui") ||
      name.includes("raviole") ||
      name.includes("canelone") ||
      category.includes("pasta")
    ) {
      return categories.pastas
    }

    // Sandwiches
    if (
      name.includes("sanguche") ||
      name.includes("sandwich") ||
      name.includes("tostado") ||
      name.includes("pancho") ||
      category.includes("sandwich")
    ) {
      return categories.sandwiches
    }

    // Default emoji for unclassified products
    return "🍽️"
  }

function scheduleLabel(customer: CustomerData) {
  const raw = customer.tipoEntrega === "envio" ? customer.fechaEnvio : customer.fechaRetiro
  if (!raw) return customer.tipoEntrega === "envio" ? "Envío" : "Retiro"
  const date = createLocalDate(raw)
  const day = date.getDate()
  const shift = date.getHours() < 14 ? "mañana" : "tarde"
  return `${customer.tipoEntrega === "envio" ? "Envío" : "Retiro"} ${day}/12 · ${shift}`
}

export function ProductGrid(props: {
  categorias: string[]
  selectedCategory: string
  setSelectedCategory: (value: string) => void
  handleManualRefresh: () => void
  isRefreshing: boolean
  searchTerm: string
  setSearchTerm: (value: string) => void
  filteredProducts: Produto[]
  addToCart: (produto: Produto) => void
  setShowCustomerForm: (value: boolean) => void
  customer: CustomerData | null
}) {
  const {
    categorias,
    selectedCategory,
    setSelectedCategory,
    handleManualRefresh,
    isRefreshing,
    searchTerm,
    setSearchTerm,
    filteredProducts,
    addToCart,
    setShowCustomerForm,
    customer,
  } = props

  return (
    <div className="space-y-4">
      {customer && (
        <button
          type="button"
          onClick={() => setShowCustomerForm(true)}
          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border bg-card px-4 py-2 text-left"
        >
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-foreground">
              {[customer.apellido, customer.nombre].filter(Boolean).join(", ") || "Cliente"}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {customer.telefono || "Sin teléfono"} · {scheduleLabel(customer)}
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary">
            <ArrowLeft className="h-4 w-4" />
            Editar
          </span>
        </button>
      )}

      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl xl:text-4xl">Productos</h2>
          <p className="text-sm text-muted-foreground">Tocá una tarjeta para sumarla al pedido.</p>
        </div>
        <Button
          variant="outline"
          onClick={handleManualRefresh}
          disabled={isRefreshing}
          className="h-11 bg-transparent px-4 text-sm"
        >
          <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
          {isRefreshing ? "Actualizando..." : "Actualizar"}
        </Button>
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {categorias.map((categoria) => (
          <button
            key={categoria}
            type="button"
            onClick={() => setSelectedCategory(categoria)}
            className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${
              selectedCategory === categoria
                ? "bg-primary text-primary-foreground shadow"
                : "border-2 border-border bg-card text-foreground"
            }`}
          >
            {categoria}
          </button>
        ))}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="text"
          placeholder="Buscar por ID o nombre..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="h-12 w-full rounded-xl border-2 border-border bg-background pl-12 pr-4 text-base focus:border-primary"
        />
      </div>

      {filteredProducts.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card px-6 py-16 text-center">
          <p className="text-lg font-semibold text-foreground">No hay productos con esa búsqueda</p>
          <p className="mt-1 text-sm text-muted-foreground">Probá otra categoría o borrá el texto del buscador.</p>
        </div>
      ) : (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
        {filteredProducts.map((produto) => (
          <Card
            key={produto.id_produto}
            className="cursor-pointer border bg-card shadow-sm transition active:scale-[0.99] hover:border-primary/50 hover:shadow-md"
            onClick={() => addToCart(produto)}
          >
            <CardContent className="flex min-h-44 flex-col p-4 text-left xl:min-h-48 xl:p-5">
              <span className="mb-3 text-4xl" role="img" aria-hidden="true">
                {getProductEmoji(produto)}
              </span>
              <h3 className="text-base font-bold leading-snug text-foreground xl:text-lg">{produto.nome}</h3>
              <div className="mt-auto pt-3">
                {produto.precio_unitario && Number(produto.precio_unitario) > 0 ? (
                  <div className="text-xl font-bold text-primary">${formatPrice(produto.precio_unitario)}</div>
                ) : (
                  <div className="text-sm font-semibold text-muted-foreground">Precio a consultar</div>
                )}
                <div className="text-xs text-muted-foreground">
                  {produto.tipo_precio === "peso" || produto.tipo_precio === "kilo"
                    ? "por kg"
                    : produto.tipo_precio === "porcion"
                      ? "por porción"
                      : "por unidad"}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      )}
    </div>
  )
}
