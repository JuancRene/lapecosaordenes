"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { ArrowLeft, Edit, Globe, Settings, Package, Search } from "lucide-react"
import { defaultOnlineHours, parseOnlineHours, serviceYear, shiftLabel, type OnlineDay, type ShiftId } from "@/lib/online-hours"

interface SettingsSectionProps {
  onBack: () => void
}

interface Product {
  id: number
  nombre: string
  categoria: string
  activo: boolean
  disponible_online?: boolean
}

export function SettingsSection({ onBack }: SettingsSectionProps) {
  const [deliveryCost, setDeliveryCost] = useState("2000")
  const [tempDeliveryCost, setTempDeliveryCost] = useState("2000")
  const [onlineEnabled, setOnlineEnabled] = useState(false)
  const [hours, setHours] = useState<OnlineDay[]>(() => defaultOnlineHours(serviceYear()))
  const [savingOnline, setSavingOnline] = useState(false)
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
        const deliveryCostSetting = settings.find((s: { clave: string; valor: string }) => s.clave === "costo_envio")
        if (deliveryCostSetting) {
          setDeliveryCost(deliveryCostSetting.valor)
          setTempDeliveryCost(deliveryCostSetting.valor)
        }
        const onlineSetting = settings.find((s: { clave: string; valor: string }) => s.clave === "pedidos_online")
        setOnlineEnabled(onlineSetting?.valor === "true")
        const hoursSetting = settings.find((s: { clave: string; valor: string }) => s.clave === "horarios_online")
        const parsed = parseOnlineHours(hoursSetting?.valor, serviceYear())
        if (parsed.ok) setHours(parsed.hours)
      }
    } catch (error) {
      console.error("Error loading settings:", error)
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
      console.error("Error loading products:", error)
    } finally {
      setLoadingProducts(false)
    }
  }

  const saveSetting = async (clave: string, valor: unknown) => {
    const response = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clave, valor }),
    })
    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      throw new Error(data.error || "No se pudo guardar")
    }
  }

  const handleSaveOnline = async () => {
    setSavingOnline(true)
    try {
      await saveSetting("pedidos_online", onlineEnabled ? "true" : "false")
      await saveSetting("horarios_online", hours)
      await saveSetting("costo_envio", tempDeliveryCost)
      setDeliveryCost(tempDeliveryCost)
      alert("Pedidos online guardados")
    } catch (error) {
      alert(error instanceof Error ? error.message : "No se pudo guardar la configuración online")
    } finally {
      setSavingOnline(false)
    }
  }

  const updateShift = (fecha: string, shiftId: ShiftId, patch: Partial<OnlineDay["turnos"][number]>) => {
    setHours((current) =>
      current.map((day) =>
        day.fecha !== fecha
          ? day
          : {
              ...day,
              turnos: day.turnos.map((turno) => (turno.id === shiftId ? { ...turno, ...patch } : turno)),
            },
      ),
    )
  }

  const handleToggleOnlineProduct = async (productId: number, currentStatus: boolean) => {
    try {
      const response = await fetch(`/api/admin/products/${productId}/availability`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ disponible_online: !currentStatus }),
      })
      if (response.ok) {
        setProducts(products.map((product) => (product.id === productId ? { ...product, disponible_online: !currentStatus } : product)))
      } else {
        alert("No se pudo actualizar el producto en la web")
      }
    } catch (error) {
      console.error("Error toggling online product:", error)
      alert("No se pudo actualizar el producto en la web")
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
      console.error("Error toggling product availability:", error)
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
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Globe className="h-5 w-5" />
                <CardTitle>Pedidos online</CardTitle>
              </div>
              <CardDescription>
                El cliente pide solo desde /pedir. El pedido entra como pendiente de confirmar y alguien del local lo acepta o lo rechaza.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
                <div>
                  <p className="font-medium">Aceptar pedidos online</p>
                  <p className="text-sm text-muted-foreground">Si lo apagás, el menú se puede ver pero no se pueden enviar pedidos.</p>
                </div>
                <Switch checked={onlineEnabled} onCheckedChange={setOnlineEnabled} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="costo-envio-online">Costo de envío</Label>
                <Input
                  id="costo-envio-online"
                  inputMode="decimal"
                  value={tempDeliveryCost}
                  onChange={(event) => setTempDeliveryCost(event.target.value)}
                />
                <p className="text-sm text-muted-foreground">Hoy está en ${deliveryCost}. El cliente no puede cambiar este número.</p>
              </div>

              <div className="space-y-4">
                <p className="font-medium">Horarios de diciembre {serviceYear()}</p>
                {hours.map((day) => (
                  <div key={day.fecha} className="rounded-lg border p-4 space-y-3">
                    <p className="font-medium">{day.fecha.slice(8, 10)}/12</p>
                    {day.turnos.map((turno) => (
                      <div key={turno.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-3">
                          <Switch
                            checked={turno.activo}
                            onCheckedChange={(checked) => updateShift(day.fecha, turno.id, { activo: checked })}
                          />
                          <span>{shiftLabel(turno.id)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Input
                            type="time"
                            aria-label={`${shiftLabel(turno.id)} desde`}
                            value={turno.desde}
                            onChange={(event) => updateShift(day.fecha, turno.id, { desde: event.target.value })}
                            className="w-32"
                          />
                          <span className="text-muted-foreground">a</span>
                          <Input
                            type="time"
                            aria-label={`${shiftLabel(turno.id)} hasta`}
                            value={turno.hasta}
                            onChange={(event) => updateShift(day.fecha, turno.id, { hasta: event.target.value })}
                            className="w-32"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>

              <Button onClick={handleSaveOnline} disabled={savingOnline}>
                {savingOnline ? "Guardando..." : "Guardar pedidos online"}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Package className="h-5 w-5" />
                <CardTitle>Disponibilidad de Productos</CardTitle>
              </div>
              <CardDescription>
                Local: se vende en el mostrador. Web: aparece en el menú de /pedir. Las dos cosas son independientes.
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
                              <div className="flex items-center gap-4">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs text-muted-foreground">Local</span>
                                  <Switch
                                    checked={product.activo}
                                    onCheckedChange={() => handleToggleProductAvailability(product.id, product.activo)}
                                    aria-label={`Disponible en el local: ${product.nombre}`}
                                  />
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs text-muted-foreground">Web</span>
                                  <Switch
                                    checked={Boolean(product.disponible_online)}
                                    onCheckedChange={() => handleToggleOnlineProduct(product.id, Boolean(product.disponible_online))}
                                    aria-label={`Disponible en la web: ${product.nombre}`}
                                  />
                                </div>
                              </div>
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
