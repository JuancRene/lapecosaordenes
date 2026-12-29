"use client"

import { useState, useEffect } from "react"
import { useParams, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { ArrowLeft, Save, Package, AlertTriangle } from "lucide-react"
import type { Pedido, DetallePedido } from "@/lib/database"
import { useToast } from "@/hooks/use-toast"
import { phoneLabel } from "@/lib/order-ids"
import { formatClientFullName } from "@/lib/client-fields"
import { displayKg, isUnweighedKg } from "@/lib/kg-weight"

export default function OrderEditPage() {
  const params = useParams()
  const router = useRouter()
  const orderId = params.id as string
  const [order, setOrder] = useState<Pedido | null>(null)
  const [orderDetails, setOrderDetails] = useState<DetallePedido[]>([])
  const [editingPrices, setEditingPrices] = useState<{ [key: number]: number }>({})
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    if (orderId) {
      loadOrderData()
    }
  }, [orderId])

  const loadOrderData = async () => {
    try {
      const response = await fetch(`/api/orders/${orderId}`)
      if (!response.ok) throw new Error("Error al cargar el pedido")

      const data = await response.json()
      setOrder(data.order)
      setOrderDetails(data.details)

      const initialPrices: { [key: number]: number } = {}
      data.details.forEach((item: DetallePedido) => {
        const isKgProduct = !item.vendido_por_unidad && item.unidad_venta === "kg"
        if (isKgProduct && !item.precio) {
          initialPrices[item.id_detalle] = 0
        }
      })
      setEditingPrices(initialPrices)
    } catch (error) {
      console.error("Error loading order:", error)
      toast({
        title: "Error",
        description: "Error al cargar el pedido",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handlePriceChange = (detalleId: number, precio: number) => {
    setEditingPrices({ ...editingPrices, [detalleId]: precio })
  }

  const updateItemPrice = async (detalleId: number, precio: number) => {
    try {
      const response = await fetch(`/api/orders/details/${detalleId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ precio }),
      })

      if (!response.ok) throw new Error("Error al actualizar precio")

      return true
    } catch (error) {
      console.error("Error updating price:", error)
      return false
    }
  }

  const handleSaveAll = async () => {
    setIsSaving(true)
    let hasErrors = false

    try {
      // Update all pending prices
      for (const [detalleId, precio] of Object.entries(editingPrices)) {
        if (precio > 0) {
          const success = await updateItemPrice(Number(detalleId), precio)
          if (!success) {
            hasErrors = true
          }
        }
      }

      if (!hasErrors) {
        // Update order status to completed if all prices are set
        const allPricesSet = orderDetails.every((item) => item.precio || editingPrices[item.id_detalle] > 0)

        if (allPricesSet) {
          await fetch(`/api/orders/${orderId}`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ estado: "Completado" }),
          })
        }

        toast({
          title: "Precios actualizados",
          description: "Todos los precios han sido guardados exitosamente",
        })

        // Reload data
        await loadOrderData()
      } else {
        toast({
          title: "Error parcial",
          description: "Algunos precios no pudieron ser actualizados",
          variant: "destructive",
        })
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Error al guardar los precios",
        variant: "destructive",
      })
    } finally {
      setIsSaving(false)
    }
  }

  const formatTime = (dateString: string) => {
    if (!dateString) return ""
    const date = new Date(dateString)

    // Convertir de UTC a Argentina (UTC-3) manualmente
    let hours = date.getUTCHours() - 3
    if (hours < 0) hours += 24
    const minutes = date.getUTCMinutes()
    const day = date.getUTCDate().toString().padStart(2, "0")
    const month = (date.getUTCMonth() + 1).toString().padStart(2, "0")
    const year = date.getUTCFullYear()

    return `${day}/${month}/${year}, ${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`
  }

  const pendingItems = orderDetails.filter(
    (item) => !item.vendido_por_unidad && item.unidad_venta === "kg" && !item.precio,
  )

  const hasValidPrices = pendingItems.every((item) => editingPrices[item.id_detalle] > 0)

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-2"></div>
          <p>Cargando pedido...</p>
        </div>
      </div>
    )
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center space-y-4">
          <p className="text-destructive">Pedido no encontrado</p>
          <Button onClick={() => router.back()}>
            <ArrowLeft className="h-5 w-5" />
            Volver
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-card border-b border-border p-4">
        <div className="flex items-center justify-between max-w-4xl mx-auto">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => router.back()}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-xl font-semibold">Editar Pedido #{order.id_pedido.toString().padStart(4, "0")}</h1>
              <p className="text-sm text-muted-foreground">
                {formatClientFullName(order.nombre_cliente, order.apellido_cliente)} • {formatTime(order.hora_creacion)}
              </p>
            </div>
          </div>

          {pendingItems.length > 0 && (
            <Button onClick={handleSaveAll} disabled={!hasValidPrices || isSaving} className="gap-2">
              <Save className="h-4 w-4" />
              {isSaving ? "Guardando..." : "Guardar Precios"}
            </Button>
          )}
        </div>
      </header>

      <main className="p-6 max-w-4xl mx-auto space-y-6">
        {/* Order Info */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              Información del Pedido
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div>
                <p>
                  <span className="font-medium">Cliente:</span> {formatClientFullName(order.nombre_cliente, order.apellido_cliente)}
                </p>
                <p>
                  <span className="font-medium">Teléfono:</span> {phoneLabel(order.telefono_cliente)}
                </p>
                {order.direccion_cliente && (
                  <p>
                    <span className="font-medium">Dirección:</span> {order.direccion_cliente}
                  </p>
                )}
              </div>
              <div>
                <p>
                  <span className="font-medium">Empleado:</span> {order.empleado_nombre}
                </p>
                <p>
                  <span className="font-medium">Estado:</span> {order.estado}
                </p>
                <p>
                  <span className="font-medium">Total actual:</span>{" "}
                  {orderDetails.some((item) => isUnweighedKg(item)) ? "Pendiente" : `$${(order.total || 0).toFixed(2)}`}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Pending Items */}
        {pendingItems.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
                Productos Pendientes de Precio ({pendingItems.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {pendingItems.map((item) => (
                <div key={item.id_detalle} className="bg-amber-50 border border-amber-200 p-4 rounded-lg">
                  <div className="flex justify-between items-start gap-4">
                    <div className="flex-1">
                      <h4 className="font-medium">{item.producto_nombre}</h4>
                      <p className="text-sm text-muted-foreground">
                        Cantidad: {isUnweighedKg(item) ? displayKg(item) : item.cantidad}
                        {item.vendido_por_unidad || item.unidad_venta === "unidad" ? " unidad" : " kg"}
                      </p>
                      {isUnweighedKg(item) && <p className="text-xs text-muted-foreground">A pesar</p>}
                      {item.observaciones && (
                        <p className="text-sm text-muted-foreground">Observaciones: {item.observaciones}</p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`precio-${item.id_detalle}`} className="text-sm">
                        Precio por kg
                      </Label>
                      <Input
                        id={`precio-${item.id_detalle}`}
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={editingPrices[item.id_detalle] || ""}
                        onChange={(e) => handlePriceChange(item.id_detalle, Number.parseFloat(e.target.value) || 0)}
                        className="w-32"
                      />
                      {editingPrices[item.id_detalle] > 0 && (
                        <p className="text-sm font-medium text-primary">
                          Subtotal: ${((editingPrices[item.id_detalle] || 0) * (item.cantidad || 0)).toFixed(2)}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="text-center py-8">
              <div className="text-green-600 mb-2">
                <Package className="h-12 w-12 mx-auto" />
              </div>
              <h3 className="font-semibold text-lg mb-2">Pedido Completo</h3>
              <p className="text-muted-foreground">Todos los productos tienen precios definidos</p>
            </CardContent>
          </Card>
        )}

        {/* All Items */}
        <Card>
          <CardHeader>
            <CardTitle>Todos los Productos</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {orderDetails.map((item) => (
                <div key={item.id_detalle} className="flex justify-between items-center p-3 bg-muted/50 rounded-lg">
                  <div>
                    <h4 className="font-medium">{item.producto_nombre}</h4>
                    <p className="text-sm text-muted-foreground">
                      Cantidad: {isUnweighedKg(item) || (item.unidad_venta === "kg" && !item.vendido_por_unidad) ? displayKg(item) : item.cantidad}
                      {item.vendido_por_unidad || item.unidad_venta === "unidad" ? " unidad" : " kg"}
                    </p>
                    {isUnweighedKg(item) && <p className="text-xs text-muted-foreground">A pesar</p>}
                    {item.observaciones && <p className="text-sm text-muted-foreground">Obs: {item.observaciones}</p>}
                  </div>
                  <div className="text-right">
                    {isUnweighedKg(item) || (!item.vendido_por_unidad && item.unidad_venta === "kg" && !item.precio) ? (
                      <Badge variant="secondary" className="bg-amber-100 text-amber-800">
                        Pendiente
                      </Badge>
                    ) : (
                      <div className="text-sm">
                        <p>
                          ${(item.precio || 0).toFixed(2)} × {item.unidad_venta === "kg" && !item.vendido_por_unidad ? displayKg(item) : item.cantidad}
                        </p>
                        <p className="font-bold text-primary">${(item.subtotal || 0).toFixed(2)}</p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <Separator className="my-4" />

            <div className="flex justify-between items-center text-lg font-bold">
              <span>Total:</span>
              <span className="text-primary">
                {orderDetails.some((item) => isUnweighedKg(item)) ? "Pendiente" : `$${(order.total || 0).toFixed(2)}`}
              </span>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
