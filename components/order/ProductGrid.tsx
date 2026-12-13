"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { ArrowLeft, RefreshCw, Search } from "lucide-react"
import { formatPrice } from "@/lib/utils"
import type { Produto } from "@/lib/database"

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
  } = props

  return (
              <div className="space-y-6">
                <div className="mb-8 space-y-6">
                  <div className="flex items-center justify-between">
                    <div className="flex flex-wrap items-center gap-3">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setShowCustomerForm(true)}
                            className="flex items-center gap-2 bg-transparent"
                          >
                            <ArrowLeft className="h-4 w-4" />
                            Volver a datos del cliente
                          </Button>
                          <h2 className="text-3xl font-bold text-foreground">Seleccionar Productos</h2>
                        </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleManualRefresh}
                      disabled={isRefreshing}
                      className="flex items-center gap-2 bg-transparent"
                    >
                      <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
                      {isRefreshing ? "Actualizando..." : "Actualizar"}
                    </Button>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="flex flex-wrap gap-2 flex-1">
                      {categorias.map((categoria) => (
                        <button
                          key={categoria}
                          onClick={() => setSelectedCategory(categoria)}
                          className={`rounded-xl font-semibold whitespace-nowrap transition-all duration-200 py-[0] px-2 ${
                            selectedCategory === categoria
                              ? "bg-primary text-primary-foreground shadow-lg scale-105"
                              : "bg-card text-foreground border-2 border-border hover:border-primary/50 hover:bg-card/80"
                          }`}
                        >
                          {categoria}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="relative mb-6">
                    <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-muted-foreground h-6 w-6" />
                    <Input
                      type="text"
                      placeholder="Buscar por ID o nombre..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-12 pr-4 py-4 text-lg border-2 border-border rounded-xl focus:border-primary focus:outline-none bg-background"
                    />
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {filteredProducts.map((produto) => (
                      <Card
                        key={produto.id_produto}
                        className="cursor-pointer hover:shadow-xl transition-all duration-200 hover:-translate-y-1 bg-card border-2 border-border hover:border-primary/30 kiosk-button leading-4"
                        onClick={() => addToCart(produto)}
                      >
                        <CardContent className="p-6 flex h-full text-center flex-col px-[0] py-[0]">
                          <div className="w-full h-24 bg-gradient-to-br from-primary/10 to-secondary/10 rounded-xl mb-4 flex items-center justify-center">
                            <span className="text-4xl" role="img" aria-label={produto.nome}>
                              {getProductEmoji(produto)}
                            </span>
                          </div>

                          <h3 className="font-bold text-lg mb-2 text-foreground text-balance leading-tight">
                            {produto.nome}
                          </h3>

                          <div className="mt-auto">
                            {produto.precio_unitario && Number(produto.precio_unitario) > 0 ? (
                              <div className="text-2xl font-bold text-primary">
                                ${formatPrice(produto.precio_unitario)}
                              </div>
                            ) : (
                              <div className="text-lg font-semibold text-muted-foreground">Precio a consultar</div>
                            )}
                            <div className="text-sm text-muted-foreground">
                              por{" "}
                              {produto.tipo_precio === "peso"
                                ? "kg"
                                : produto.tipo_precio === "unidad"
                                  ? "u"
                                  : "porción"}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              </div>
  )
}
