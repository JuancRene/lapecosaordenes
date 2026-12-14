"use client"

import type React from "react"

import { useState, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Clock,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Eye,
  Search,
  Truck,
  Package,
  Calendar,
  Edit,
  Printer,
  Trash2,
} from "lucide-react"
import type { Empleado, Pedido } from "@/lib/database"
import { useToast } from "@/hooks/use-toast"
import { OrderDetailsDialog } from "@/components/order-details-dialog"
import { formatPrice } from "@/lib/utils"
import { useRouter } from "next/navigation"
import { printTicket } from "@/lib/print-utils"
import { ordersListSearch } from "@/lib/orders-list"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { PIN_LENGTH, isAdminRole } from "@/lib/pin"

interface OrdersListProps {
  employee: Empleado
  onBack: () => void
  onEditOrder?: (orderId: number, employeeId: number) => void
  onBarcodeScanner?: () => void
  /** retiro: día de entrega. creacion: día en que se cargó el pedido (admin). */
  dateField?: "retiro" | "creacion"
  showStaffFilters?: boolean
}

export function OrdersList({
  employee,
  onBack,
  onEditOrder,
  dateField = "retiro",
  showStaffFilters = false,
}: OrdersListProps) {
  const canDeleteOrders = isAdminRole(employee.rol)
  const [orders, setOrders] = useState<Pedido[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [selectedOrder, setSelectedOrder] = useState<Pedido | null>(null)
  const [showOrderDetails, setShowOrderDetails] = useState(false)
  const [showPinDialog, setShowPinDialog] = useState(false)
  const [orderToEdit, setOrderToEdit] = useState<Pedido | null>(null)
  const [pin, setPin] = useState("")
  const [pinError, setPinError] = useState("")
  const [searchTerm, setSearchTerm] = useState("")
  const [dateFilter, setDateFilter] = useState("")
  const [shiftFilter, setShiftFilter] = useState<"todos" | "mañana" | "tarde">("todos")
  const [statusFilter, setStatusFilter] = useState("todos")
  const [employeeFilter, setEmployeeFilter] = useState("todos")
  const [employees, setEmployees] = useState<{ id: number; nombre: string }[]>([])
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [orderToDelete, setOrderToDelete] = useState<Pedido | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [showPrintDialog, setShowPrintDialog] = useState(false)
  const [orderToPrint, setOrderToPrint] = useState<Pedido | null>(null)
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<number>>(new Set())
  const [showBulkDeleteDialog, setShowBulkDeleteDialog] = useState(false)
  const [showDeleteByDateDialog, setShowDeleteByDateDialog] = useState(false)
  const [deleteDate, setDeleteDate] = useState("")
  const [isBulkDeleting, setIsBulkDeleting] = useState(false)
  const { toast } = useToast()
  const router = useRouter()

  const [sortCriteria, setSortCriteria] = useState<"id" | "fecha_retiro" | "fecha_creacion">("fecha_retiro")
  const dateFilterRef = useRef(dateFilter)
  dateFilterRef.current = dateFilter
  const dateFieldRef = useRef(dateField)
  dateFieldRef.current = dateField
  const loadOrdersRef = useRef<() => Promise<void>>(async () => {})
  const ordersRequestRef = useRef(0)

  useEffect(() => {
    void loadOrdersRef.current()
  }, [dateFilter])

  useEffect(() => {
    const refresh = () => {
      void loadOrdersRef.current()
    }
    const interval = setInterval(refresh, 10000)

    window.addEventListener("focus", refresh)
    window.addEventListener("orderUpdated", refresh)

    return () => {
      clearInterval(interval)
      window.removeEventListener("focus", refresh)
      window.removeEventListener("orderUpdated", refresh)
    }
  }, [])

  useEffect(() => {
    if (!showStaffFilters) return
    void fetch("/api/employees")
      .then((response) => (response.ok ? response.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setEmployees(data)
      })
      .catch(() => {})
  }, [showStaffFilters])

  const loadOrders = async () => {
    const requestId = ++ordersRequestRef.current
    try {
      const timestamp = new Date().getTime()
      const response = await fetch(
        `/api/orders?${ordersListSearch(dateFieldRef.current, dateFilterRef.current)}&t=${timestamp}`,
        {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache",
          Pragma: "no-cache",
        },
      })
      if (!response.ok) throw new Error("Error al cargar pedidos")

      const data = await response.json()
      if (requestId !== ordersRequestRef.current) return
      if (!Array.isArray(data)) throw new Error("Respuesta inválida")
      setOrders(data)
    } catch (error) {
      if (requestId !== ordersRequestRef.current) return
      toast({
        title: "Error",
        description: "Error al cargar los pedidos",
        variant: "destructive",
      })
    } finally {
      if (requestId === ordersRequestRef.current) setIsLoading(false)
    }
  }
  loadOrdersRef.current = loadOrders

  const updateOrderStatus = async (orderId: number, newStatus: string) => {
    try {
      const response = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ estado: newStatus }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || "Error al actualizar el pedido")
      }

      await loadOrders()
      window.dispatchEvent(new CustomEvent("ordersUpdated"))
      // </CHANGE>
      toast({
        title: "Estado actualizado",
        description: `Pedido #${orderId.toString().padStart(4, "0")} actualizado a ${newStatus}`,
      })
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Error al actualizar el estado del pedido",
        variant: "destructive",
      })
    }
  }

  const getStatusBadge = (estado: string) => {
    switch (estado) {
      case "Activo":
        return (
          <Badge variant="secondary" className="bg-blue-100 text-blue-800 border-blue-200">
            <Clock className="h-3 w-3 mr-1" />
            Activo
          </Badge>
        )
      case "En Cocina":
        return (
          <Badge variant="secondary" className="bg-orange-100 text-orange-800 border-orange-200">
            <AlertTriangle className="h-3 w-3 mr-1" />
            En Cocina
          </Badge>
        )
      case "Para Retirar":
        return (
          <Badge variant="secondary" className="bg-blue-100 text-blue-800 border-blue-200">
            <Clock className="h-3 w-3 mr-1" />
            Para Retirar
          </Badge>
        )
      case "Para Enviar":
        return (
          <Badge variant="secondary" className="bg-purple-100 text-purple-800 border-purple-200">
            <Clock className="h-3 w-3 mr-1" />
            Para Enviar
          </Badge>
        )
      case "Completado":
        return (
          <Badge variant="secondary" className="bg-green-100 text-green-800 border-green-200">
            <CheckCircle className="h-3 w-3 mr-1" />
            Completado
          </Badge>
        )
      case "Cancelado":
        return (
          <Badge variant="secondary" className="bg-gray-100 text-gray-800 border-gray-200">
            <XCircle className="h-3 w-3 mr-1" />
            Cancelado
          </Badge>
        )
      case "pendiente_confirmar":
        return (
          <Badge variant="secondary" className="bg-amber-100 text-amber-900 border-amber-200">
            <Clock className="h-3 w-3 mr-1" />
            Pendiente de confirmar
          </Badge>
        )
      default:
        return <Badge variant="outline">{estado || "Sin estado"}</Badge>
    }
  }

  const getRowClassName = (estado: string) => {
    switch (estado) {
      case "En Cocina":
        return "bg-orange-50 hover:bg-orange-100"
      case "Para Retirar":
        return "bg-blue-50 hover:bg-blue-100"
      case "Para Enviar":
        return "bg-purple-50 hover:bg-purple-100"
      case "Completado":
        return "bg-green-50 hover:bg-green-100"
      case "Cancelado":
        return "bg-gray-50 hover:bg-gray-100"
      case "pendiente_confirmar":
        return "bg-amber-50 hover:bg-amber-100"
      default:
        return "hover:bg-muted/50"
    }
  }

  const formatTime = (dateString: string) => {
    if (!dateString) return ""

    // Intentar varios formatos comunes:
    // "2025-12-11 13:30:00" -> posición 11-16
    // "2025-12-11T13:30:00" -> posición 11-16
    // "13:30:00" -> posición 0-5

    const timeMatch = dateString.match(/(\d{2}):(\d{2})/)
    if (timeMatch) {
      return `${timeMatch[1]}:${timeMatch[2]}`
    }

    return ""
  }

  const formatDate = (dateString: string) => {
    if (dateString && dateString.includes(" ") && !dateString.includes("T")) {
      const datePart = dateString.split(" ")[0]
      if (datePart) {
        const [year, month, day] = datePart.split("-")
        return `${day}/${month}`
      }
    }

    const date = new Date(dateString)

    const argentinaOffset = -3 * 60
    const localTime = new Date(date.getTime() + argentinaOffset * 60 * 1000)

    const day = localTime.getUTCDate().toString().padStart(2, "0")
    const month = (localTime.getUTCMonth() + 1).toString().padStart(2, "0")
    return `${day}/${month}`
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

  const handleViewOrder = (order: Pedido) => {
    setSelectedOrder(order)
    setShowOrderDetails(true)
  }

  const handleEditOrder = (order: Pedido) => {
    setOrderToEdit(order)
    setShowPinDialog(true)
    setPin("")
    setPinError("")
  }

  const verifyPinAndEdit = async () => {
    if (pin.length !== PIN_LENGTH) {
      setPinError(`El PIN debe tener ${PIN_LENGTH} dígitos`)
      return
    }

    try {
      const response = await fetch("/api/auth/verify-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      })
      const verifiedEmployee = await response.json().catch(() => ({}))
      if (!response.ok) {
        setPinError(verifiedEmployee.error || "PIN incorrecto")
        setPin("")
        return
      }

      setShowPinDialog(false)
      setPin("")
      setPinError("")

      if (orderToEdit) {
        sessionStorage.setItem("employeeId", verifiedEmployee.id.toString())
        sessionStorage.setItem("employeeName", verifiedEmployee.nombre)

        window.location.href = `/edit-order/${orderToEdit.id_pedido}`
      }

      toast({
        title: "Acceso concedido",
        description: `Editando pedido #${orderToEdit?.id_pedido.toString().padStart(4, "0")}`,
      })
    } catch (error) {
      console.error("Error verifying PIN:", error)
      setPinError("Error al verificar PIN")
    }
  }

  const filterOrders = (ordersList: Pedido[]) => {
    let filtered = ordersList

    if (statusFilter !== "todos") {
      filtered = filtered.filter((order) => (order.estado || "").toLowerCase() === statusFilter.toLowerCase())
    }

    if (employeeFilter !== "todos") {
      filtered = filtered.filter((order) => (order.empleado_nombre || "").toLowerCase() === employeeFilter)
    }

    if (dateFilter) {
      filtered = filtered.filter((order) => {
        const deliveryDate = dateField === "creacion" ? order.fecha || order.hora_creacion : order.fecha_retiro
        if (!deliveryDate) return false

        const orderDate = new Date(deliveryDate)
        const filterDate = new Date(dateFilter + "T00:00:00")

        return (
          orderDate.getFullYear() === filterDate.getFullYear() &&
          orderDate.getMonth() === filterDate.getMonth() &&
          orderDate.getDate() === filterDate.getDate()
        )
      })
    }

    if (shiftFilter !== "todos") {
      filtered = filtered.filter((order) => {
        const timeStr = order.fecha_retiro
        if (!timeStr) return false

        const timeDate = new Date(timeStr)
        const hour = timeDate.getHours()
        const minute = timeDate.getMinutes()
        const totalMinutes = hour * 60 + minute

        const isMorning = totalMinutes >= 510 && totalMinutes <= 810
        const isAfternoon = totalMinutes >= 1050 && totalMinutes <= 1260

        if (shiftFilter === "mañana") return isMorning
        if (shiftFilter === "tarde") return isAfternoon
        return false
      })
    }

    if (searchTerm.trim()) {
      const searchLower = searchTerm.toLowerCase().trim()
      const searchNumber = searchTerm.trim().replace(/^0+/, "")

      filtered = filtered.filter((order) => {
        const orderNumber = (order.id_pedido || 0).toString()
        const orderNumberNoZeros = orderNumber.replace(/^0+/, "")
        const clientName = (order.nombre_cliente || "").toLowerCase()
        const lastName = (order.apellido_cliente || "").toLowerCase()
        const phone = order.telefono_cliente || ""

        return (
          orderNumber.includes(searchTerm.trim()) ||
          orderNumberNoZeros.includes(searchNumber) ||
          clientName.includes(searchLower) ||
          lastName.includes(searchLower) ||
          phone.includes(searchTerm.trim())
        )
      })
    }

    return filtered
  }

  const sortedOrders = [...orders].sort((a, b) => {
    if (sortCriteria === "id") {
      return (a.id_pedido || 0) - (b.id_pedido || 0)
    }

    if (sortCriteria === "fecha_creacion") {
      const dateA = new Date(a.hora_creacion || 0).getTime()
      const dateB = new Date(b.hora_creacion || 0).getTime()
      return dateA - dateB
    }

    // Por defecto o si es "fecha_retiro"
    const getDeliveryDate = (order: Pedido) => {
      if (order.fecha_retiro) {
        return new Date(order.fecha_retiro).getTime()
      }
      if (order.fecha) {
        return new Date(order.fecha).getTime()
      }
      return new Date(order.hora_creacion || 0).getTime()
    }

    const dateA = getDeliveryDate(a)
    const dateB = getDeliveryDate(b)

    return dateA - dateB
  })

  const getActiveOrders = (ordersList: Pedido[]) => {
    return ordersList.filter(
      (order) =>
        order.estado !== "Completado" &&
        order.estado !== "completado" &&
        order.estado !== "Cancelado" &&
        order.estado !== "cancelado",
    )
  }

  const getCompletedOrders = (ordersList: Pedido[]) => {
    return ordersList.filter((order) => order.estado === "Completado" || order.estado === "completado")
  }

  const getCancelledOrders = (ordersList: Pedido[]) => {
    return ordersList.filter((order) => order.estado === "Cancelado" || order.estado === "cancelado")
  }

  const getOrdersByType = (ordersList: Pedido[], tipo: string) => {
    return ordersList.filter((order) => order.tipo_pedido === tipo)
  }

  const filteredOrders = filterOrders(sortedOrders)

  const pickupActiveOrders = getOrdersByType(getActiveOrders(filteredOrders), "retiro")
  const deliveryActiveOrders = getOrdersByType(getActiveOrders(filteredOrders), "envio")

  const pickupCompletedOrders = getOrdersByType(getCompletedOrders(filteredOrders), "retiro")
  const deliveryCompletedOrders = getOrdersByType(getCompletedOrders(filteredOrders), "envio")

  const pickupCancelledOrders = getOrdersByType(getCancelledOrders(filteredOrders), "retiro")
  const deliveryCancelledOrders = getOrdersByType(getCancelledOrders(filteredOrders), "envio")

  const formatCreatorName = (order: Pedido) => {
    if (order.origen === "online") return "Pedido online"
    if (order.empleado_nombre) {
      const creatorName = formatFullName(order.empleado_nombre)
      return creatorName || "Sin asignar"
    }

    return "Sin asignar"
  }

  const formatEditorName = (order: Pedido) => {

    if (order.empleado_editor_nombre) {
      const editorName = formatFullName(order.empleado_editor_nombre)

      return editorName || "-"
    }

    return "-"
  }

  const renderOrderCards = (ordersList: Pedido[]) => (
    <div className="space-y-3 md:hidden">
      {ordersList.map((order) => (
        <div key={order.id_pedido} className="rounded-xl border bg-card p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Pedido</p>
              <p className="text-lg font-bold text-foreground">#{(order.id_pedido || 0).toString().padStart(4, "0")}</p>
            </div>
            {order.origen === "online" && (
              <Badge variant="outline" className="border-amber-400 text-amber-800">
                Online
              </Badge>
            )}
          </div>
          <p className="mt-2 text-base font-semibold">{formatFullName(order.nombre_cliente, order.apellido_cliente)}</p>
          <p className="text-sm text-muted-foreground">{order.telefono_cliente || "Sin teléfono"}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {order.fecha_retiro ? `${formatDate(order.fecha_retiro)} · ${formatTime(order.fecha_retiro)}` : "Sin horario"}
          </p>
          <div className="mt-3 flex items-center justify-between gap-2">
            <select
              value={order.estado}
              onChange={(e) => updateOrderStatus(order.id_pedido, e.target.value)}
              className="h-11 rounded-full border bg-background px-3 text-sm"
            >
              <option value="pendiente_confirmar">Pendiente de confirmar</option>
              <option value="pendiente">Pendiente</option>
              <option value="en_cocina">En Cocina</option>
              <option value="para_retirar">Para Retirar</option>
              <option value="para_enviar">Para Enviar</option>
              <option value="completado">Completado</option>
              <option value="cancelado">Cancelado</option>
            </select>
            <p className="text-lg font-bold text-primary">
              {order.total ? `$${formatPrice(order.total)}` : "Pendiente"}
            </p>
          </div>
          {order.estado === "pendiente_confirmar" && (
            <div className="mt-3 flex gap-2">
              <Button className="h-11 flex-1" onClick={() => updateOrderStatus(order.id_pedido, "pendiente")}>
                Confirmar
              </Button>
              <Button variant="outline" className="h-11 flex-1" onClick={() => updateOrderStatus(order.id_pedido, "cancelado")}>
                Rechazar
              </Button>
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <Button variant="outline" className="h-11 flex-1" onClick={() => handleViewOrder(order)}>
              <Eye className="h-4 w-4" />
              Ver
            </Button>
            <Button variant="outline" className="h-11 flex-1" onClick={() => handleEditOrder(order)}>
              <Edit className="h-4 w-4" />
              Editar
            </Button>
            <Button variant="outline" className="h-11 w-11 p-0" onClick={() => handlePrintTicket(order)} aria-label="Imprimir">
              <Printer className="h-4 w-4" />
            </Button>
            {canDeleteOrders && (
              <Button variant="outline" className="h-11 w-11 p-0 text-red-600" onClick={() => handleDeleteOrder(order)} aria-label="Eliminar">
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  )

  const renderOrderTable = (ordersList: Pedido[], showPhone = true) => (
    <div>
      {renderOrderCards(ordersList)}
      <div className="hidden overflow-x-auto md:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-12">
              <input
                type="checkbox"
                checked={ordersList.length > 0 && ordersList.every((o) => selectedOrderIds.has(o.id_pedido))}
                onChange={(e) => {
                  if (e.target.checked) {
                    selectAllOrders(ordersList)
                  } else {
                    deselectAllOrders()
                  }
                }}
                className="cursor-pointer w-4 h-4"
              />
            </TableHead>
            <TableHead>Pedido</TableHead>
            <TableHead>Cliente</TableHead>
            {showPhone && <TableHead>Teléfono</TableHead>}
            <TableHead>Empleado</TableHead>
            <TableHead>Editor</TableHead>
            <TableHead>Creado</TableHead>
            <TableHead>Retiro/Envío</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Total</TableHead>
            <TableHead>Acciones</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ordersList.map((order) => {
            const isCompleted = order.estado === "completado" || order.estado === "Completado"
            const hasPendingPrices =
              !isCompleted &&
              order.detalles?.some((detalle: any) => {
                const isByWeight =
                  detalle.producto_tipo_precio === "peso" ||
                  detalle.producto_tipo_precio === "kilo" ||
                  detalle.tipo_precio === "peso" ||
                  detalle.tipo_precio === "kilo"

                const hasMissingData =
                  detalle.peso_real === null ||
                  detalle.peso_real === undefined ||
                  !detalle.precio ||
                  detalle.precio === 0 ||
                  detalle.subtotal === null ||
                  detalle.subtotal === undefined ||
                  detalle.subtotal === 0 ||
                  Number.isNaN(detalle.subtotal)

                return isByWeight && hasMissingData
              })

            return (
              <TableRow key={order.id_pedido} className={getRowClassName(order.estado)}>
                <TableCell>
                  <input
                    type="checkbox"
                    checked={selectedOrderIds.has(order.id_pedido)}
                    onChange={() => toggleOrderSelection(order.id_pedido)}
                    className="cursor-pointer w-4 h-4"
                  />
                </TableCell>
                <TableCell className="font-medium">#{(order.id_pedido || 0).toString().padStart(4, "0")}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <span>{formatFullName(order.nombre_cliente, order.apellido_cliente)}</span>
                    {order.origen === "online" && (
                      <Badge variant="outline" className="border-amber-400 text-amber-800">
                        Online
                      </Badge>
                    )}
                  </div>
                </TableCell>
                {showPhone && <TableCell>{order.telefono_cliente || "Sin teléfono"}</TableCell>}
                <TableCell>
                  <div className="text-sm">{formatCreatorName(order)}</div>
                </TableCell>
                <TableCell>
                  <div className="text-sm text-muted-foreground">{formatEditorName(order)}</div>
                </TableCell>
                <TableCell>
                  <div className="text-sm">
                    <div>{formatTime(order.fecha || order.fecha_pedido || order.hora_creacion)}</div>
                    <div className="text-muted-foreground">
                      {formatDate(order.fecha || order.fecha_pedido || order.hora_creacion)}
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="text-sm">
                    {order.tipo_pedido === "retiro" || order.tipo_pedido === "envio" ? (
                      order.fecha_retiro ? (
                        <>
                          <div className="font-medium text-primary">{formatTime(order.fecha_retiro)}</div>
                          <div className="text-muted-foreground">{formatDate(order.fecha_retiro)}</div>
                        </>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <select
                    value={order.estado}
                    onChange={(e) => updateOrderStatus(order.id_pedido, e.target.value)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer ${
                      order.estado === "completado" || order.estado === "Completado"
                        ? "bg-green-100 text-green-800 border-green-200"
                        : order.estado === "cancelado" || order.estado === "Cancelado"
                          ? "bg-red-100 text-red-800 border-red-200"
                          : "bg-yellow-100 text-yellow-800 border-yellow-200"
                    }`}
                  >
                    <option value="pendiente_confirmar">Pendiente de confirmar</option>
                    <option value="pendiente">Pendiente</option>
                    <option value="en_cocina">En Cocina</option>
                    <option value="para_retirar">Para Retirar</option>
                    <option value="para_enviar">Para Enviar</option>
                    <option value="completado">Completado</option>
                    <option value="cancelado">Cancelado</option>
                  </select>
                  {order.estado === "pendiente_confirmar" && (
                    <div className="mt-2 flex gap-1">
                      <Button size="sm" className="h-7 px-2 text-xs" onClick={() => updateOrderStatus(order.id_pedido, "pendiente")}>
                        Confirmar
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs"
                        onClick={() => updateOrderStatus(order.id_pedido, "cancelado")}
                      >
                        Rechazar
                      </Button>
                    </div>
                  )}
                </TableCell>
                <TableCell className="font-medium">
                  {order.estado === "pendiente" ? (
                    "-"
                  ) : hasPendingPrices ? (
                    <span className="text-amber-600 font-semibold">Pendiente</span>
                  ) : !order.total || order.total === 0 || Number.isNaN(order.total) ? (
                    <span className="text-amber-600 font-semibold">Pendiente</span>
                  ) : (
                    `$${formatPrice(order.total)}`
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => handleViewOrder(order)} title="Ver detalles">
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleEditOrder(order)}
                      title="Editar pedido"
                      className="text-primary hover:text-primary"
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handlePrintTicket(order)}
                      title="Reimprimir ticket"
                      className="text-green-600 hover:text-green-700"
                    >
                      <Printer className="h-4 w-4" />
                    </Button>
                    {canDeleteOrders && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteOrder(order)}
                        title="Eliminar pedido"
                        className="text-red-600 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      </div>
    </div>
  )

  const handlePrintTicket = async (order: Pedido) => {
    setOrderToPrint(order)
    setShowPrintDialog(true)
  }

  const handlePrintTypeSelection = async (printType: "cliente" | "cocina") => {
    if (!orderToPrint) return

    try {
      const isCompleted = orderToPrint.estado === "completado" || orderToPrint.estado === "Completado"

      if (printType === "cliente") {
        await printTicket(orderToPrint.id_pedido, 1, true, true, false)
      } else {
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

  const handleDeleteOrder = (order: Pedido) => {
    setOrderToDelete(order)
    setShowDeleteDialog(true)
  }

  const confirmDeleteOrder = async () => {
    if (!orderToDelete) return

    setIsDeleting(true)
    try {
      const response = await fetch(`/api/orders/${orderToDelete.id_pedido}`, {
        method: "DELETE",
      })

      if (response.ok) {
        toast({
          title: "Pedido eliminado",
          description: `Pedido #${orderToDelete.id_pedido.toString().padStart(4, "0")} eliminado correctamente`,
        })
        await loadOrders()
        window.dispatchEvent(new CustomEvent("ordersUpdated"))
        // </CHANGE>
        setShowDeleteDialog(false)
        setOrderToDelete(null)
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

  const toggleOrderSelection = (orderId: number) => {
    const newSelection = new Set(selectedOrderIds)
    if (newSelection.has(orderId)) {
      newSelection.delete(orderId)
    } else {
      newSelection.add(orderId)
    }
    setSelectedOrderIds(newSelection)
  }

  const selectAllOrders = (ordersList: Pedido[]) => {
    const allIds = new Set(ordersList.map((order) => order.id_pedido))
    setSelectedOrderIds(allIds)
  }

  const deselectAllOrders = () => {
    setSelectedOrderIds(new Set())
  }

  const handleBulkDelete = async () => {
    setIsBulkDeleting(true)
    try {
      const deletePromises = Array.from(selectedOrderIds).map((orderId) =>
        fetch(`/api/orders/${orderId}`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }),
      )

      const results = await Promise.all(deletePromises)
      const successCount = results.filter((r) => r.ok).length
      const failCount = results.length - successCount

      if (successCount > 0) {
        toast({
          title: "Pedidos eliminados",
          description: `${successCount} pedido(s) eliminado(s) correctamente${failCount > 0 ? `. ${failCount} fallaron.` : ""}`,
        })
        await loadOrders()
        window.dispatchEvent(new CustomEvent("ordersUpdated"))
        // </CHANGE>
        setSelectedOrderIds(new Set())
        setShowBulkDeleteDialog(false)
      } else {
        toast({
          title: "Error",
          description: "No se pudo eliminar ningún pedido",
          variant: "destructive",
        })
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Error al eliminar los pedidos",
        variant: "destructive",
      })
    } finally {
      setIsBulkDeleting(false)
    }
  }

  const handleDeleteByDate = async () => {
    if (!deleteDate) {
      toast({
        title: "Error",
        description: "Por favor selects una fecha",
        variant: "destructive",
      })
      return
    }

    setIsBulkDeleting(true)
    try {
      const response = await fetch("/api/orders/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: deleteDate,
        }),
      })

      if (response.ok) {
        const result = await response.json()
        toast({
          title: "Pedidos eliminados",
          description: `${result.count} pedido(s) eliminado(s) para la fecha ${new Date(deleteDate + "T00:00:00").toLocaleDateString("es-ES")}`,
        })
        await loadOrders()
        window.dispatchEvent(new CustomEvent("ordersUpdated"))
        // </CHANGE>
        setShowDeleteByDateDialog(false)
        setDeleteDate("")
      } else {
        const error = await response.json()
        toast({
          title: "Error",
          description: error.error || "No se pudieron eliminar los pedidos",
          variant: "destructive",
        })
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Error al eliminar pedidos por fecha",
        variant: "destructive",
      })
    } finally {
      setIsBulkDeleting(false)
    }
  }

  const OrderSection = ({
    title,
    icon,
    count,
    orders,
    emptyMessage,
    bgColor = "bg-background",
  }: {
    title: string
    icon: React.ReactNode
    count: number
    orders: Pedido[]
    emptyMessage: string
    bgColor?: string
  }) => (
    <Card
      className={`${bgColor} border-l-4 ${title.includes("Completados") ? "border-l-green-500" : "border-l-red-500"}`}
    >
      <CardHeader className="pb-3">
        <CardTitle
          className={`flex items-center gap-2 text-sm font-medium ${title.includes("Completados") ? "text-green-700" : "text-red-700"}`}
        >
          {icon}
          {title} ({count})
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        {orders.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4">{emptyMessage}</p>
        ) : (
          renderOrderTable(orders, false)
        )}
      </CardContent>
    </Card>
  )

  return (
    <div className="min-h-full bg-transparent">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-4 sm:px-6">
          <Button variant="outline" onClick={onBack} className="h-11">
            Volver
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Pedidos</h1>
            <p className="text-sm text-muted-foreground">
              {dateField === "creacion" ? "Filtrá por el día en que se cargó el pedido." : "Retiros, envíos y el estado de cada uno."}
            </p>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
        <Card className="shadow-sm">
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar por nombre, apellido o número de pedido..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 text-lg h-12"
                />
              </div>

              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  type="date"
                  placeholder="Filtrar por fecha"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="pl-10 h-12 w-48"
                />
              </div>

              {showStaffFilters && (
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-12 rounded-md border border-input bg-background px-3 text-base"
                >
                  <option value="todos">Todos los estados</option>
                  <option value="pendiente_confirmar">Pendiente de confirmar</option>
                  <option value="pendiente">Pendiente</option>
                  <option value="en_cocina">En Cocina</option>
                  <option value="para_retirar">Para Retirar</option>
                  <option value="para_enviar">Para Enviar</option>
                  <option value="completado">Completado</option>
                  <option value="cancelado">Cancelado</option>
                </select>
              )}
              {showStaffFilters && (
                <select
                  value={employeeFilter}
                  onChange={(e) => setEmployeeFilter(e.target.value)}
                  className="h-12 rounded-md border border-input bg-background px-3 text-base"
                >
                  <option value="todos">Todos los empleados</option>
                  {employees.map((person) => (
                    <option key={person.id} value={person.nombre.toLowerCase()}>
                      {person.nombre}
                    </option>
                  ))}
                </select>
              )}
              <div className="relative">
                <select
                  value={shiftFilter}
                  onChange={(e) => setShiftFilter(e.target.value as "todos" | "mañana" | "tarde")}
                  className="h-12 px-3 border border-input bg-background rounded-md text-base"
                >
                  <option value="todos">Todos los turnos</option>
                  <option value="mañana">Mañana (8:30-13:30)</option>
                  <option value="tarde">Tarde (17:30-21:00)</option>
                </select>
              </div>

              <div className="relative">
                <select
                  value={sortCriteria}
                  onChange={(e) => setSortCriteria(e.target.value as "id" | "fecha_retiro" | "fecha_creacion")}
                  className="h-12 px-3 border border-input bg-background rounded-md text-base"
                >
                  <option value="id">Ordenar por ID</option>
                  <option value="fecha_retiro">Ordenar por Fecha Entrega/Envío</option>
                  <option value="fecha_creacion">Ordenar por Fecha Creación</option>
                </select>
              </div>

              {(searchTerm || dateFilter || shiftFilter !== "todos" || statusFilter !== "todos" || employeeFilter !== "todos") && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearchTerm("")
                    setDateFilter("")
                    setShiftFilter("todos")
                    setStatusFilter("todos")
                    setEmployeeFilter("todos")
                  }}
                  className="h-12"
                >
                  Limpiar filtros
                </Button>
              )}

              {selectedOrderIds.size > 0 && (
                <div className="flex gap-2 items-center">
                  <Badge variant="secondary" className="text-sm">
                    {selectedOrderIds.size} seleccionado(s)
                  </Badge>
                  {canDeleteOrders && (
                    <Button variant="destructive" onClick={() => setShowBulkDeleteDialog(true)} className="h-12">
                      <Trash2 className="h-4 w-4 mr-2" />
                      Eliminar seleccionados
                    </Button>
                  )}
                  <Button variant="outline" onClick={deselectAllOrders} className="h-12 bg-transparent">
                    Cancelar
                  </Button>
                </div>
              )}

              {canDeleteOrders && (
                <Button
                  variant="outline"
                  onClick={() => setShowDeleteByDateDialog(true)}
                  className="h-12 border-red-300 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Eliminar por fecha
                </Button>
              )}
            </div>

            {(searchTerm || dateFilter || shiftFilter !== "todos") && (
              <div className="mt-2 flex flex-wrap gap-2 text-sm text-muted-foreground">
                {searchTerm && <span>Búsqueda: "{searchTerm}"</span>}
                {dateFilter && <span>Fecha: {new Date(dateFilter + "T00:00:00").toLocaleDateString("es-ES")}</span>}
                {shiftFilter !== "todos" && <span>Turno: {shiftFilter === "mañana" ? "Mañana" : "Tarde"}</span>}
              </div>
            )}
          </CardContent>
        </Card>

        <Tabs defaultValue="retiro" className="w-full">
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 bg-muted p-1">
            <TabsTrigger
              value="retiro"
              className="flex min-h-11 items-center gap-2 text-base data-[state=active]:bg-red-600 data-[state=active]:text-white"
            >
              <Package className="h-4 w-4" />
              Pedidos para Retirar ({pickupActiveOrders.length})
            </TabsTrigger>
            <TabsTrigger
              value="envio"
              className="flex min-h-11 items-center gap-2 text-base data-[state=active]:bg-red-600 data-[state=active]:text-white"
            >
              <Truck className="h-4 w-4" />
              Pedidos para Envío ({deliveryActiveOrders.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="retiro" className="space-y-6 mt-6">
            <Card>
              <CardContent className="p-6">
                {pickupActiveOrders.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Package className="mx-auto mb-3 h-12 w-12 text-primary/40" />
                    <p className="text-base font-medium text-foreground">
                      {searchTerm || dateFilter || shiftFilter !== "todos"
                        ? "No hay pedidos para retirar con esos filtros"
                        : "No hay pedidos para retirar"}
                    </p>
                    <p className="mt-1 text-sm">Cuando entre uno, va a aparecer acá.</p>
                  </div>
                ) : (
                  renderOrderTable(pickupActiveOrders)
                )}
              </CardContent>
            </Card>

            <OrderSection
              title="Pedidos Completados"
              icon={<CheckCircle className="h-4 w-4" />}
              count={pickupCompletedOrders.length}
              orders={pickupCompletedOrders}
              emptyMessage="No hay pedidos completados"
              bgColor="bg-green-50"
            />

            <OrderSection
              title="Pedidos Cancelados"
              icon={<XCircle className="h-4 w-4" />}
              count={pickupCancelledOrders.length}
              orders={pickupCancelledOrders}
              emptyMessage="No hay pedidos cancelados"
              bgColor="bg-red-50"
            />
          </TabsContent>

          <TabsContent value="envio" className="space-y-6 mt-6">
            <Card>
              <CardContent className="p-6">
                {deliveryActiveOrders.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Truck className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>
                      {searchTerm || dateFilter || shiftFilter !== "todos"
                        ? "No se encontraron pedidos para envío con los filtros aplicados"
                        : "No hay pedidos para envío"}
                    </p>
                  </div>
                ) : (
                  renderOrderTable(deliveryActiveOrders)
                )}
              </CardContent>
            </Card>

            <OrderSection
              title="Pedidos Completados"
              icon={<CheckCircle className="h-4 w-4" />}
              count={deliveryCompletedOrders.length}
              orders={deliveryCompletedOrders}
              emptyMessage="No hay pedidos completados"
              bgColor="bg-green-50"
            />

            <OrderSection
              title="Pedidos Cancelados"
              icon={<XCircle className="h-4 w-4" />}
              count={deliveryCancelledOrders.length}
              orders={deliveryCancelledOrders}
              emptyMessage="No hay pedidos cancelados"
              bgColor="bg-red-50"
            />
          </TabsContent>
        </Tabs>
      </main>

      {selectedOrder && (
        <OrderDetailsDialog
          open={showOrderDetails}
          onOpenChange={setShowOrderDetails}
          order={selectedOrder}
          onStatusUpdate={(orderId, status) => {
            updateOrderStatus(orderId, status)
            setShowOrderDetails(false)
          }}
        />
      )}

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
              <Label htmlFor="pin">PIN ({PIN_LENGTH} dígitos)</Label>
              <Input
                id="pin"
                type="password"
                maxLength={PIN_LENGTH}
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value)
                  setPinError("")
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
              {pinError && <p className="text-sm text-red-600">{pinError}</p>}
            </div>
            <div className="flex gap-2">
              <Button onClick={verifyPinAndEdit} className="flex-1 bg-red-600 hover:bg-red-700">
                Verificar
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setShowPinDialog(false)
                  setPin("")
                  setPinError("")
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

      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-red-600" />
              Confirmar Eliminación
            </DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que deseas eliminar el pedido #{orderToDelete?.id_pedido.toString().padStart(4, "0")}?
              Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-3 mt-4">
            <Button
              variant="outline"
              onClick={() => {
                setShowDeleteDialog(false)
                setOrderToDelete(null)
              }}
              disabled={isDeleting}
            >
              Cancelar
            </Button>
            <Button
              onClick={confirmDeleteOrder}
              disabled={isDeleting}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {isDeleting ? "Eliminando..." : "Eliminar Pedido"}
            </Button>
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

      <Dialog open={showBulkDeleteDialog} onOpenChange={setShowBulkDeleteDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-red-600" />
              Confirmar Eliminación Múltiple
            </DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que deseas eliminar {selectedOrderIds.size} pedido(s) seleccionado(s)? Esta acción no se
              puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-3 mt-4">
            <Button variant="outline" onClick={() => setShowBulkDeleteDialog(false)} disabled={isBulkDeleting}>
              Cancelar
            </Button>
            <Button
              onClick={handleBulkDelete}
              disabled={isBulkDeleting}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {isBulkDeleting ? "Eliminando..." : `Eliminar ${selectedOrderIds.size} pedido(s)`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showDeleteByDateDialog} onOpenChange={setShowDeleteByDateDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-red-600" />
              Eliminar Pedidos por Fecha
            </DialogTitle>
            <DialogDescription>
              Selecciona una fecha para eliminar todos los pedidos completados de ese día.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="delete-date">Fecha</Label>
              <Input
                id="delete-date"
                type="date"
                value={deleteDate}
                onChange={(e) => setDeleteDate(e.target.value)}
                className="w-full"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => {
                setShowDeleteByDateDialog(false)
                setDeleteDate("")
              }}
              disabled={isBulkDeleting}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleDeleteByDate}
              disabled={isBulkDeleting || !deleteDate}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {isBulkDeleting ? "Eliminando..." : "Eliminar por fecha"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
