"use client"

import { getPedidoById, getDetallePedido } from "@/lib/database"
import { TicketClient } from "./ticket-client"
import { displayKg, isUnweighedKg } from "@/lib/kg-weight"

type DetallePedido = {
  producto_nombre: string
  cantidad?: number
  precio?: number
  subtotal?: number
  observaciones?: string
  unidad_venta?: string
  vendido_por_unidad?: boolean
  peso_real?: number | string | null
}

type Pedido = {
  id_pedido: number
  hora_creacion: string
  empleado_nombre?: string
  nombre_cliente: string
  telefono_cliente: string
  direccion_cliente?: string
  observaciones?: string
  total: number
  estado: "en cocina" | "para retirar" | "para enviar" | "completado" | "cancelado"
  metodo_pago?: string
}

const formatPrice = (price?: number) => (price ? price.toFixed(0) : "0")

const formatDate = (dateString: string) =>
  new Date(dateString).toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const orderId = Number.parseInt(id)
  if (isNaN(orderId)) {
    return (
      <div className="min-h-screen bg-background p-4 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-destructive">ID de pedido inválido</h2>
        </div>
      </div>
    )
  }

  try {
    const order = await getPedidoById(orderId)
    const details = await getDetallePedido(orderId)

    if (!order) {
      return (
        <div className="min-h-screen bg-background p-4 flex items-center justify-center">
          <div className="text-center">
            <h2 className="text-xl font-semibold text-destructive">Pedido no encontrado</h2>
          </div>
        </div>
      )
    }

    const tipoLetra = order.estado === "para enviar" ? "E" : order.estado === "para retirar" ? "R" : ""
    const ticketNumber = order.id_pedido.toString().padStart(6, "0")
    const hasUnweighedKg = details.some((item) => isUnweighedKg(item))

    return (
      <>
        <div className="min-h-screen bg-gray-100 p-4 flex items-center justify-center print:p-0 print:bg-white">
          <div
            className="bg-white font-mono"
            style={{
              width: "220px",
              maxWidth: "220px",
              padding: "8px 4px",
              fontSize: "11px",
              lineHeight: "1.3",
            }}
          >
            {tipoLetra && (
              <div className="text-center mb-3">
                <div
                  style={{
                    fontSize: "120px",
                    fontWeight: "900",
                    lineHeight: "1",
                    letterSpacing: "-0.05em",
                  }}
                >
                  {tipoLetra}
                </div>
              </div>
            )}

            <div className="text-center mb-2">
              <div style={{ fontSize: "20px", fontWeight: "900", letterSpacing: "0.05em" }}>LA PECOSA</div>
              <div style={{ fontSize: "10px" }}>Rotisería & Comidas Rápidas</div>
              <div style={{ fontSize: "10px" }}>CUIT: 30-67117475-1</div>
              <div style={{ fontSize: "11px", fontWeight: "600" }}>MEJICO 569</div>
            </div>

            <div style={{ borderTop: "2px solid black", margin: "4px 0" }} />

            <div className="flex justify-between mb-1" style={{ fontSize: "11px" }}>
              <span>Fecha: {formatDate(order.hora_creacion)}</span>
              <span>Ticket Nº: {ticketNumber}</span>
            </div>

            <div style={{ borderTop: "2px solid black", margin: "4px 0" }} />

            <div className="mb-2">
              {details.map((item, index) => {
                const unweighedKg = isUnweighedKg(item)
                const cantidadLabel =
                  item.unidad_venta === "kg" && !item.vendido_por_unidad
                    ? displayKg(item).toFixed(3)
                    : item.cantidad?.toFixed(0)
                return (
                <div key={index} className="flex justify-between mb-1" style={{ fontSize: "11px" }}>
                  <span className="flex-1">
                    <span>
                      {cantidadLabel} {item.producto_nombre}
                    </span>
                    {item.observaciones?.trim() && (
                      <span className="block" style={{ fontSize: "10px", fontWeight: 600 }}>
                        ({item.observaciones})
                      </span>
                    )}
                  </span>
                  <span style={{ fontWeight: "600", marginLeft: "8px" }}>
                    {unweighedKg ? "A pesar" : `$${formatPrice(item.subtotal)}`}
                  </span>
                </div>
                )
              })}
            </div>

            <div style={{ borderTop: "2px solid black", margin: "4px 0" }} />

            <div className="flex justify-between mb-2" style={{ fontSize: "16px", fontWeight: "900" }}>
              <span>TOTAL</span>
              <span>{hasUnweighedKg ? "Pendiente" : `$${formatPrice(order.total)}`}</span>
            </div>

            <div style={{ borderTop: "2px solid black", margin: "4px 0" }} />

            <div className="mb-2" style={{ fontSize: "11px" }}>
              <span>Pago: {order.metodo_pago || "Efectivo"}</span>
            </div>

            <div className="text-center mt-3" style={{ fontSize: "11px" }}>
              <div>¡Gracias por su compra!</div>
            </div>

            {/* Client-side component for auto-print */}
            <TicketClient orderId={order.id_pedido} />
          </div>
        </div>

        <style jsx global>{`
          @media print {
            * {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              color-adjust: exact !important;
            }
            body {
              margin: 0 !important;
              padding: 0 !important;
              background: white !important;
            }
            @page {
              size: 58mm auto;
              margin: 0;
            }
            .print\\:hidden {
              display: none !important;
            }
            .print\\:p-0 {
              padding: 0 !important;
            }
            .print\\:bg-white {
              background: white !important;
            }
          }
        `}</style>
      </>
    )
  } catch (error) {
    console.error("[v0] Ticket Page (Server): Error loading order:", error)
    return (
      <div className="min-h-screen bg-background p-4 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-destructive">Error al cargar ticket</h2>
          <p className="text-sm text-muted-foreground">
            {error instanceof Error ? error.message : "Error desconocido"}
          </p>
        </div>
      </div>
    )
  }
}
