"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Calendar, Search } from "lucide-react"
import type { Empleado, Pedido } from "@/lib/database"
import { phoneLabel } from "@/lib/order-ids"

interface SimpleDashboardProps {
  employee: Empleado
  onBack: () => void
}

export function SimpleDashboard({ employee, onBack }: SimpleDashboardProps) {
  const [orders, setOrders] = useState<Pedido[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [dateFilter, setDateFilter] = useState("")

  useEffect(() => {
    loadOrders()
    const interval = setInterval(loadOrders, 30000)
    return () => clearInterval(interval)
  }, [])

  const loadOrders = async () => {
    try {
      const response = await fetch("/api/orders")
      if (!response.ok) throw new Error("Error al cargar pedidos")

      const data = await response.json()
      setOrders(data)
    } catch (error) {
      console.error("Error loading orders:", error)
    } finally {
      setIsLoading(false)
    }
  }

  const formatTime = (dateString: string) => {
    if (!dateString) return ""

    try {
      const date = new Date(dateString)
      date.setHours(date.getHours() + 3)

      return date.toLocaleTimeString("es-AR", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "UTC", // Usar UTC después de sumar las 3 horas
      })
    } catch (error) {
      console.error("[v0] Error formatting time:", error)
      return ""
    }
  }

  const formatFullName = (nombre: string, apellido?: string) => {
    if (!nombre) return "Sin nombre"

    if (apellido) {
      return `${apellido}, ${nombre}`
    }

    // Si no hay apellido separado, asumir última palabra es apellido
    const parts = nombre.trim().split(" ")
    if (parts.length === 1) return parts[0]

    const apellidoPart = parts[parts.length - 1]
    const nombrePart = parts.slice(0, -1).join(" ")

    return `${apellidoPart}, ${nombrePart}`
  }

  const filterOrders = (ordersList: Pedido[]) => {
    let filtered = ordersList

    if (dateFilter) {
      filtered = filtered.filter((order) => {
        if (!order.fecha && !order.hora_creacion) return false

        const orderDate = new Date(order.fecha || order.hora_creacion)
        const filterDate = new Date(dateFilter + "T00:00:00")

        return (
          orderDate.getFullYear() === filterDate.getFullYear() &&
          orderDate.getMonth() === filterDate.getMonth() &&
          orderDate.getDate() === filterDate.getDate()
        )
      })
    }

    if (searchTerm.trim()) {
      const searchLower = searchTerm.toLowerCase().trim()
      filtered = filtered.filter((order) => {
        const orderNumber = (order.id_pedido || 0).toString()
        const clientName = order.nombre_cliente || ""
        const firstName = clientName.split(" ")[0]?.toLowerCase() || ""
        const lastName = clientName.split(" ").slice(1).join(" ").toLowerCase() || ""
        const fullName = clientName.toLowerCase()

        return (
          orderNumber.includes(searchTerm) ||
          firstName.includes(searchLower) ||
          lastName.includes(searchLower) ||
          fullName.includes(searchLower)
        )
      })
    }

    return filtered
  }

  const sortedOrders = [...orders].sort((a, b) => {
    // Get delivery/pickup date for comparison
    const getDeliveryDate = (order: Pedido) => {
      if (order.fecha_retiro) {
        return new Date(order.fecha_retiro).getTime()
      }
      if (order.fecha_envio) {
        return new Date(order.fecha_envio).getTime()
      }
      if (order.fecha) {
        return new Date(order.fecha).getTime()
      }
      // Fallback to creation date if no delivery date
      return new Date(order.hora_creacion || 0).getTime()
    }

    const dateA = getDeliveryDate(a)
    const dateB = getDeliveryDate(b)

    // Sort ascending (earliest delivery first)
    return dateA - dateB
  })

  const filteredOrders = filterOrders(sortedOrders)
  const activeOrders = filteredOrders
  const pickupOrders = filteredOrders.filter((order) => order.tipo_pedido === "retiro" || !order.tipo_pedido)
  const deliveryOrders = filteredOrders.filter((order) => order.tipo_pedido === "envio")

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Gestión de Pedidos</h1>
            <p className="text-muted-foreground">
              Usuario: {employee.nombre} |{" "}
              {dateFilter
                ? `Pedidos del ${new Date(dateFilter + "T00:00:00").toLocaleDateString("es-ES")}`
                : `Últimos 50 pedidos`}{" "}
              | Activos: {activeOrders.length}
            </p>
          </div>
          <div className="space-x-2">
            <Button onClick={onBack} variant="outline">
              ← Volver
            </Button>
            <Button onClick={loadOrders} disabled={isLoading}>
              {isLoading ? "Cargando..." : "Actualizar"}
            </Button>
          </div>
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar por nombre, apellido o número de pedido..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>

              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  type="date"
                  placeholder="Filtrar por fecha"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="pl-10 w-48"
                />
              </div>

              {(searchTerm || dateFilter) && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearchTerm("")
                    setDateFilter("")
                  }}
                >
                  Limpiar filtros
                </Button>
              )}
            </div>

            {(searchTerm || dateFilter) && (
              <div className="mt-2 flex flex-wrap gap-2 text-sm text-muted-foreground">
                {searchTerm && <span>Búsqueda: "{searchTerm}"</span>}
                {dateFilter && <span>Fecha: {new Date(dateFilter + "T00:00:00").toLocaleDateString("es-ES")}</span>}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-blue-600">📦 Pedidos para Retirar ({pickupOrders.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {pickupOrders.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground">
                {searchTerm || dateFilter
                  ? "No se encontraron pedidos para retirar con los filtros aplicados"
                  : "No hay pedidos para retirar"}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Pedido</TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead>Teléfono</TableHead>
                      <TableHead>Hora</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pickupOrders.map((order) => {
                      const customerName = formatFullName(order.nombre_cliente, order.apellido_cliente)
                      return (
                        <TableRow key={order.id_pedido} className="bg-blue-50">
                          <TableCell className="font-medium">
                            #{(order.id_pedido || 0).toString().padStart(4, "0")}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium text-blue-800">{customerName}</div>
                          </TableCell>
                          <TableCell>{phoneLabel(order.telefono_cliente)}</TableCell>
                          <TableCell>{formatTime(order.fecha_retiro || order.fecha || order.hora_creacion)}</TableCell>
                          <TableCell>
                            <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-sm">{order.estado}</span>
                          </TableCell>
                          <TableCell className="font-medium">
                            {order.estado === "pendiente" ? "-" : `$${Number(order.total || 0).toFixed(2)}`}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-purple-600">🚚 Pedidos para Envío ({deliveryOrders.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {deliveryOrders.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground">
                {searchTerm || dateFilter
                  ? "No se encontraron pedidos para envío con los filtros aplicados"
                  : "No hay pedidos para envío"}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Pedido</TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead>Teléfono</TableHead>
                      <TableHead>Dirección</TableHead>
                      <TableHead>Hora</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {deliveryOrders.map((order) => {
                      const customerName = formatFullName(order.nombre_cliente, order.apellido_cliente)
                      return (
                        <TableRow key={order.id_pedido} className="bg-purple-50">
                          <TableCell className="font-medium">
                            #{(order.id_pedido || 0).toString().padStart(4, "0")}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium text-purple-800">{customerName}</div>
                          </TableCell>
                          <TableCell>{phoneLabel(order.telefono_cliente)}</TableCell>
                          <TableCell className="max-w-xs truncate">
                            {order.direccion_cliente || "Sin dirección"}
                          </TableCell>
                          <TableCell>{formatTime(order.fecha_envio || order.fecha || order.hora_creacion)}</TableCell>
                          <TableCell>
                            <span className="px-2 py-1 bg-purple-100 text-purple-800 rounded text-sm">
                              {order.estado}
                            </span>
                          </TableCell>
                          <TableCell className="font-medium">
                            {order.estado === "pendiente" ? "-" : `$${Number(order.total || 0).toFixed(2)}`}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              📋 TODOS los Pedidos{" "}
              {dateFilter ? `(${new Date(dateFilter + "T00:00:00").toLocaleDateString("es-ES")})` : "(Últimos 50)"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {filteredOrders.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground">
                {searchTerm || dateFilter
                  ? "No hay pedidos que coincidan con los filtros aplicados"
                  : "No hay pedidos en la base de datos"}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>ID</TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead>Teléfono</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Total</TableHead>
                      <TableHead>Fecha</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredOrders.map((order) => {
                      const customerName = formatFullName(order.nombre_cliente, order.apellido_cliente)
                      return (
                        <TableRow key={order.id_pedido}>
                          <TableCell className="font-medium">
                            #{(order.id_pedido || 0).toString().padStart(4, "0")}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">{customerName}</div>
                          </TableCell>
                          <TableCell>{phoneLabel(order.telefono_cliente)}</TableCell>
                          <TableCell>
                            <span className="px-2 py-1 bg-gray-100 text-gray-800 rounded text-sm">
                              {order.estado || "Sin estado"}
                            </span>
                          </TableCell>
                          <TableCell>{order.tipo_pedido || "Sin tipo"}</TableCell>
                          <TableCell className="font-medium">
                            {order.estado === "pendiente" ? "-" : `$${Number(order.total || 0).toFixed(2)}`}
                          </TableCell>
                          <TableCell>{formatTime(order.fecha || order.hora_creacion)}</TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
