"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Input } from "@/components/ui/input"
import { Clock, User, Phone, MapPin, ChefHat, Trash2, LogOut, Search, ArrowLeft } from "lucide-react"
import { formatAddress } from "@/lib/utils"
import { isAdminRole } from "@/lib/pin"

interface OrderDetail {
  id_detalle: number
  id_producto: number
  cantidad: number
  observaciones: string
  precio: number
  subtotal: number
  producto_nombre: string
}

interface Order {
  id_pedido: number
  nombre_cliente: string
  apellido_cliente?: string
  telefono_cliente: string
  direccion_cliente: string
  estado: string
  hora_creacion: string
  total: number
  observaciones: string
  empleado_nombre: string
  detalles: OrderDetail[]
  costo_envio?: number | string
  tipo_pedido?: string
}

interface KitchenInterfaceProps {
  onLogout?: () => void
  onBack?: () => void
}

export function KitchenInterface({ onLogout, onBack }: KitchenInterfaceProps) {
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [canDeleteOrders, setCanDeleteOrders] = useState(false)

  useEffect(() => {
    loadOrders()
    fetch("/api/auth/session")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setCanDeleteOrders(isAdminRole(data?.employee?.rol)))
      .catch(() => setCanDeleteOrders(false))
    const interval = setInterval(loadOrders, 30000)
    return () => clearInterval(interval)
  }, [])

  const loadOrders = async () => {
    try {
      const response = await fetch("/api/orders/list")
      if (response.status === 401) {
        window.location.href = "/"
        return
      }
      if (response.ok) {
        const data = await response.json()
        // Filter only active orders for kitchen
        const activeOrders = data.filter(
          (order: Order) => order.estado === "Activo" || order.estado === "Pendiente de precio",
        )
        setOrders(activeOrders)
      }
    } catch (error) {
      console.error("Error loading orders:", error)
    } finally {
      setLoading(false)
    }
  }

  const updateOrderStatus = async (orderId: number, newStatus: string) => {
    try {
      const response = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estado: newStatus }),
      })

      if (response.ok) {
        loadOrders()
      } else {
        console.error(`No se pudo actualizar el estado del pedido ${orderId}: ${response.status}`)
      }
    } catch (error) {
      console.error("Error updating order status:", error)
    }
  }

  const deleteOrder = async (orderId: number) => {
    if (!confirm("¿Estás seguro de que quieres eliminar este pedido? Esta acción no se puede deshacer.")) {
      return
    }

    try {
      const response = await fetch(`/api/orders/${orderId}`, {
        method: "DELETE",
      })

      if (response.ok) {
        loadOrders()
      } else {
        const data = await response.json().catch(() => ({}))
        alert(data.error || "Error al eliminar el pedido")
      }
    } catch (error) {
      console.error("Error deleting order:", error)
      alert("Error al eliminar el pedido")
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Activo":
        return "bg-red-600"
      case "Pendiente de precio":
        return "bg-red-400"
      case "Completado":
        return "bg-red-800"
      case "Cancelado":
        return "bg-red-300"
      default:
        return "bg-red-500"
    }
  }

  const formatTime = (dateString: string) => {
    if (!dateString) return ""
    const date = new Date(dateString)

    // Convertir de UTC a Argentina (UTC-3) manualmente
    let hours = date.getUTCHours() - 3
    if (hours < 0) hours += 24
    const minutes = date.getUTCMinutes()

    return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`
  }

  const formatClientName = (order: Order) => {
    if (order.apellido_cliente) {
      return `${order.apellido_cliente}, ${order.nombre_cliente}`
    }
    return order.nombre_cliente
  }

  const filteredOrders = orders.filter((order) => {
    if (!searchTerm) return true
    const searchLower = searchTerm.toLowerCase()
    return (
      formatClientName(order).toLowerCase().includes(searchLower) ||
      order.telefono_cliente.includes(searchTerm) ||
      order.id_pedido.toString().includes(searchTerm)
    )
  })

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <ChefHat className="h-12 w-12 text-red-600 mx-auto mb-4" />
          <p className="text-lg">Cargando pedidos...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-card rounded-lg shadow-sm p-6 mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {onBack && (
                <Button variant="ghost" size="icon" onClick={onBack} className="text-red-600 hover:bg-red-50">
                  <ArrowLeft className="h-5 w-5" />
                </Button>
              )}
              <ChefHat className="h-8 w-8 text-red-600" />
              <div>
                <h1 className="text-2xl font-bold text-red-600">Panel de Cocina</h1>
                <p className="text-muted-foreground">Gestión de pedidos activos</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                onClick={loadOrders}
                variant="outline"
                className="border-red-600 text-red-600 hover:bg-red-50 bg-transparent"
              >
                Actualizar
              </Button>
              {onLogout && (
                <Button
                  onClick={onLogout}
                  variant="outline"
                  className="border-red-600 text-red-600 hover:bg-red-50 bg-transparent"
                >
                  <LogOut className="h-4 w-4 mr-2" />
                  Cerrar Sesión
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="mb-6">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por nombre, teléfono o número de pedido..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        {/* Orders Grid */}
        {filteredOrders.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center">
              <ChefHat className="h-16 w-16 text-red-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-foreground mb-2">
                {searchTerm ? "No se encontraron pedidos" : "No hay pedidos activos"}
              </h3>
              <p className="text-muted-foreground">
                {searchTerm
                  ? "Intenta con otros términos de búsqueda"
                  : "Los nuevos pedidos aparecerán aquí automáticamente"}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredOrders.map((order) => (
              <Card key={order.id_pedido} className="border-l-4 border-l-red-600">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg">Pedido #{order.id_pedido}</CardTitle>
                    <Badge className={`${getStatusColor(order.estado)} text-white`}>{order.estado}</Badge>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Clock className="h-4 w-4" />
                    {formatTime(order.hora_creacion)}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Customer Info */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm">
                      <User className="h-4 w-4 text-red-500" />
                      <span className="font-medium">{formatClientName(order)}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-red-600">
                      <Phone className="h-4 w-4" />
                      {order.telefono_cliente}
                    </div>
                    {order.direccion_cliente && (
                      <div className="flex items-start gap-2 text-sm text-red-600">
                        <MapPin className="h-4 w-4 mt-0.5" />
                        <span className="text-xs">{formatAddress(order.direccion_cliente)}</span>
                      </div>
                    )}
                  </div>

                  <Separator />

                  {/* Order Items */}
                  <div className="space-y-2">
                    <h4 className="font-medium text-sm">Productos:</h4>
                    {(order.detalles || []).map((item) => (
                      <div key={item.id_detalle} className="bg-red-50 p-3 rounded-lg">
                        <div className="flex justify-between items-start mb-1">
                          <span className="font-medium text-sm">{item.producto_nombre}</span>
                          <span className="text-sm font-medium">x{item.cantidad}</span>
                        </div>
                        {item.observaciones && <p className="text-xs text-red-600 italic">Obs: {item.observaciones}</p>}
                        <div className="text-xs text-red-500 mt-1">${Math.round(Number(item.precio || 0))} c/u</div>
                      </div>
                    ))}
                  </div>

                  {order.tipo_pedido === "envio" && Number(order.costo_envio || 0) > 0 && (
                    <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-medium text-sm">Costo de Envío</span>
                        <span className="text-sm font-medium">x1</span>
                      </div>
                      <div className="text-xs text-blue-600 mt-1">${Math.round(Number(order.costo_envio))} c/u</div>
                    </div>
                  )}

                  {order.observaciones && (
                    <>
                      <Separator />
                      <div>
                        <h4 className="font-medium text-sm mb-1">Observaciones del pedido:</h4>
                        <p className="text-sm text-red-600 italic">{order.observaciones}</p>
                      </div>
                    </>
                  )}

                  <Separator />

                  {/* Status Update */}
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Cambiar estado:</label>
                    <Select value={order.estado} onValueChange={(value) => updateOrderStatus(order.id_pedido, value)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Pendiente de precio">Pendiente de precio</SelectItem>
                        <SelectItem value="Completado">Completado</SelectItem>
                        <SelectItem value="Cancelado">Cancelado</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {canDeleteOrders && (
                    <div className="pt-2">
                      <Button
                        onClick={() => deleteOrder(order.id_pedido)}
                        variant="outline"
                        size="sm"
                        className="w-full border-red-600 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4 mr-2" />
                        Eliminar Pedido
                      </Button>
                    </div>
                  )}

                  <Separator />

                  {/* Total */}
                  <div className="bg-red-50 p-3 rounded-lg">
                    <div className="flex justify-between items-center">
                      <span className="font-medium">Total:</span>
                      <span className="text-lg font-bold text-red-600">${Math.round(Number(order.total || 0))}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
