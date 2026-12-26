"use client"

import { useEffect, useMemo, useState } from "react"
import { ArrowLeft, CheckCircle, Eye, History, Package, Printer, RotateCcw, Search, Truck, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { BulkOrderStatusBar, type BulkOrderStatus } from "@/components/bulk-order-status-bar"
import { OrderDetailsDialog } from "@/components/order-details-dialog"
import { OrderHistoryButton } from "@/components/order-history-button"
import { useToast } from "@/hooks/use-toast"
import { formatClientLabelOrSplit } from "@/lib/client-fields"
import type { Pedido } from "@/lib/database"
import { getDeliveryDateValue, getDeliveryDay } from "@/lib/delivery-date"
import {
  filterHistoryOrders,
  isCancelledHistoryStatus,
  isCompletedHistoryStatus,
  sortHistoryOrders,
  summarizeFilteredHistoryOrders,
  type HistoryShiftFilter,
  type HistorySort,
  type HistoryStatusFilter,
  type HistoryTypeFilter,
} from "@/lib/order-history"
import { phoneLabel } from "@/lib/order-ids"
import { printTicket } from "@/lib/print-utils"
import { formatPrice } from "@/lib/utils"

interface OrderHistorySectionProps {
  onBack: () => void
}

function formatDeliveryLabel(order: Pedido): string {
  const value = getDeliveryDateValue(order)
  const day = getDeliveryDay(value)
  if (!day) return "-"
  const [year, month, date] = day.split("-")
  const timeMatch = value?.match(/[T ](\d{2}):(\d{2})/)
  const time = timeMatch ? ` ${timeMatch[1]}:${timeMatch[2]}` : ""
  return `${date}/${month}/${year}${time}`
}

function statusLabel(estado: string): string {
  if (isCompletedHistoryStatus(estado)) return "Completado"
  if (isCancelledHistoryStatus(estado)) return "Cancelado"
  return estado
}

export function OrderHistorySection({ onBack }: OrderHistorySectionProps) {
  const [orders, setOrders] = useState<Pedido[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState<HistoryStatusFilter>("todos")
  const [typeFilter, setTypeFilter] = useState<HistoryTypeFilter>("todos")
  const [dateFilter, setDateFilter] = useState("")
  const [shiftFilter, setShiftFilter] = useState<HistoryShiftFilter>("todos")
  const [sortBy, setSortBy] = useState<HistorySort>("recent")
  const [selectedOrder, setSelectedOrder] = useState<Pedido | null>(null)
  const [showDetails, setShowDetails] = useState(false)
  const [orderToPrint, setOrderToPrint] = useState<Pedido | null>(null)
  const [revertingId, setRevertingId] = useState<number | null>(null)
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<number>>(new Set())
  const [applyingBulkStatus, setApplyingBulkStatus] = useState(false)
  const { toast } = useToast()

  const loadOrders = async () => {
    try {
      const timestamp = Date.now()
      const response = await fetch(`/api/orders?t=${timestamp}`, {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache",
          Pragma: "no-cache",
        },
      })
      if (!response.ok) throw new Error("Error al cargar el historial de pedidos")
      const data = await response.json()
      setOrders(Array.isArray(data) ? data : [])
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "No se pudo cargar el historial de pedidos",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadOrders()
    const interval = setInterval(() => {
      void loadOrders()
    }, 10000)

    const handleFocus = () => {
      void loadOrders()
    }
    const handleOrderUpdate = () => {
      void loadOrders()
    }

    window.addEventListener("focus", handleFocus)
    window.addEventListener("orderUpdated", handleOrderUpdate)
    window.addEventListener("ordersUpdated", handleOrderUpdate)

    return () => {
      clearInterval(interval)
      window.removeEventListener("focus", handleFocus)
      window.removeEventListener("orderUpdated", handleOrderUpdate)
      window.removeEventListener("ordersUpdated", handleOrderUpdate)
    }
  }, [])

  const summary = useMemo(
    () =>
      summarizeFilteredHistoryOrders(orders, {
        type: typeFilter,
        search: searchTerm,
        date: dateFilter,
        shift: shiftFilter,
      }),
    [orders, typeFilter, searchTerm, dateFilter, shiftFilter],
  )

  const visibleOrders = useMemo(() => {
    const filtered = filterHistoryOrders(orders, {
      status: statusFilter,
      type: typeFilter,
      search: searchTerm,
      date: dateFilter,
      shift: shiftFilter,
    })
    return sortHistoryOrders(filtered, sortBy)
  }, [orders, statusFilter, typeFilter, searchTerm, dateFilter, shiftFilter, sortBy])

  useEffect(() => {
    setSelectedOrderIds(new Set())
  }, [searchTerm, statusFilter, typeFilter, dateFilter, shiftFilter, sortBy])

  const visibleOrderIds = visibleOrders.map((order) => order.id_pedido)
  const allVisibleSelected =
    visibleOrderIds.length > 0 && visibleOrderIds.every((orderId) => selectedOrderIds.has(orderId))

  const toggleOrderSelection = (orderId: number) => {
    setSelectedOrderIds((current) => {
      const next = new Set(current)
      if (next.has(orderId)) next.delete(orderId)
      else next.add(orderId)
      return next
    })
  }

  const toggleSelectAllVisible = () => {
    setSelectedOrderIds(allVisibleSelected ? new Set() : new Set(visibleOrderIds))
  }

  const clearSelection = () => {
    setSelectedOrderIds(new Set())
  }

  const clearFilters = () => {
    setSearchTerm("")
    setStatusFilter("todos")
    setTypeFilter("todos")
    setDateFilter("")
    setShiftFilter("todos")
    setSortBy("recent")
  }

  const updateOrderStatus = async (orderId: number, newStatus: string) => {
    const response = await fetch(`/api/orders/${orderId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ estado: newStatus }),
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      throw new Error(errorData.error || "Error al actualizar el pedido")
    }

    await loadOrders()
    window.dispatchEvent(new CustomEvent("orderUpdated"))
    window.dispatchEvent(new CustomEvent("ordersUpdated"))
  }

  const applyBulkStatus = async (estado: BulkOrderStatus) => {
    const orderIds = visibleOrders
      .filter((order) => selectedOrderIds.has(order.id_pedido))
      .map((order) => order.id_pedido)
    if (orderIds.length === 0) return

    setApplyingBulkStatus(true)
    try {
      const response = await fetch("/api/orders/bulk-status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderIds, estado }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload.error || "Error al actualizar los pedidos")
      }

      await loadOrders()
      window.dispatchEvent(new CustomEvent("orderUpdated"))
      window.dispatchEvent(new CustomEvent("ordersUpdated"))
      setSelectedOrderIds(new Set())
      toast({
        title: "Estados actualizados",
        description: payload.message || `${payload.count ?? orderIds.length} pedido(s) actualizado(s) a ${estado}`,
      })
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "No se pudieron actualizar los pedidos",
        variant: "destructive",
      })
    } finally {
      setApplyingBulkStatus(false)
    }
  }

  const revertToPending = async (order: Pedido) => {
    setRevertingId(order.id_pedido)
    try {
      await updateOrderStatus(order.id_pedido, "pendiente")
      toast({
        title: "Pedido reabierto",
        description: `Pedido #${order.id_pedido.toString().padStart(4, "0")} volvió a Pendiente`,
      })
      if (selectedOrder?.id_pedido === order.id_pedido) {
        setShowDetails(false)
        setSelectedOrder(null)
      }
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "No se pudo volver el pedido a pendiente",
        variant: "destructive",
      })
    } finally {
      setRevertingId(null)
    }
  }

  const handlePrintTypeSelection = async (printType: "cliente" | "cocina") => {
    if (!orderToPrint) return

    try {
      if (printType === "cliente") {
        await printTicket(orderToPrint.id_pedido, 1, true, true, false)
      } else {
        await printTicket(orderToPrint.id_pedido, 1, false, false, true)
      }

      toast({
        title: "Ticket impreso",
        description: `Ticket ${printType === "cliente" ? "de cliente" : "de cocina"} del pedido #${orderToPrint.id_pedido.toString().padStart(4, "0")} enviado a impresora`,
      })
      setOrderToPrint(null)
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Error al imprimir el ticket",
        variant: "destructive",
      })
    }
  }

  const hasActiveFilters =
    Boolean(searchTerm) ||
    statusFilter !== "todos" ||
    typeFilter !== "todos" ||
    Boolean(dateFilter) ||
    shiftFilter !== "todos" ||
    sortBy !== "recent"

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-card border-b border-border p-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={onBack}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="bg-primary/10 rounded-full p-2">
            <History className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">Historial de pedidos</h1>
            <p className="text-sm text-muted-foreground">Pedidos completados y cancelados</p>
          </div>
        </div>
      </header>

      <main className="p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total en historial</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">{summary.total}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-green-700" />
                Completados
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold text-green-700">{summary.completed}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <XCircle className="h-4 w-4 text-red-700" />
                Cancelados
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold text-red-700">{summary.cancelled}</p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <CardTitle>Filtros</CardTitle>
              {hasActiveFilters ? (
                <Button variant="outline" size="sm" onClick={clearFilters}>
                  Limpiar filtros
                </Button>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="relative md:col-span-2">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar por número, nombre, apellido o teléfono..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as HistoryStatusFilter)}
                className="h-10 px-3 border border-input bg-background rounded-md text-sm"
              >
                <option value="todos">Todos los estados</option>
                <option value="completado">Completados</option>
                <option value="cancelado">Cancelados</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as HistorySort)}
                className="h-10 px-3 border border-input bg-background rounded-md text-sm"
              >
                <option value="recent">Más recientes primero</option>
                <option value="delivery">Fecha de entrega</option>
                <option value="number">Número de pedido</option>
              </select>
              <Input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} />
              <select
                value={shiftFilter}
                onChange={(e) => setShiftFilter(e.target.value as HistoryShiftFilter)}
                className="h-10 px-3 border border-input bg-background rounded-md text-sm"
              >
                <option value="todos">Todos los turnos</option>
                <option value="morning">Mañana (8:30-13:30)</option>
                <option value="afternoon">Tarde (17:30-21:00)</option>
              </select>
            </div>

            <Tabs value={typeFilter} onValueChange={(value) => setTypeFilter(value as HistoryTypeFilter)}>
              <TabsList className="grid h-auto w-full grid-cols-1 gap-1 bg-muted/50 sm:grid-cols-3">
                <TabsTrigger value="todos">Todos</TabsTrigger>
                <TabsTrigger value="retiro" className="flex items-center gap-2">
                  <Package className="h-4 w-4" />
                  Retiro
                </TabsTrigger>
                <TabsTrigger value="envio" className="flex items-center gap-2">
                  <Truck className="h-4 w-4" />
                  Envío
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </CardContent>
        </Card>

        <BulkOrderStatusBar
          selectedCount={selectedOrderIds.size}
          visibleCount={visibleOrders.length}
          allVisibleSelected={allVisibleSelected}
          applying={applyingBulkStatus}
          onToggleSelectAll={toggleSelectAllVisible}
          onClear={clearSelection}
          onApply={applyBulkStatus}
        />

        <Card>
          <CardContent className="p-6">
            {loading ? (
              <p className="text-muted-foreground">Cargando historial...</p>
            ) : visibleOrders.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground">
                <History className="h-12 w-12 mx-auto mb-2 opacity-50" />
                <p>
                  {hasActiveFilters
                    ? "No hay pedidos en el historial con los filtros aplicados"
                    : "Todavía no hay pedidos completados o cancelados"}
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        className="h-4 w-4 cursor-pointer"
                        aria-label="Seleccionar todos"
                      />
                    </TableHead>
                    <TableHead>Pedido</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Teléfono</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Entrega</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleOrders.map((order) => (
                    <TableRow key={order.id_pedido}>
                      <TableCell>
                        <input
                          type="checkbox"
                          checked={selectedOrderIds.has(order.id_pedido)}
                          onChange={() => toggleOrderSelection(order.id_pedido)}
                          className="h-4 w-4 cursor-pointer"
                          aria-label={`Seleccionar pedido ${order.id_pedido}`}
                        />
                      </TableCell>
                      <TableCell className="font-medium">#{order.id_pedido.toString().padStart(4, "0")}</TableCell>
                      <TableCell>{formatClientLabelOrSplit(order.nombre_cliente, order.apellido_cliente)}</TableCell>
                      <TableCell>{phoneLabel(order.telefono_cliente)}</TableCell>
                      <TableCell className="capitalize">{order.tipo_pedido === "envio" ? "Envío" : "Retiro"}</TableCell>
                      <TableCell>{formatDeliveryLabel(order)}</TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                            isCompletedHistoryStatus(order.estado)
                              ? "bg-green-100 text-green-800 border-green-200"
                              : "bg-red-100 text-red-800 border-red-200"
                          }`}
                        >
                          {statusLabel(order.estado)}
                        </span>
                      </TableCell>
                      <TableCell>{order.total ? `$${formatPrice(order.total)}` : "-"}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Ver detalle"
                            onClick={() => {
                              setSelectedOrder(order)
                              setShowDetails(true)
                            }}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Imprimir ticket"
                            className="text-green-600 hover:text-green-700"
                            onClick={() => setOrderToPrint(order)}
                          >
                            <Printer className="h-4 w-4" />
                          </Button>
                          <OrderHistoryButton orderId={order.id_pedido} />
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={revertingId === order.id_pedido}
                            onClick={() => void revertToPending(order)}
                          >
                            <RotateCcw className="h-4 w-4 mr-1" />
                            {revertingId === order.id_pedido ? "Volviendo..." : "Volver a Pendiente"}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {!loading && visibleOrders.length > 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">
                Mostrando {visibleOrders.length} de {summary.total} pedidos del historial
              </p>
            ) : null}
          </CardContent>
        </Card>
      </main>

      {selectedOrder ? (
        <OrderDetailsDialog
          open={showDetails}
          onOpenChange={setShowDetails}
          order={selectedOrder}
          onStatusUpdate={(orderId, status) => {
            void updateOrderStatus(orderId, status)
              .then(() => {
                toast({
                  title: "Estado actualizado",
                  description: `Pedido #${orderId.toString().padStart(4, "0")} actualizado a ${status}`,
                })
                setShowDetails(false)
              })
              .catch((error) => {
                toast({
                  title: "Error",
                  description: error instanceof Error ? error.message : "Error al actualizar el estado del pedido",
                  variant: "destructive",
                })
              })
          }}
        />
      ) : null}

      <Dialog open={Boolean(orderToPrint)} onOpenChange={(open) => !open && setOrderToPrint(null)}>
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
              onClick={() => void handlePrintTypeSelection("cliente")}
              className="h-auto py-4 flex flex-col items-start gap-1 bg-blue-600 hover:bg-blue-700"
            >
              <div className="flex items-center gap-2 font-semibold">
                <Printer className="h-5 w-5" />
                Ticket de Cliente
              </div>
              <span className="text-xs text-blue-100 font-normal">Con precios y totales</span>
            </Button>
            <Button
              onClick={() => void handlePrintTypeSelection("cocina")}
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
            <Button variant="outline" onClick={() => setOrderToPrint(null)}>
              Cancelar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
