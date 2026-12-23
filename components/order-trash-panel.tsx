"use client"

import { useCallback, useEffect, useState } from "react"
import { RotateCcw, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import { formatPrice } from "@/lib/utils"
import { formatClientFullName } from "@/lib/client-fields"

interface TrashedOrder {
  id_pedido: number
  eliminado_en: string
  nombre_cliente?: string | null
  apellido_cliente?: string | null
  total?: number | null
}

function formatDeletedAt(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date)
}

function customerName(order: TrashedOrder): string {
  return formatClientFullName(order.nombre_cliente, order.apellido_cliente)
}

export function OrderTrashPanel() {
  const { toast } = useToast()
  const [orders, setOrders] = useState<TrashedOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [restoringId, setRestoringId] = useState<number | null>(null)

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/orders/trash?t=${Date.now()}`, { cache: "no-store" })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "No se pudo cargar la papelera")
      setOrders(Array.isArray(data) ? data : [])
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "No se pudo cargar la papelera",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  const restore = async (orderId: number) => {
    setRestoringId(orderId)
    try {
      const response = await fetch(`/api/orders/${orderId}/restore`, { method: "POST" })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "No se pudo restaurar el pedido")
      toast({
        title: "Pedido restaurado",
        description: `El pedido #${String(orderId).padStart(4, "0")} volvió a la lista activa con el mismo número.`,
      })
      window.dispatchEvent(new CustomEvent("orderUpdated"))
      await load()
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "No se pudo restaurar el pedido",
        variant: "destructive",
      })
    } finally {
      setRestoringId(null)
    }
  }

  if (loading) return <p className="text-sm text-muted-foreground">Cargando papelera...</p>

  if (orders.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <Trash2 className="h-12 w-12 mx-auto mb-2 opacity-50" />
        <p>La papelera está vacía.</p>
      </div>
    )
  }

  return (
    <div className="rounded-md border overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b bg-muted/50">
            <th className="h-12 px-4 text-left font-medium text-muted-foreground">Eliminado</th>
            <th className="h-12 px-4 text-left font-medium text-muted-foreground">Número</th>
            <th className="h-12 px-4 text-left font-medium text-muted-foreground">Cliente</th>
            <th className="h-12 px-4 text-left font-medium text-muted-foreground">Total</th>
            <th className="h-12 px-4 text-left font-medium text-muted-foreground">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id_pedido} className="border-b">
              <td className="p-4">{formatDeletedAt(order.eliminado_en)}</td>
              <td className="p-4">#{String(order.id_pedido).padStart(4, "0")}</td>
              <td className="p-4">{customerName(order)}</td>
              <td className="p-4">${formatPrice(order.total ?? 0)}</td>
              <td className="p-4">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void restore(order.id_pedido)}
                  disabled={restoringId === order.id_pedido}
                >
                  <RotateCcw className="h-4 w-4 mr-2" />
                  {restoringId === order.id_pedido ? "Restaurando..." : "Restaurar"}
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
