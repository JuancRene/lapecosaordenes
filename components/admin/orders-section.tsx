"use client"

import { useState, useEffect, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useToast } from "@/hooks/use-toast"
import { Eye, Trash2, Package, ChevronLeftIcon, Truck, Printer } from "lucide-react"
import { OrderHistoryButton } from "@/components/order-history-button"
import { OrderTrashPanel } from "@/components/order-trash-panel"
import { printTicket } from "@/lib/print-utils"
import { getDeliveryDateValue, getDeliveryShift } from "@/lib/delivery-date"
import { phoneLabel } from "@/lib/order-ids"

interface OrderItem {
  id: number
  nombre: string
  cantidad: number
  precio_unitario: number
  subtotal: number
  producto_tipo_precio?: string
}

interface Order {
  id_pedido: number
  nombre_cliente: string
  apellido_cliente?: string
  telefono_cliente: string
  direccion_cliente?: string
  piso_cliente?: string
  departamento_cliente?: string
  tipo_pedido: string
  estado: string
  total: number
  fecha: string
  fecha_retiro?: string
  fecha_envio?: string
  empleado_nombre?: string
  empleado_editor_nombre?: string
  observaciones?: string
  items?: OrderItem[]
  hora_creacion?: string
}

interface OrdersSectionProps {
  user?: any
  onBack: () => void
  onEditOrder?: (orderId: number, employeeId: number) => void // Added employeeId to onEditOrder prop
}

