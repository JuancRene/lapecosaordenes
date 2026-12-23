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
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { CheckCircle, Clock, AlertTriangle } from "lucide-react"
import { formatPrice } from "@/lib/utils"
import { formatClientFullName } from "@/lib/client-fields"

interface CartItem {
  produto: {
    id_produto: number
    nome: string
    tipo_precio?: string
    precio_unitario?: number | string
  }
  cantidad: number
  observaciones?: string
  precio?: number | string
  peso?: number
  unit?: "g" | "kg" | "u"
  saleUnit?: "kg" | "unidad"
}

interface CustomerData {
  nombre: string
  apellido?: string
  telefono: string
  direccion: string
  tipoEntrega: "retiro" | "envio"
  metodoPago?: "efectivo" | "tarjeta"
  fechaRetiro?: string
}

interface OrderConfirmationDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  customer: CustomerData | null
  cart: CartItem[]
  deliveryCost: number
  onConfirm: (observaciones: string) => void
  isLoading: boolean
}

export function OrderConfirmationDialog({
  open,
  onOpenChange,
  customer,
  cart,
  deliveryCost,
  onConfirm,
  isLoading,
}: OrderConfirmationDialogProps) {
  const [observaciones, setObservaciones] = useState("")

  useEffect(() => {
    console.log("[v0] OrderConfirmationDialog mounted/updated", {
      open,
      isLoading,
      hasCustomer: !!customer,
      cartLength: cart.length,
      customerData: customer,
    })
  }, [open, isLoading, customer, cart.length])

  const getCartTotal = () => {
    console.log("[v0] Calculando total del carrito:", {
      cartLength: cart.length,
      cart: cart.map((item, index) => ({
        index,
        nombre: item.produto?.nome,
        cantidad: item.cantidad,
        precio_unitario: item.produto.precio_unitario,
        tipo_precio: item.produto.tipo_precio,
        saleUnit: item.saleUnit,
        subtotal:
          item.produto.tipo_precio === "peso"
            ? item.cantidad * Number(item.produto.precio_unitario || 0)
            : item.cantidad * Number(item.produto.precio_unitario || 0),
      })),
    })

    const productsTotal = cart.reduce((total, item) => {
      if (item.saleUnit === "unidad" && (item.produto.tipo_precio === "peso" || item.produto.tipo_precio === "kilo")) {
        console.log("[v0] Producto pendiente (no se suma):", item.produto?.nome)
        return total
      }

      const itemSubtotal =
        item.produto.tipo_precio === "peso"
          ? item.cantidad * Number(item.produto.precio_unitario || 0)
          : item.cantidad * Number(item.produto.precio_unitario || 0)

      console.log("[v0] Sumando producto:", {
        nombre: item.produto?.nome,
        cantidad: item.cantidad,
        precio_unitario: item.produto.precio_unitario,
        subtotal: itemSubtotal,
        totalAcumulado: total + itemSubtotal,
      })

      return total + itemSubtotal
    }, 0)

    const shippingCost = customer?.tipoEntrega === "envio" ? deliveryCost : 0

    console.log("[v0] Total calculado:", {
      productsTotal,
      shippingCost,
      finalTotal: productsTotal + shippingCost,
    })

    return productsTotal + shippingCost
  }

  const hasPendingPrices = cart.some(
    (item) =>
      (item.produto?.tipo_precio === "kilo" && !item.produto.precio_unitario) ||
      (item.saleUnit === "unidad" && (item.produto?.tipo_precio === "peso" || item.produto?.tipo_precio === "kilo")),
  )

  const handleConfirm = () => {
    console.log("[v0] Confirm button clicked!", { observaciones, isLoading })
    if (!isLoading) {
      console.log("[v0] Calling onConfirm with observaciones:", observaciones)
      onConfirm(observaciones)
    } else {
      console.log("[v0] Button click ignored - isLoading is true")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle className="h-5 w-5 text-primary" />
            Confirmar Pedido
          </DialogTitle>
          <DialogDescription>Revise los detalles del pedido antes de confirmar</DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Customer Info */}
          {customer && (
            <div className="space-y-2">
              <h3 className="font-semibold">Datos del Cliente</h3>
              <div className="bg-muted/50 p-3 rounded-lg space-y-1">
                <p>
                  <span className="font-medium">Nombre:</span>{" "}
                  {formatClientFullName(customer.nombre, customer.apellido)}
                </p>
                <p>
                  <span className="font-medium">Teléfono:</span> {customer.telefono}
                </p>
                {customer.direccion && (
                  <p>
                    <span className="font-medium">Dirección:</span> {customer.direccion}
                  </p>
                )}
                <p>
                  <span className="font-medium">Tipo de entrega:</span>{" "}
                  {customer.tipoEntrega === "envio" ? "🚚 Envío a domicilio" : "🏪 Retiro en local"}
                </p>
                {customer.metodoPago && (
                  <p>
                    <span className="font-medium">Método de pago:</span>{" "}
                    {customer.metodoPago === "efectivo" ? "💵 Efectivo" : "💳 Tarjeta"}
                  </p>
                )}
                {customer.tipoEntrega === "retiro" && customer.fechaRetiro && (
                  <p>
                    <span className="font-medium">Fecha de retiro:</span> {(() => {
                      try {
                        const date = new Date(customer.fechaRetiro)
                        if (isNaN(date.getTime())) {
                          return "No especificada"
                        }
                        const day = date.getDate().toString().padStart(2, "0")
                        const month = (date.getMonth() + 1).toString().padStart(2, "0")
                        const year = date.getFullYear()
                        const hours = date.getHours().toString().padStart(2, "0")
                        const minutes = date.getMinutes().toString().padStart(2, "0")
                        return `${day}/${month}/${year} ${hours}:${minutes}`
                      } catch (error) {
                        return "Fecha inválida"
                      }
                    })()}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Order Items */}
          <div className="space-y-2">
            <h3 className="font-semibold">Productos</h3>
            <div className="space-y-2 max-h-[300px] overflow-y-auto border border-border/50 rounded-lg p-2">
              {cart.map((item, index) => (
                <div key={index} className="bg-muted/50 p-3 rounded-lg">
                  <div className="flex justify-between items-start gap-4">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium break-words">{item.produto?.nome || "Producto sin nombre"}</p>
                      <p className="text-sm text-muted-foreground">Cantidad: {item.cantidad}</p>
                      {item.observaciones && <p className="text-sm text-muted-foreground">Obs: {item.observaciones}</p>}
                    </div>
                    <div className="text-right flex-shrink-0 min-w-[100px]">
                      {item.saleUnit === "unidad" &&
                      (item.produto?.tipo_precio === "peso" || item.produto?.tipo_precio === "kilo") ? (
                        <div className="flex items-center gap-1 text-amber-600">
                          <Clock className="h-4 w-4" />
                          <span className="text-sm font-medium">Pendiente</span>
                        </div>
                      ) : item.produto?.tipo_precio === "kilo" && !item.produto.precio_unitario ? (
                        <div className="flex items-center gap-1 text-amber-600">
                          <Clock className="h-4 w-4" />
                          <span className="text-sm font-medium">Pendiente</span>
                        </div>
                      ) : (
                        <p className="font-bold text-primary">
                          $
                          {formatPrice(
                            item.produto.tipo_precio === "peso"
                              ? item.cantidad * Number(item.produto.precio_unitario || 0)
                              : item.cantidad * Number(item.produto.precio_unitario || 0),
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {/* Fin de contenedor con scroll para productos */}
          </div>

          <Separator />

          {/* Total */}
          <div className="flex justify-between items-center text-lg font-bold">
            <span>Total:</span>
            {hasPendingPrices ? (
              <span className="text-amber-600">Pendiente</span>
            ) : (
              <span className="text-primary">${formatPrice(getCartTotal())}</span>
            )}
          </div>

          {hasPendingPrices && (
            <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg">
              <div className="flex items-center gap-2 text-amber-800">
                <AlertTriangle className="h-4 w-4" />
                <p className="text-sm font-medium">
                  Este pedido tiene productos por peso sin precio definido o vendidos por unidad. El precio se
                  completará al pesar en cocina.
                </p>
              </div>
            </div>
          )}

          {/* Order Notes */}
          <div className="space-y-2">
            <Label htmlFor="observaciones">Observaciones del Pedido</Label>
            <Textarea
              id="observaciones"
              placeholder="Observaciones adicionales para el pedido..."
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              className="min-h-[80px]"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
            Cancelar
          </Button>
          <Button onClick={handleConfirm} disabled={isLoading} className="bg-red-600 hover:bg-red-700">
            {isLoading ? "Procesando..." : "Confirmar Pedido"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
