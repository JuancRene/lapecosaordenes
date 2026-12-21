"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { phoneLabel } from "@/lib/order-ids"

interface Order {
  id_pedido: number
  nombre_cliente: string
  apellido_cliente?: string
  telefono_cliente: string
  estado: string
  total: number
  hora_creacion: string
  empleado_nombre?: string
  tipo_pedido: string
}

const formatClientName = (order: Order) => {
  if (order.apellido_cliente) {
    return `${order.apellido_cliente}, ${order.nombre_cliente}`
  }
  return order.nombre_cliente
}

export function SimpleOrdersView() {
  const [orders, setOrders] = useState<Order[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    loadOrders()
  }, [])

  const loadOrders = async () => {
    try {
      const response = await fetch("/api/orders")
      if (!response.ok) throw new Error("Error al cargar pedidos")

      const data = await response.json()
      console.log("[v0] Orders loaded:", data)
      setOrders(data)
    } catch (error) {
      console.error("Error loading orders:", error)
    } finally {
      setIsLoading(false)
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <p className="text-lg">Cargando pedidos...</p>
        </div>
      </div>
    )
  }

  const pickupOrders = orders.filter((order) => order.tipo_pedido === "retiro")
  const deliveryOrders = orders.filter((order) => order.tipo_pedido === "envio")

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <h1 className="text-3xl font-bold">Gestión de Pedidos</h1>

        {/* Pickup Orders */}
        <Card>
          <CardHeader>
            <CardTitle>Pedidos para Retirar ({pickupOrders.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {pickupOrders.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground">No hay pedidos para retirar</p>
            ) : (
              <div className="space-y-4">
                {pickupOrders.map((order) => (
                  <div key={order.id_pedido} className="border rounded-lg p-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="font-semibold">Pedido #{order.id_pedido.toString().padStart(4, "0")}</h3>
                        <p className="text-lg font-medium text-blue-600">{formatClientName(order)}</p>
                        <p className="text-sm text-muted-foreground">{phoneLabel(order.telefono_cliente)}</p>
                        <p className="text-sm text-muted-foreground">
                          {new Date(order.hora_creacion).toLocaleString("es-AR")}
                        </p>
                        {order.empleado_nombre && (
                          <p className="text-sm text-muted-foreground">Empleado: {order.empleado_nombre}</p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold">${Math.round(order.total)}</p>
                        <p className="text-sm text-muted-foreground">{order.estado}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Delivery Orders */}
        <Card>
          <CardHeader>
            <CardTitle>Pedidos para Envío ({deliveryOrders.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {deliveryOrders.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground">No hay pedidos para envío</p>
            ) : (
              <div className="space-y-4">
                {deliveryOrders.map((order) => (
                  <div key={order.id_pedido} className="border rounded-lg p-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="font-semibold">Pedido #{order.id_pedido.toString().padStart(4, "0")}</h3>
                        <p className="text-lg font-medium text-purple-600">{formatClientName(order)}</p>
                        <p className="text-sm text-muted-foreground">{phoneLabel(order.telefono_cliente)}</p>
                        <p className="text-sm text-muted-foreground">
                          {new Date(order.hora_creacion).toLocaleString("es-AR")}
                        </p>
                        {order.empleado_nombre && (
                          <p className="text-sm text-muted-foreground">Empleado: {order.empleado_nombre}</p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold">${Math.round(order.total)}</p>
                        <p className="text-sm text-muted-foreground">{order.estado}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Button onClick={loadOrders} className="w-full">
          Actualizar Pedidos
        </Button>
      </div>
    </div>
  )
}
