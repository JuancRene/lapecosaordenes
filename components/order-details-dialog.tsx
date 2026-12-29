"use client"

import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { User, Phone, MapPin, Package, Calendar, Truck, PhoneCall } from "lucide-react"
import type { Pedido, DetallePedido } from "@/lib/database"
import { useToast } from "@/hooks/use-toast"
import { formatArgentinaDateTime } from "@/lib/date-utils"
import { phoneLabel } from "@/lib/order-ids"
import { formatClientLabel } from "@/lib/client-fields"
import { displayKg, isUnweighedKg } from "@/lib/kg-weight"

interface OrderDetailsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  order: Pedido
  onStatusUpdate: (orderId: number, status: string) => void
}

export function OrderDetailsDialog({ open, onOpenChange, order, onStatusUpdate }: OrderDetailsDialogProps) {
  const [orderDetails, setOrderDetails] = useState<DetallePedido[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [editingPrices, setEditingPrices] = useState<{ [key: number]: number }>({})
  const { toast } = useToast()

  useEffect(() => {
    if (order) {
      console.log("[v0] OrderDetailsDialog - Full order object:", JSON.stringify(order, null, 2))
      console.log("[v0] OrderDetailsDialog - tipo_pedido:", order.tipo_pedido)
      console.log("[v0] OrderDetailsDialog - cliente_direccion:", order.cliente_direccion)
      console.log("[v0] OrderDetailsDialog - cliente_calle:", order.cliente_calle)
      console.log("[v0] OrderDetailsDialog - cliente_numero_calle:", order.cliente_numero_calle)
    }
  }, [order])

  useEffect(() => {
    if (open && order) {
      loadOrderDetails()
    }
  }, [open, order])

  const loadOrderDetails = async () => {
    setIsLoading(true)
    try {
      const response = await fetch(`/api/orders/details/${order.id_pedido}`)
      if (!response.ok) throw new Error("Error al cargar detalles")

      const data = await response.json()
      setOrderDetails(data.details || [])
    } catch (error) {
      console.error("[v0] Error loading order details:", error)
      toast({
        title: "Error",
        description: "Error al cargar los detalles del pedido",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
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

      await loadOrderDetails()
      toast({
        title: "Precio actualizado",
        description: "El precio del producto ha sido actualizado",
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Error al actualizar el precio",
        variant: "destructive",
      })
    }
  }

  const handlePriceChange = (detalleId: number, precio: number) => {
    setEditingPrices({ ...editingPrices, [detalleId]: precio })
  }

  const handlePriceSubmit = (detalleId: number) => {
    const precio = editingPrices[detalleId]
    if (precio && precio > 0) {
      updateItemPrice(detalleId, precio)
      setEditingPrices({ ...editingPrices, [detalleId]: 0 })
    }
  }

  const formatTime = (dateString: string) => {
    return formatArgentinaDateTime(dateString)
  }

  const formatPickupTime = (dateString: string | undefined) => {
    return formatArgentinaDateTime(dateString)
  }

  const getTotal = () => {
    const hasPending = orderDetails.some((item) => {
      const isKgProduct = !item.vendido_por_unidad && item.unidad_venta === "kg"
      const hasNoValidPrice = !item.precio || item.precio === null || Number(item.precio) === 0
      const hasNoValidSubtotal = !item.subtotal || item.subtotal === null || isNaN(Number(item.subtotal))

      // Un kg sin pesar (peso_real vacío o <= 0) deja el total pendiente
      return isUnweighedKg(item) || (isKgProduct && (hasNoValidPrice || hasNoValidSubtotal))
    })

    // If order is not completed and has pending prices, return null to show "Pendiente"
    if (order.estado !== "completado" && hasPending) {
      return null
    }

    const productsTotal = orderDetails.reduce((total, item) => {
      const subtotal = Number(item.subtotal || 0)
      return total + (isNaN(subtotal) ? 0 : subtotal)
    }, 0)

    const shippingCost = order.tipo_pedido === "envio" ? Number(order.costo_envio || 0) : 0

    return productsTotal + shippingCost
  }

  const totalValue = getTotal()
  const shouldShowPendingPrice = totalValue === null

  const formatPrice = (price: number) => {
    return price.toLocaleString("es-AR", { style: "currency", currency: "ARS" })
  }

  const getFullCustomerName = () => {
    return formatClientLabel(order.nombre_cliente, order.apellido_cliente)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Pedido #{order.id_pedido.toString().padStart(4, "0")}
          </DialogTitle>
          <DialogDescription>Detalles completos del pedido</DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Order Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">{getFullCustomerName()}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-muted-foreground" />
                <span>{phoneLabel(order.telefono_cliente)}</span>
              </div>
              {order.tipo_pedido === "envio" && (order.cliente_direccion || order.cliente_calle) && (
                <div className="flex items-start gap-2">
                  <MapPin className="h-4 w-4 text-muted-foreground flex-shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <div className="font-medium">Dirección de envío:</div>
                    <div className="text-muted-foreground">
                      {order.cliente_direccion ||
                        [
                          order.cliente_calle,
                          order.cliente_numero_calle,
                          order.cliente_piso,
                          order.cliente_departamento,
                        ]
                          .filter(Boolean)
                          .join(" ")}
                    </div>
                  </div>
                </div>
              )}
              {order.tomado_por_telefono && (
                <div className="flex items-center gap-2">
                  <PhoneCall className="h-4 w-4 text-muted-foreground" />
                  <Badge variant="secondary" className="text-xs">
                    Tomado por teléfono
                  </Badge>
                </div>
              )}
            </div>
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">
                  {order.tipo_pedido === "envio"
                    ? "Envío"
                    : order.tipo_pedido === "retiro"
                      ? "Retiro"
                      : "No especificado"}
                </span>
              </div>
              {order.fecha_retiro && (
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <div className="flex flex-col">
                    <span className="text-xs text-muted-foreground">
                      {order.tipo_pedido === "envio" ? "Fecha y hora de envío:" : "Fecha de retiro:"}
                    </span>
                    <span className="text-sm font-medium">{formatPickupTime(order.fecha_retiro)}</span>
                  </div>
                </div>
              )}
              {order.fecha_envio && (
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <div className="flex flex-col">
                    <span className="text-xs text-muted-foreground">Fecha y hora de envío:</span>
                    <span className="text-sm font-medium">{formatPickupTime(order.fecha_envio)}</span>
                  </div>
                </div>
              )}
              <div>
                <span className="text-sm text-muted-foreground">Empleado: </span>
                <span className="font-medium">{order.empleado_nombre}</span>
              </div>
              <div>
                <span className="text-sm text-muted-foreground">Estado: </span>
                <Badge variant="outline">{order.estado}</Badge>
              </div>
            </div>
          </div>

          <Separator />

          {/* Order Items */}
          <div className="space-y-4">
            <h3 className="font-semibold">Productos</h3>
            {isLoading ? (
              <div className="text-center py-4">Cargando detalles...</div>
            ) : (
              <div className="space-y-3">
                {orderDetails.map((item) => {
                  const hasValidPrice = item.precio != null && !isNaN(Number(item.precio)) && Number(item.precio) > 0
                  const hasValidSubtotal = item.subtotal != null && !isNaN(Number(item.subtotal))
                  const isKgProduct = !item.vendido_por_unidad && item.unidad_venta === "kg"
                  const unweighedKg = isUnweighedKg(item)
                  const kgToShow = isKgProduct ? displayKg(item) : Number(item.cantidad || 0)
                  const isPendingPrice =
                    unweighedKg || (isKgProduct && (!hasValidPrice || !hasValidSubtotal))

                  return (
                    <div key={item.id_detalle} className="bg-muted/50 p-4 rounded-lg">
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <h4 className="font-medium">{item.producto_nombre}</h4>
                          <p className="text-sm text-muted-foreground">
                            Cantidad:{" "}
                            {item.vendido_por_unidad || item.unidad_venta === "unidad"
                              ? `${Math.round(Number(item.cantidad || 0))} unidad`
                              : `${kgToShow.toFixed(3)} kg`}
                          </p>
                          {unweighedKg && (
                            <p className="text-xs text-muted-foreground">A pesar</p>
                          )}
                          {item.observaciones && (
                            <p className="text-sm text-muted-foreground">Observaciones: {item.observaciones}</p>
                          )}
                        </div>
                        <div className="text-right">
                          {unweighedKg || (order.estado !== "completado" && isPendingPrice) ? (
                            <div className="space-y-2">
                              <Badge variant="secondary" className="bg-amber-100 text-amber-800">
                                Pendiente
                              </Badge>
                            </div>
                          ) : (
                            <div>
                              {hasValidPrice && (
                                <p className="text-sm text-muted-foreground">
                                  {formatPrice(Number(item.precio))} ×{" "}
                                  {item.vendido_por_unidad || item.unidad_venta === "unidad"
                                    ? Math.round(Number(item.cantidad || 0))
                                    : kgToShow.toFixed(3)}
                                </p>
                              )}
                              <p className="font-bold text-primary">
                                {hasValidSubtotal ? formatPrice(Number(item.subtotal)) : "Pendiente"}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <Separator />

          {/* Total */}
          <div className="flex justify-between items-center text-lg font-bold">
            <span>Total:</span>
            {shouldShowPendingPrice ? (
              <span className="text-amber-600">Pendiente</span>
            ) : (
              <span className="text-primary">{formatPrice(totalValue || 0)}</span>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Cerrar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