export default function OrdersSection({ user, onBack, onEditOrder }: OrdersSectionProps) {
  console.log("[v0] OrdersSection component mounted") // Log de inicialización para confirmar que el componente se renderiza

  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const [showDetailsDialog, setShowDetailsDialog] = useState(false)
  const [orderDetails, setOrderDetails] = useState<any[]>([])
  const [isLoadingDetails, setIsLoadingDetails] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [orderToDelete, setOrderToDelete] = useState<Order | null>(null)
  const [deletePin, setDeletePin] = useState("")
  const [isDeleting, setIsDeleting] = useState(false)
  const [employees, setEmployees] = useState<{ id: number; nombre: string; pin?: string }[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState("todos")
  const [employeeFilter, setEmployeeFilter] = useState("todos")
  const [dateFilter, setDateFilter] = useState("")
  const [shiftFilter, setShiftFilter] = useState<"todos" | "mañana" | "tarde">("todos") // Added shift filter for morning/afternoon
  const [showPinDialog, setShowPinDialog] = useState(false) // Added PIN dialog state
  const [orderToEdit, setOrderToEdit] = useState<Order | null>(null) // Added order to edit state
  const [editPin, setEditPin] = useState("") // Added edit PIN state
  const [editPinError, setEditPinError] = useState("") // Added edit PIN error state
  const [showPrintDialog, setShowPrintDialog] = useState(false)
  const [orderToPrint, setOrderToPrint] = useState<Order | null>(null)

  const { toast } = useToast()

  useEffect(() => {
    fetchOrders()
    fetchEmployees()

    const interval = setInterval(fetchOrders, 10000)

    const handleFocus = () => {
      fetchOrders()
    }

    const handleOrderUpdate = () => {
      fetchOrders()
    }

    window.addEventListener("focus", handleFocus)
    window.addEventListener("orderUpdated", handleOrderUpdate)

    return () => {
      clearInterval(interval)
      window.removeEventListener("focus", handleFocus)
      window.removeEventListener("orderUpdated", handleOrderUpdate)
    }
  }, [])

  const fetchOrders = async () => {
    try {
      const timestamp = new Date().getTime()
      const response = await fetch(`/api/orders?t=${timestamp}`, {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache",
          Pragma: "no-cache",
        },
      })

      if (!response.ok) {
        const text = await response.text()

        toast({
          title: "Error",
          description: `Error al cargar pedidos: ${response.status} ${response.statusText}`,
          variant: "destructive",
        })
        return
      }

      const contentType = response.headers.get("content-type")
      if (!contentType || !contentType.includes("application/json")) {
        const text = await response.text()

        toast({
          title: "Error",
          description: "La respuesta del servidor no es válida",
          variant: "destructive",
        })
        return
      }

      const data = await response.json()
      console.log("[v0] Órdenes cargadas del API:", data.length, "órdenes")
      if (data.length > 0) {
        console.log("[v0] Primera orden:", data[0])
        console.log("[v0] empleado_editor_nombre en primera orden:", data[0].empleado_editor_nombre)
      }
      setOrders(data)
    } catch (error) {
      console.error("Orders fetch error:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "No se pudieron cargar los pedidos",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const fetchEmployees = async () => {
    try {
      const response = await fetch("/api/employees")
      if (response.ok) {
        const data = await response.json()
        setEmployees(data)
      }
    } catch (error) {
      console.error("Error fetching employees:", error)
    }
  }

  const fetchOrderDetails = async (orderId: number) => {
    try {
      const response = await fetch(`/api/orders/details/${orderId}`)
      if (response.ok) {
        const data = await response.json()

        const orderWithItems = {
          ...data.order,
          items:
            data.details?.map((item: any) => {
              return {
                id: item.id_detalle,
                nombre: item.producto_nombre || `Producto ID: ${item.id_producto || "N/A"}`,
                cantidad: item.cantidad,
                precio_unitario: item.precio, // Map precio to precio_unitario
                subtotal: item.subtotal,
                producto_tipo_precio: item.producto_tipo_precio,
              }
            }) || [],
        }
        setSelectedOrder(orderWithItems)
        setShowDetailsDialog(true)
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudieron cargar los detalles del pedido",
        variant: "destructive",
      })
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
        toast({
          title: "Éxito",
          description: "Estado del pedido actualizado",
        })
        fetchOrders()
      } else {
        const error = await response.json()
        toast({
          title: "Error",
          description: error.error || "No se pudo actualizar el estado",
          variant: "destructive",
        })
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo actualizar el estado",
        variant: "destructive",
      })
    }
  }

  const handleDeleteOrder = (order: Order) => {
    setOrderToDelete(order)
    setShowDeleteDialog(true)
  }

  const confirmDeleteOrder = async () => {
    if (!orderToDelete || !deletePin) {
      toast({
        title: "Error",
        description: "Se requiere PIN de administrador",
        variant: "destructive",
      })
      return
    }

    setIsDeleting(true)
    try {
      const response = await fetch(`/api/orders/${orderToDelete.id_pedido}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminPin: deletePin }),
      })

      if (response.ok) {
        toast({
          title: "Éxito",
          description: `Pedido #${orderToDelete.id_pedido} enviado a la papelera. Se puede restaurar con el mismo número.`,
        })
        fetchOrders()
        setShowDeleteDialog(false)
        setOrderToDelete(null)
        setDeletePin("")
      } else {
        const error = await response.json()
        toast({
          title: "Error",
          description: error.error || "No se pudo eliminar el pedido",
          variant: "destructive",
        })
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Error al eliminar el pedido",
        variant: "destructive",
      })
    } finally {
      setIsDeleting(false)
    }
  }

  const handlePrintTicket = async (order: Order) => {
    setOrderToPrint(order)
    setShowPrintDialog(true)
  }

  const handlePrintTypeSelection = async (printType: "cliente" | "cocina") => {
    if (!orderToPrint) return

    try {
      const isCompleted = orderToPrint.estado === "completado" || orderToPrint.estado === "Completado"

      if (printType === "cliente") {
        // Ticket de cliente: con precios
        await printTicket(orderToPrint.id_pedido, 1, true, true, false)
      } else {
        // Ticket de cocina: sin precios, con código de barras
        await printTicket(orderToPrint.id_pedido, 1, false, false, true)
      }

      toast({
        title: "Ticket impreso",
        description: `Ticket ${printType === "cliente" ? "de cliente" : "de cocina"} del pedido #${orderToPrint.id_pedido.toString().padStart(4, "0")} enviado a impresora`,
      })

      setShowPrintDialog(false)
      setOrderToPrint(null)
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Error al imprimir el ticket",
        variant: "destructive",
      })
    }
  }

  const handleEditOrder = (order: Order) => {
    setOrderToEdit(order)
    setShowPinDialog(true)
    setEditPin("")
    setEditPinError("")
  }

  const verifyPinAndEdit = async () => {
    if (editPin.length !== 3) {
      setEditPinError("El PIN debe tener 3 dígitos")
      return
    }

    try {
      const response = await fetch("/api/employees")
      if (!response.ok) throw new Error("Error al verificar PIN")

      const employees = await response.json()

      const verifiedEmployee = employees.find((emp: any) => String(emp.pin) === editPin)

      if (!verifiedEmployee) {
        setEditPinError("PIN incorrecto")
        setEditPin("")
        return
      }

      const verifiedEmployeeId = Number(verifiedEmployee.id)
      if (!Number.isSafeInteger(verifiedEmployeeId) || verifiedEmployeeId < 0) {
        throw new Error("No se pudo identificar al empleado verificado")
      }

      setShowPinDialog(false)
      setEditPin("")
      setEditPinError("")

      if (orderToEdit) {
        const encodedEmployeeName = encodeURIComponent(verifiedEmployee.nombre)
        window.location.href = `/edit-order/${orderToEdit.id_pedido}?employeeId=${verifiedEmployeeId}&employeeName=${encodedEmployeeName}`
      }

      toast({
        title: "Acceso concedido",
        description: `Editando pedido #${orderToEdit?.id_pedido.toString().padStart(4, "0")}`,
      })
    } catch (error) {
      console.error("Error verifying PIN:", error)
      setEditPinError("Error al verificar PIN")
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

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: "ARS",
      minimumFractionDigits: 2,
    })
      .format(price)
      .replace("ARS", "$")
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

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case "pendiente":
        return "secondary" // Gray
      case "en_cocina":
        return "default" // Blue
      case "para_retirar":
        return "outline" // Green outline
      case "para_enviar":
        return "outline" // Green outline
      case "completado":
        return "default" // Blue
      case "cancelado":
        return "destructive" // Red
      default:
        return "secondary"
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case "pendiente":
        return "bg-yellow-100 text-yellow-800 border-yellow-300"
      case "en_cocina":
        return "bg-orange-100 text-orange-800 border-orange-300"
      case "para_retirar":
        return "bg-green-100 text-green-800 border-green-300"
      case "para_enviar":
        return "bg-blue-100 text-blue-800 border-blue-300"
      case "completado":
        return "bg-emerald-100 text-emerald-800 border-emerald-300"
      case "cancelado":
        return "bg-red-100 text-red-800 border-red-300"
      default:
        return "bg-gray-100 text-gray-800 border-gray-300"
    }
  }

  const filteredOrders = useMemo(() => {
    let filtered = [...orders]

    if (searchTerm) {
      console.log("[v0] ============ SEARCH FILTER DEBUG ============")
      console.log("[v0] Search term:", searchTerm)
      console.log("[v0] Total orders before search:", filtered.length)

      const searchLower = searchTerm.toLowerCase().trim()

      filtered = filtered.filter((order) => {
        const matchId = order.id_pedido?.toString().includes(searchTerm)
        const matchNombre = order.nombre_cliente?.toLowerCase().includes(searchLower)
        const matchApellido = order.apellido_cliente?.toLowerCase().includes(searchLower)
        const matchTelefono = order.telefono_cliente?.toLowerCase().includes(searchLower)

        const matches = matchId || matchNombre || matchApellido || matchTelefono

        // Log cada pedido que tenga "alo" en el apellido
        if (searchLower.includes("alo") && order.apellido_cliente?.toLowerCase().includes("alo")) {
          console.log("[v0] Order with 'alo' in apellido:", {
            id: order.id_pedido,
            nombre: order.nombre_cliente,
            apellido: order.apellido_cliente,
            matchApellido,
            matches,
          })
        }

        return matches
      })

      console.log("[v0] Total orders after search:", filtered.length)
      console.log("[v0] ============================================")
    }

    // Status filter
    if (statusFilter !== "todos") {
      filtered = filtered.filter((order) => order.estado === statusFilter)
    }

    // Employee filter
    if (employeeFilter !== "todos") {
      filtered = filtered.filter((order) => order.empleado_nombre?.toLowerCase() === employeeFilter)
    }

    // Date filter - only apply if a specific date is selected
    if (dateFilter) {
      const filterDate = new Date(dateFilter + "T00:00:00")

      filtered = filtered.filter((order) => {
        const orderDate = new Date(order.fecha)
        return (
          orderDate.getFullYear() === filterDate.getFullYear() &&
          orderDate.getMonth() === filterDate.getMonth() &&
          orderDate.getDate() === filterDate.getDate()
        )
      })
    }

    if (shiftFilter !== "todos") {
      // Morning: 8:30 - 13:30, Afternoon: 17:30 - 21:00 (hora local guardada, sin conversión)
      filtered = filtered.filter((order) => getDeliveryShift(getDeliveryDateValue(order)) === shiftFilter)
    }

    return filtered
  }, [orders, searchTerm, statusFilter, employeeFilter, dateFilter, shiftFilter])

  const clearFilters = () => {
    setSearchTerm("")
    setStatusFilter("todos")
    setEmployeeFilter("todos")
    setDateFilter("")
    setShiftFilter("todos")
  }

  const handleViewOrder = (order: Order) => {
    fetchOrderDetails(order.id_pedido)
  }

  const sortedFilteredOrders = useMemo(() => {
    const sorted = [...filteredOrders]
    // Get delivery/pickup date for comparison
    const getDeliveryDate = (order: Order) => {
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

    sorted.sort((a, b) => {
      const dateA = getDeliveryDate(a)
      const dateB = getDeliveryDate(b)
      // Sort ascending (earliest delivery first)
      return dateA - dateB
    })
    return sorted
  }, [filteredOrders])

  const pickupOrders = sortedFilteredOrders.filter((order) => order.tipo_pedido === "retiro")
  const deliveryOrders = sortedFilteredOrders.filter((order) => order.tipo_pedido === "envio")

  const getActiveOrders = (orders: Order[]) =>
    orders.filter((order) => !["completado", "cancelado", "Completado", "Cancelado"].includes(order.estado))

  const getCompletedOrders = (orders: Order[]) =>
    orders.filter((order) => ["completado", "Completado"].includes(order.estado))

  const getCancelledOrders = (orders: Order[]) =>
    orders.filter((order) => ["cancelado", "Cancelado"].includes(order.estado))

  const activePickupOrders = getActiveOrders(pickupOrders)
  const completedPickupOrders = getCompletedOrders(pickupOrders)
  const cancelledPickupOrders = getCancelledOrders(pickupOrders)

  const activeDeliveryOrders = getActiveOrders(deliveryOrders)
  const completedDeliveryOrders = getCompletedOrders(deliveryOrders)
  const cancelledDeliveryOrders = getCancelledOrders(deliveryOrders)

  const formatQuantityWithUnit = (cantidad: number, tipoProducto?: string) => {
    switch (tipoProducto) {
      case "peso":
        if (cantidad >= 1000) {
          const kg = cantidad / 1000
          return `${kg}kg`
        } else {
          return `${cantidad} gr`
        }
      case "unidad":
        return `${cantidad} u`
      case "porcion":
        return `${cantidad} porción${cantidad !== 1 ? "es" : ""}`
      default:
        return cantidad.toString()
    }
  }

  const OrdersTable = ({
    orders: tableOrders,
    emptyIcon: EmptyIcon,
    emptyMessage,
  }: {
    orders: Order[]
    emptyIcon: any
    emptyMessage: string
  }) => (
    <>
      {loading ? (
        <p>Cargando pedidos...</p>
      ) : tableOrders.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground">
          <EmptyIcon className="h-12 w-12 mx-auto mb-2 opacity-50" />
          <p>{emptyMessage}</p>
        </div>
      ) : (
        <div className="rounded-md border">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Pedido</th>
                  <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Cliente</th>
                  <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Empleado</th>
                  <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Editor</th>
                  <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Teléfono</th>
                  <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Fecha</th>
                  <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Total</th>
                  <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Estado</th>
                  <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {tableOrders.map((order) => (
                  <tr key={order.id_pedido} className="border-b">
                    <td className="p-4">#{order.id_pedido.toString().padStart(4, "0")}</td>
                    <td className="p-4">{formatFullName(order.nombre_cliente, order.apellido_cliente)}</td>
                    <td className="p-4">{formatFullName(order.empleado_nombre || "")}</td>
                    <td className="p-4">
                      {order.empleado_editor_nombre ? formatFullName(order.empleado_editor_nombre) : "-"}
                    </td>
                    <td className="p-4">{phoneLabel(order.telefono_cliente)}</td>
                    <td className="p-4">{formatTime(order.fecha)}</td>
                    <td className="p-4">
                      {order.estado === "pendiente" ? "-" : formatPrice(Number(order.total || 0))}
                    </td>
                    <td className="p-4">
                      <select
                        value={order.estado}
                        onChange={(e) => updateOrderStatus(order.id_pedido, e.target.value)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer ${getStatusColor(order.estado)}`}
                      >
                        <option value="pendiente">Pendiente</option>
                        <option value="en_cocina">En Cocina</option>
                        <option value="para_retirar">Para Retirar</option>
                        <option value="para_enviar">Para Enviar</option>
                        <option value="completado">Completado</option>
                        <option value="cancelado">Cancelado</option>
                      </select>
                    </td>
                    <td className="p-4">
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleViewOrder(order)}
                          title="Ver detalles"
                          className="text-blue-600 hover:text-blue-700"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleEditOrder(order)}
                          title="Editar pedido"
                          className="text-primary hover:text-primary"
                        >
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                            />
                          </svg>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handlePrintTicket(order)}
                          title="Reimprimir ticket"
                          className="text-green-600 hover:text-green-700"
                        >
                          <Printer className="h-4 w-4" />
                        </Button>
                        <OrderHistoryButton orderId={order.id_pedido} />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDeleteOrder(order)}
                          title="Enviar a la papelera"
                          className="text-red-600 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  )

  const OrderSection = ({
    title,
    icon: Icon,
    orders,
    bgColor,
    textColor,
    borderColor,
  }: {
    title: string
    icon: any
    orders: Order[]
    bgColor: string
    textColor: string
    borderColor: string
  }) => (
    <div className={`rounded-lg border ${borderColor} ${bgColor} p-4 mt-6`}>
      <div className="flex items-center gap-2 mb-4">
        <Icon className={`h-5 w-5 ${textColor}`} />
        <h3 className={`font-semibold ${textColor}`}>
          {title} ({orders.length})
        </h3>
      </div>
      {orders.length === 0 ? (
        <p className={`text-sm ${textColor} opacity-70`}>No hay {title.toLowerCase()}</p>
      ) : (
        <OrdersTable orders={orders} emptyIcon={Icon} emptyMessage={`No hay ${title.toLowerCase()}`} />
      )}
    </div>
  )

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-card border-b border-border p-4">
        <div className="w-full flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={onBack}>
            <ChevronLeftIcon className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-3">
            <div className="bg-accent rounded-full p-2">
              <Package className="h-5 w-5 text-accent-foreground" />
            </div>
            <h1 className="text-xl font-semibold">Gestión de Pedidos</h1>
          </div>
        </div>
      </header>

      <main className="p-6 space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Filtros y Búsqueda</CardTitle>
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Limpiar Filtros
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              <div className="col-span-1 md:col-span-2">
                <div className="relative">
                  <Input
                    placeholder="Buscar por cliente, teléfono o ID..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
              <div className="relative">
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="pl-10 w-full">
                  <option value="todos">Todos los estados</option>
                  <option value="pendiente">Pendiente</option>
                  <option value="en_cocina">En Cocina</option>
                  <option value="para_retirar">Para Retirar</option>
                  <option value="para_enviar">Para Enviar</option>
                  <option value="completado">Completado</option>
                  <option value="cancelado">Cancelado</option>
                </select>
              </div>
              <div className="relative">
                <select
                  value={employeeFilter}
                  onChange={(e) => setEmployeeFilter(e.target.value)}
                  className="pl-10 w-full"
                >
                  <option value="todos">Todos los empleados</option>
                  {employees.map((employee) => (
                    <option key={employee.id} value={employee.nombre.toLowerCase()}>
                      {employee.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div className="relative">
                <Input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="pl-10"
                  placeholder="Filtrar por fecha"
                />
              </div>
              <div className="relative">
                <select
                  value={shiftFilter}
                  onChange={(e) => setShiftFilter(e.target.value as "todos" | "mañana" | "tarde")}
                  className="h-10 px-3 border border-input bg-background rounded-md text-sm"
                >
                  <option value="todos">Todos los turnos</option>
                  <option value="mañana">Mañana (8:30-13:30)</option>
                  <option value="tarde">Tarde (17:30-21:00)</option>
                </select>
              </div>
              {/* </CHANGE> */}
            </div>
            <div className="mt-4 text-sm text-muted-foreground">
              {dateFilter
                ? `Mostrando pedidos del ${dateFilter.split("-").reverse().join("/")} ${shiftFilter !== "todos" ? `- Turno: ${shiftFilter === "mañana" ? "Mañana" : "Tarde"}` : ""} ${sortedFilteredOrders.length === 0 ? "(no hay pedidos)" : ""}`
                : `Mostrando todos los pedidos ${shiftFilter !== "todos" ? `- Turno: ${shiftFilter === "mañana" ? "Mañana" : "Tarde"}` : ""} (selecciona una fecha para filtrar por día específico)`}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <Tabs defaultValue="retiro" className="w-full">
              <TabsList className="grid h-auto w-full grid-cols-1 gap-1 bg-gray-100 p-1 rounded-lg sm:grid-cols-3">
                <TabsTrigger
                  value="retiro"
                  className="flex items-center gap-2 data-[state=active]:bg-red-600 data-[state=active]:text-white data-[state=active]:shadow-sm transition-all duration-200 rounded-md"
                >
                  <Package className="h-4 w-4" />
                  Pedidos para Retirar ({activePickupOrders.length})
                </TabsTrigger>
                <TabsTrigger
                  value="envio"
                  className="flex items-center gap-2 data-[state=active]:bg-red-600 data-[state=active]:text-white data-[state=active]:shadow-sm transition-all duration-200 rounded-md"
                >
                  <Truck className="h-4 w-4" />
                  Pedidos para Envío ({activeDeliveryOrders.length})
                </TabsTrigger>
                <TabsTrigger
                  value="papelera"
                  className="flex items-center gap-2 data-[state=active]:bg-red-600 data-[state=active]:text-white data-[state=active]:shadow-sm transition-all duration-200 rounded-md"
                >
                  <Trash2 className="h-4 w-4" />
                  Papelera
                </TabsTrigger>
              </TabsList>

              <TabsContent value="retiro" className="mt-6">
                <OrdersTable
                  orders={activePickupOrders}
                  emptyIcon={Package}
                  emptyMessage="No hay pedidos activos para retirar"
                />

                <OrderSection
                  title="Pedidos Completados"
                  icon={({ className }: { className: string }) => (
                    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                  orders={completedPickupOrders}
                  bgColor="bg-green-50"
                  textColor="text-green-800"
                  borderColor="border-green-200"
                />

                <OrderSection
                  title="Pedidos Cancelados"
                  icon={({ className }: { className: string }) => (
                    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  )}
                  orders={cancelledPickupOrders}
                  bgColor="bg-red-50"
                  textColor="text-red-800"
                  borderColor="border-red-200"
                />
              </TabsContent>

              <TabsContent value="envio" className="mt-6">
                <OrdersTable
                  orders={activeDeliveryOrders}
                  emptyIcon={Truck}
                  emptyMessage="No hay pedidos activos para envío"
                />

                <OrderSection
                  title="Pedidos Completados"
                  icon={({ className }: { className: string }) => (
                    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                  orders={completedDeliveryOrders}
                  bgColor="bg-green-50"
                  textColor="text-green-800"
                  borderColor="border-green-200"
                />

                <OrderSection
                  title="Pedidos Cancelados"
                  icon={({ className }: { className: string }) => (
                    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  )}
                  orders={cancelledDeliveryOrders}
                  bgColor="bg-red-50"
                  textColor="text-red-800"
                  borderColor="border-red-200"
                />
              </TabsContent>

              <TabsContent value="papelera" className="mt-6">
                <OrderTrashPanel />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </main>

      <Dialog open={showDetailsDialog} onOpenChange={setShowDetailsDialog}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Eye className="h-5 w-5 text-blue-600" />
              Detalles del Pedido #{selectedOrder?.id_pedido.toString().padStart(4, "0")}
            </DialogTitle>
          </DialogHeader>
          {selectedOrder && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Cliente</p>
                  <p className="text-base">
                    {formatFullName(selectedOrder.nombre_cliente, selectedOrder.apellido_cliente)}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Teléfono</p>
                  <p className="text-base">{phoneLabel(selectedOrder.telefono_cliente)}</p>
                </div>
                {selectedOrder.direccion_cliente && (
                  <div className="col-span-2">
                    <p className="text-sm font-medium text-muted-foreground">Dirección</p>
                    <p className="text-base">{selectedOrder.direccion_cliente}</p>
                  </div>
                )}
                {selectedOrder.piso_cliente && (
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Piso</p>
                    <p className="text-base">{selectedOrder.piso_cliente}</p>
                  </div>
                )}
                {selectedOrder.departamento_cliente && (
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Dpto</p>
                    <p className="text-base">{selectedOrder.departamento_cliente}</p>
                  </div>
                )}
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Tipo de Pedido</p>
                  <p className="text-base capitalize">{selectedOrder.tipo_pedido === "retiro" ? "Retiro" : "Envío"}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Estado</p>
                  <span
                    className={`inline-block px-3 py-1 rounded-full text-xs font-medium border ${getStatusColor(selectedOrder.estado)}`}
                  >
                    {selectedOrder.estado.replace("_", " ").toUpperCase()}
                  </span>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Empleado</p>
                  <p className="text-base">{formatFullName(selectedOrder.empleado_nombre || "")}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Editor</p>
                  <p className="text-base">
                    {selectedOrder.empleado_editor_nombre ? formatFullName(selectedOrder.empleado_editor_nombre) : "-"}
                  </p>
                </div>
                {selectedOrder.observaciones && (
                  <div className="col-span-2">
                    <p className="text-sm font-medium text-muted-foreground">Observaciones</p>
                    <p className="text-base">{selectedOrder.observaciones}</p>
                  </div>
                )}
              </div>

              <div className="border-t pt-4">
                <h3 className="font-semibold mb-3">Productos</h3>
                <div className="space-y-2">
                  {selectedOrder.items && selectedOrder.items.length > 0 ? (
                    selectedOrder.items.map((item) => (
                      <div key={item.id} className="flex justify-between items-center p-3 bg-muted/50 rounded-lg">
                        <div className="flex-1">
                          <p className="font-medium">{item.nombre}</p>
                          <p className="text-sm text-muted-foreground">
                            Cantidad: {item.cantidad}
                            {item.precio_unitario > 0 && ` × ${formatPrice(item.precio_unitario)}`}
                          </p>
                        </div>
                        <p className="font-semibold">{formatPrice(item.subtotal)}</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">No hay productos en este pedido</p>
                  )}
                </div>
              </div>

              <div className="border-t pt-4 flex justify-between items-center">
                <p className="text-lg font-semibold">Total</p>
                <p className="text-2xl font-bold text-primary">{formatPrice(Number(selectedOrder.total || 0))}</p>
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <Button variant="outline" onClick={() => setShowDetailsDialog(false)}>
                  Cerrar
                </Button>
                <Button onClick={() => handlePrintTicket(selectedOrder)} className="bg-green-600 hover:bg-green-700">
                  <Printer className="h-4 w-4 mr-2" />
                  Imprimir Ticket
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-red-600" />
              Confirmar Eliminación
            </DialogTitle>
          </DialogHeader>
          <div className="my-4">
            <p className="text-sm text-muted-foreground mb-4">
              El pedido pasa a la Papelera y se puede restaurar con el mismo número.
            </p>
            <label htmlFor="admin-pin" className="block text-sm font-medium mb-2">
              PIN de Administrador (requerido):
            </label>
            <Input
              id="admin-pin"
              type="password"
              placeholder="Ingresa tu PIN de admin"
              value={deletePin}
              onChange={(e) => setDeletePin(e.target.value)}
              maxLength={3}
              className="w-full"
            />
          </div>
          <div className="flex justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => {
                setShowDeleteDialog(false)
                setOrderToDelete(null)
                setDeletePin("")
              }}
            >
              Cancelar
            </Button>
            <Button
              onClick={confirmDeleteOrder}
              disabled={!deletePin || deletePin.length !== 3 || isDeleting}
              className="bg-red-600 hover:bg-red-700"
            >
              {isDeleting ? "Eliminando..." : "Eliminar Pedido"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showPinDialog} onOpenChange={setShowPinDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Verificar Identidad</DialogTitle>
            <DialogDescription>
              Ingresa tu PIN para editar el pedido #{orderToEdit?.id_pedido.toString().padStart(4, "0")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="edit-pin" className="block text-sm font-medium">
                PIN (3 dígitos)
              </label>
              <Input
                id="edit-pin"
                type="password"
                maxLength={3}
                value={editPin}
                onChange={(e) => {
                  setEditPin(e.target.value)
                  setEditPinError("")
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    verifyPinAndEdit()
                  }
                }}
                placeholder="***"
                autoFocus
                className="text-center text-2xl tracking-widest"
              />
              {editPinError && <p className="text-sm text-red-600">{editPinError}</p>}
            </div>
            <div className="flex gap-2">
              <Button onClick={verifyPinAndEdit} className="flex-1 bg-red-600 hover:bg-red-700">
                Verificar
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setShowPinDialog(false)
                  setEditPin("")
                  setEditPinError("")
                  setOrderToEdit(null)
                }}
                className="flex-1"
              >
                Cancelar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showPrintDialog} onOpenChange={setShowPrintDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Seleccionar tipo de ticket</DialogTitle>
            <DialogDescription>
              Elige qué tipo de ticket deseas imprimir para el pedido #
              {orderToPrint?.id_pedido.toString().padStart(4, "0")}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-4">
            <Button
              onClick={() => handlePrintTypeSelection("cliente")}
              className="h-auto py-4 flex flex-col items-start gap-1 bg-blue-600 hover:bg-blue-700"
            >
              <div className="flex items-center gap-2 font-semibold">
                <Printer className="h-5 w-5" />
                Ticket de Cliente
              </div>
              <span className="text-xs text-blue-100 font-normal">Con precios y totales</span>
            </Button>
            <Button
              onClick={() => handlePrintTypeSelection("cocina")}
              className="h-auto py-4 flex flex-col items-start gap-1 bg-orange-600 hover:bg-orange-700"
            >
              <div className="flex items-center gap-2 font-semibold">
                <Printer className="h-5 w-5" />
                Ticket de Cocina
              </div>
              <span className="text-xs text-orange-100 font-normal">Sin precios, con código de barras</span>
            </Button>
          </div>
          <div className="flex justify-end">
            <Button
              variant="outline"
              onClick={() => {
                setShowPrintDialog(false)
                setOrderToPrint(null)
              }}
            >
              Cancelar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
