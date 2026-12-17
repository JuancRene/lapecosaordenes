"use client"

import { useState, useEffect, useMemo } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Search, Package } from "lucide-react"
import { formatPrice } from "@/lib/utils"
import type { Produto } from "@/lib/database"

interface ProductsViewPanelProps {
  onBack: () => void
  onProductClick: (product: Produto) => void
  onBarcodeScanner?: () => void
}

export function ProductsViewPanel({ onBack, onProductClick, onBarcodeScanner }: ProductsViewPanelProps) {
  const [products, setProducts] = useState<Produto[]>([])
  const [categorias, setCategorias] = useState<string[]>([])
  const [selectedCategory, setSelectedCategory] = useState<string>("Todos")
  const [searchTerm, setSearchTerm] = useState("")
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadData()

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "products_updated") {
        loadData()
      }
    }

    const handleProductsUpdated = () => {
      loadData()
    }

    const handleFocus = () => {
      loadData()
    }

    window.addEventListener("storage", handleStorageChange)
    window.addEventListener("productsUpdated", handleProductsUpdated)
    window.addEventListener("focus", handleFocus)

    const pollInterval = setInterval(() => {
      loadData()
    }, 30000)

    return () => {
      window.removeEventListener("storage", handleStorageChange)
      window.removeEventListener("productsUpdated", handleProductsUpdated)
      window.removeEventListener("focus", handleFocus)
      clearInterval(pollInterval)
    }
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      const [productosResponse, categoriasResponse] = await Promise.all([
        fetch("/api/products", {
          cache: "no-store",
          headers: {
            "Cache-Control": "no-cache",
          },
        }),
        fetch("/api/categories", {
          cache: "no-store",
          headers: {
            "Cache-Control": "no-cache",
          },
        }),
      ])

      if (!productosResponse.ok || !categoriasResponse.ok) {
        throw new Error("Error al cargar los datos")
      }

      const [productosData, categoriasData] = await Promise.all([productosResponse.json(), categoriasResponse.json()])

      setProducts(productosData)
      setCategorias(["Todos", ...categoriasData])
    } catch (error) {
      console.error("Error loading data:", error)
    } finally {
      setLoading(false)
    }
  }

  const filteredProducts = useMemo(() => {
    return products.filter((produto) => {
      const matchesCategory = selectedCategory === "Todos" || produto.categoria === selectedCategory
      const matchesSearch =
        (produto.nome || "").toLowerCase().includes((searchTerm || "").toLowerCase()) ||
        (produto.id_produto?.toString() || "").includes(searchTerm || "")
      const isNotEnvioProduct = produto.id_produto !== 999
      return matchesCategory && matchesSearch && isNotEnvioProduct
    })
  }, [products, selectedCategory, searchTerm])

  const getProductEmoji = (produto: Produto) => {
    const name = produto.nome?.toLowerCase() || ""
    const category = produto.categoria?.toLowerCase() || ""

    const categories = {
      carnes: "🥩",
      pollo: "🍗",
      empanadas: "🥟",
      achuras: "🫀",
      milanesas: "🍖",
      tartas: "🍕",
      ensaladas: "🥗",
      guarniciones: "🍟",
      panaderia: "🥖",
      bebidas: "🥤",
      postres: "🍰",
      pastas: "🍝",
      sandwiches: "🥪",
    }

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

    if (name.includes("pollo") || name.includes("gallina") || category.includes("pollo")) {
      return categories.pollo
    }

    if (name.includes("empanada") || category.includes("empanada")) {
      return categories.empanadas
    }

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

    if (name.includes("milanesa") || category.includes("milanesa")) {
      return categories.milanesas
    }

    if (
      name.includes("tarta") ||
      name.includes("pizza") ||
      name.includes("fugazza") ||
      category.includes("tarta") ||
      category.includes("pizza")
    ) {
      return categories.tartas
    }

    if (name.includes("ensalada") || category.includes("ensalada")) {
      return categories.ensaladas
    }

    if (
      name.includes("papa") ||
      name.includes("pure") ||
      name.includes("frita") ||
      name.includes("batata") ||
      category.includes("guarnicion")
    ) {
      return categories.guarniciones
    }

    if (name.includes("pan") || name.includes("factura") || category.includes("panaderia")) {
      return categories.panaderia
    }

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

    if (
      name.includes("flan") ||
      name.includes("postre") ||
      name.includes("helado") ||
      name.includes("torta") ||
      category.includes("postre")
    ) {
      return categories.postres
    }

    if (
      name.includes("pasta") ||
      name.includes("ñoqui") ||
      name.includes("raviole") ||
      name.includes("canelone") ||
      category.includes("pasta")
    ) {
      return categories.pastas
    }

    if (
      name.includes("sanguche") ||
      name.includes("sandwich") ||
      name.includes("tostado") ||
      name.includes("pancho") ||
      category.includes("sandwich")
    ) {
      return categories.sandwiches
    }

    return "🍽️"
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Main Content */}
      <main className="p-6 max-w-7xl mx-auto">
        <div className="space-y-6">
          <div className="flex items-center justify-between mb-6 gap-4">
            <h1 className="text-3xl font-bold">Seleccionar Productos</h1>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-muted-foreground h-5 w-5" />
            <Input
              type="text"
              placeholder="Buscar por ID o nombre..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-12 h-14 text-lg"
            />
          </div>

          {/* Category Filter */}
          <div className="flex gap-2 overflow-x-auto pb-2">
            {categorias.map((categoria) => (
              <Button
                key={categoria}
                variant={selectedCategory === categoria ? "default" : "outline"}
                onClick={() => setSelectedCategory(categoria)}
                className="whitespace-nowrap"
              >
                {categoria}
              </Button>
            ))}
          </div>

          {/* Products Grid */}
          {loading ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
              <p className="text-muted-foreground mt-4">Cargando productos...</p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="text-center py-12">
              <Package className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
              <p className="text-lg text-muted-foreground">No se encontraron productos</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {filteredProducts.map((produto) => (
                <Card
                  key={produto.id_produto}
                  className="hover:shadow-lg transition-shadow cursor-pointer"
                  onClick={() => {
                    if (onProductClick) {
                      onProductClick(produto)
                    }
                  }}
                >
                  <CardHeader className="pb-3">
                    <div className="w-full h-20 bg-gradient-to-br from-primary/10 to-secondary/10 rounded-lg mb-3 flex items-center justify-center">
                      <span className="text-4xl" role="img" aria-label={produto.nome}>
                        {getProductEmoji(produto)}
                      </span>
                    </div>
                    <CardTitle className="text-base text-center text-balance leading-tight">{produto.nome}</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="text-center space-y-1">
                      {produto.categoria && (
                        <div className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded-full inline-block">
                          {produto.categoria}
                        </div>
                      )}
                      <div className="text-2xl font-bold text-primary">
                        ${formatPrice(produto.precio_unitario || 0)}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        por {produto.tipo_precio === "peso" ? "kg" : produto.tipo_precio === "unidad" ? "u" : "porción"}
                      </div>
                      {!produto.activo && <div className="text-xs text-destructive font-semibold">No disponible</div>}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
