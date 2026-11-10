"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { ArrowLeft, Edit, Settings, Package, Search } from "lucide-react"

interface SettingsSectionProps {
  onBack: () => void
}

interface Product {
  id: number
  nombre: string
  categoria: string
  activo: boolean
}

export function SettingsSection({ onBack }: SettingsSectionProps) {
  const [deliveryCost, setDeliveryCost] = useState("2000")
  const [editingDeliveryCost, setEditingDeliveryCost] = useState(false)
  const [tempDeliveryCost, setTempDeliveryCost] = useState("2000")
  const [loading, setLoading] = useState(true)
  const [products, setProducts] = useState<Product[]>([])
  const [loadingProducts, setLoadingProducts] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [availabilityFilter, setAvailabilityFilter] = useState<"all" | "active" | "inactive">("all")

  useEffect(() => {
    loadSettings()
    loadAllProducts()
  }, [])

  const loadSettings = async () => {
    try {
      const response = await fetch("/api/admin/settings")
      if (response.ok) {
        const settings = await response.json()
        const deliveryCostSetting = settings.find((s: any) => s.clave === "costo_envio")
        if (deliveryCostSetting) {
          setDeliveryCost(deliveryCostSetting.valor)
          setTempDeliveryCost(deliveryCostSetting.valor)
        }
      }
    } catch (error) {
      console.error("[v0] Error loading settings:", error)
    } finally {
      setLoading(false)
    }
  }

  const loadAllProducts = async () => {
    setLoadingProducts(true)
    try {
      const response = await fetch("/api/admin/products/all")
      if (response.ok) {
        const data = await response.json()
        setProducts(data)
      }
    } catch (error) {
      console.error("[v0] Error loading products:", error)
    } finally {
      setLoadingProducts(false)
    }
  }

  const handleSaveDeliveryCost = async () => {
    try {
      console.log("[v0] Saving delivery cost:", tempDeliveryCost, "tipo:", typeof tempDeliveryCost)

      const response = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clave: "costo_envio",
          valor: tempDeliveryCost,
        }),
      })

      const data = await response.json()
      console.log("[v0] Save delivery cost response:", data)

      if (response.ok) {
        setDeliveryCost(tempDeliveryCost)
        setEditingDeliveryCost(false)
        alert("Costo de envío actualizado correctamente")
      } else {
        alert("Error al actualizar el costo de envío")
      }
    } catch (error) {
      console.error("[v0] Error saving delivery cost:", error)
      alert("Error al actualizar el costo de envío")
    }
  }

  const handleToggleProductAvailability = async (productId: number, currentStatus: boolean) => {
    try {
      const response = await fetch(`/api/admin/products/${productId}/availability`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activo: !currentStatus }),
      })

      if (response.ok) {
        // Update local state
        setProducts(products.map((p) => (p.id === productId ? { ...p, activo: !currentStatus } : p)))
      } else {
        alert("Error al actualizar la disponibilidad del producto")
      }
    } catch (error) {
      console.error("[v0] Error toggling product availability:", error)
      alert("Error al actualizar la disponibilidad del producto")
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-lg font-semibold">Cargando configuración...</div>
      </div>
    )
  }

  const filteredProducts = products
    .filter((product) => product.nombre.toLowerCase().includes(searchQuery.toLowerCase()))
    .filter((product) => {
      if (availabilityFilter === "active") return product.activo
      if (availabilityFilter === "inactive") return !product.activo
      return true // "all"
    })

  const productsByCategory = filteredProducts.reduce(
    (acc, product) => {
      const category = product.categoria || "Sin categoría"
      if (!acc[category]) {
        acc[category] = []
      }
      acc[category].push(product)
      return acc
    },
    {} as Record<string, Product[]>,
  )

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-card border-b border-border p-4">
        <div className="w-full flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={onBack}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-3">
            <div className="bg-primary rounded-full p-2">
              <Settings className="h-5 w-5 text-primary-foreground" />
            </div>
            <h1 className="text-xl font-semibold">Configuración del Sistema</h1>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="p-6">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Delivery Cost Card */}
          

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Package className="h-5 w-5" />
                <CardTitle>Disponibilidad de Productos</CardTitle>
              </div>
              <CardDescription>
                Activa o desactiva productos. Los productos desactivados no se mostrarán en el sistema de pedidos.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loadingProducts ? (
                <div className="text-center py-8 text-muted-foreground">Cargando productos...</div>
              ) : (
                <div className="space-y-6">
                  <div className="space-y-2">
                    <Label htmlFor="search-products">Buscar Producto</Label>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="search-products"
                        type="text"
                        placeholder="Buscar por nombre..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-10"
                      />
                    </div>

                    <div className="space-y-2 pt-2">
                      <Label>Filtrar por Disponibilidad</Label>
                      <div className="flex gap-2">
                        <Button
                          variant={availabilityFilter === "all" ? "default" : "outline"}
                          size="sm"
                          onClick={() => setAvailabilityFilter("all")}
                          className="flex-1"
                        >
                          Todos
                        </Button>
                        <Button
                          variant={availabilityFilter === "active" ? "default" : "outline"}
                          size="sm"
                          onClick={() => setAvailabilityFilter("active")}
                          className="flex-1"
                        >
                          Activos
                        </Button>
                        <Button
                          variant={availabilityFilter === "inactive" ? "default" : "outline"}
                          size="sm"
                          onClick={() => setAvailabilityFilter("inactive")}
                          className="flex-1"
                        >
                          Inactivos
                        </Button>
                      </div>
                    </div>

                    <p className="text-sm text-muted-foreground">
                      Mostrando {filteredProducts.length} de {products.length} productos
                    </p>
                  </div>

                  {Object.keys(productsByCategory).length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      No se encontraron productos que coincidan con la búsqueda
                    </div>
                  ) : (
                    Object.entries(productsByCategory).map(([category, categoryProducts]) => (
                      <div key={category} className="space-y-3">
                        <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                          {category}
                        </h3>
                        <div className="space-y-2">
                          {categoryProducts.map((product) => (
                            <div
                              key={product.id}
                              className="flex items-center justify-between p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
                            >
                              <div className="flex items-center gap-3">
                                <span className="font-medium">{product.nombre}</span>
                                <Badge variant={product.activo ? "default" : "secondary"}>
                                  {product.activo ? "Disponible" : "No disponible"}
                                </Badge>
                              </div>
                              <Switch
                                checked={product.activo}
                                onCheckedChange={() => handleToggleProductAvailability(product.id, product.activo)}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}
