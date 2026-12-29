"use client"

import { useState, useEffect } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Printer, X } from "lucide-react"
import { isPlaceholderPhone } from "@/lib/order-ids"
import { displayKg, isUnweighedKg } from "@/lib/kg-weight"

interface SimplePrintDialogProps {
  isOpen: boolean
  onClose: () => void
  orderId: number | null
  onReturnToStart?: () => void
}

export function SimplePrintDialog({ isOpen, onClose, orderId, onReturnToStart }: SimplePrintDialogProps) {
  const [orderData, setOrderData] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [customerAddress, setCustomerAddress] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen && orderId) {
      loadTicketContent()
    }
  }, [isOpen, orderId])

  const loadTicketContent = async () => {
    if (!orderId) return

    setLoading(true)
    try {
      const response = await fetch(`/api/orders/details/${orderId}`)
      if (response.ok) {
        const data = await response.json()
        setOrderData(data)

        if (data.order && data.order.telefono_cliente && !isPlaceholderPhone(data.order.telefono_cliente)) {
          const customerResponse = await fetch(
            `/api/customers/phone/${encodeURIComponent(data.order.telefono_cliente)}`,
          )
          if (customerResponse.ok) {
            const customer = await customerResponse.json()
            if (customer && customer.direccion) {
              setCustomerAddress(customer.direccion)
            }
          }
        }
      }
    } catch (error) {
      console.error("Error loading ticket:", error)
    } finally {
      setLoading(false)
    }
  }

  const handlePrint = () => {
    if (!orderData) return

    const fecha = new Date(orderData.order.fecha_creacion || orderData.order.hora_creacion).toLocaleDateString(
      "es-AR",
      {
        timeZone: "America/Argentina/Buenos_Aires",
      },
    )

    const tipoEntrega = orderData.order.tipo_entrega || "retiro"
    const letraGrande = tipoEntrega === "envio" ? "E" : "R"

    const total = Math.round(Number(orderData.order.total || 0))
    const hasUnweighedKg = (orderData.details || []).some((item: any) => isUnweighedKg(item))
    const totalLabel = hasUnweighedKg ? "Pendiente" : `$${total.toLocaleString("es-AR")}`

    const direccion = orderData.order.cliente_direccion || ""

    const fechaEnvio = orderData.order.fecha_envio
      ? new Date(orderData.order.fecha_envio).toLocaleString("es-AR", {
          timeZone: "America/Argentina/Buenos_Aires",
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : null

    const ticketHTML = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          <title>Ticket #${orderId}</title>
          <style>
            * {
              margin: 0;
              padding: 0;
              box-sizing: border-box;
            }
            
            body {
              width: 220px;
              font-family: 'Courier New', monospace;
              font-size: 11px;
              line-height: 1.3;
              padding: 8px;
              background: white;
            }
            
            .letra-grande {
              font-size: 120px;
              font-weight: bold;
              text-align: center;
              line-height: 1;
              margin-bottom: 8px;
            }
            
            .encabezado {
              text-align: center;
              margin-bottom: 8px;
            }
            
            .nombre-negocio {
              font-size: 18px;
              font-weight: bold;
              letter-spacing: 2px;
            }
            
            .subtitulo {
              font-size: 10px;
              margin-top: 2px;
            }
            
            .info-negocio {
              font-size: 10px;
              margin-top: 2px;
            }
            
            .separador {
              border-top: 1px solid #000;
              margin: 6px 0;
            }
            
            .info-ticket {
              display: flex;
              justify-content: space-between;
              font-size: 10px;
              margin-bottom: 6px;
            }
            
            .productos {
              margin: 6px 0;
            }
            
            .producto-item {
              display: flex;
              justify-content: space-between;
              margin-bottom: 2px;
              font-size: 10px;
              page-break-inside: avoid;
            }
            
            .producto-nombre {
              flex: 1;
              padding-right: 4px;
              word-wrap: break-word;
            }
            
            .producto-precio {
              white-space: nowrap;
              text-align: right;
            }
            
            .total {
              display: flex;
              justify-content: space-between;
              font-weight: bold;
              font-size: 14px;
              margin: 6px 0;
            }
            
            .pago {
              font-size: 10px;
              margin: 6px 0;
            }
            
            .agradecimiento {
              text-align: center;
              font-size: 10px;
              margin-top: 8px;
            }
            
            @media print {
              body {
                padding: 0;
              }
              
              /* Asegurar que el ticket nunca se corte */
              .producto-item {
                page-break-inside: avoid;
              }
              
              .productos {
                orphans: 3;
                widows: 3;
              }
            }
          </style>
        </head>
        <body>
          <div class="letra-grande">${letraGrande}</div>
          
          <div class="encabezado">
            <div class="nombre-negocio">LA PECOSA</div>
            <div class="subtitulo">Rotisería & Comidas Rápidas</div>
            <div class="info-negocio">CUIT: 30-67117475-1</div>
            <div class="info-negocio">MEJICO 569</div>
          </div>
          
          <div class="separador"></div>
          
          <div class="info-ticket">
            <span>Fecha: ${fecha}</span>
            <span>Ticket Nº: ${String(orderId).padStart(6, "0")}</span>
          </div>
          
          <div class="separador"></div>
          
          ${
            tipoEntrega === "envio" && direccion
              ? `
          <div style="font-size: 10px; margin-bottom: 6px;">
            <strong>Dirección:</strong> ${direccion}
          </div>
          ${
            fechaEnvio
              ? `
          <div style="font-size: 10px; margin-bottom: 6px;">
            <strong>Fecha y Hora de Envío:</strong> ${fechaEnvio}
          </div>
          `
              : ""
          }
          <div class="separador"></div>
          `
              : ""
          }
          
          <div class="productos">
            ${orderData.details
              .map((item: any) => {
                let cantidadDisplay = ""
                const isUnit = item.vendido_por_unidad || item.unidad_venta === "unidad"
                if (isUnit) {
                  const cantidad = Math.round(Number(item.cantidad || 0))
                  cantidadDisplay = `${cantidad}u`
                } else {
                  const pesoSolicitado = displayKg(item) || Number(item.peso || item.cantidad || 0)
                  cantidadDisplay = `${pesoSolicitado.toFixed(3)} kg`
                }
                const subtotal = Math.round(Number(item.subtotal || 0))
                const precioLabel = isUnweighedKg(item) ? "A pesar" : `$${subtotal}`
                return `
                <div class="producto-item">
                  <span class="producto-nombre">${cantidadDisplay} ${item.producto_nombre}</span>
                  <span class="producto-precio">${precioLabel}</span>
                </div>
              `
              })
              .join("")}
          </div>
          
          <div class="separador"></div>
          
          <div class="total">
            <span>TOTAL</span>
            <span>${totalLabel}</span>
          </div>
          
          <div class="separador"></div>
          
          <div class="pago">Pago: ${orderData.order.metodo_pago || "Efectivo"}</div>
          
          <div class="agradecimiento">¡Gracias por su compra!</div>
        </body>
      </html>
    `

    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.right = "0"
    iframe.style.bottom = "0"
    iframe.style.width = "0"
    iframe.style.height = "0"
    iframe.style.border = "none"
    document.body.appendChild(iframe)

    const iframeDoc = iframe.contentWindow?.document
    if (iframeDoc) {
      iframeDoc.open()
      iframeDoc.write(ticketHTML)
      iframeDoc.close()

      iframe.onload = () => {
        iframe.contentWindow?.focus()
        iframe.contentWindow?.print()

        // Eliminar iframe después de imprimir
        setTimeout(() => {
          document.body.removeChild(iframe)
        }, 100)
      }
    }

    onClose()
    setTimeout(() => {
      onReturnToStart?.()
    }, 500)
  }

  const handleSkipPrint = () => {
    onClose()
    onReturnToStart?.()
  }

  const renderPreview = () => {
    if (!orderData) return null

    const fecha = new Date(orderData.order.fecha_creacion || orderData.order.hora_creacion).toLocaleDateString(
      "es-AR",
      {
        timeZone: "America/Argentina/Buenos_Aires",
      },
    )

    const tipoEntrega = orderData.order.tipo_entrega || "retiro"
    const letraGrande = tipoEntrega === "envio" ? "E" : "R"
    const total = Math.round(Number(orderData.order.total || 0))
    const hasUnweighedKg = (orderData.details || []).some((item: any) => isUnweighedKg(item))
    const totalLabel = hasUnweighedKg ? "Pendiente" : `$${total.toLocaleString("es-AR")}`

    const direccion = orderData.order.cliente_direccion || ""

    const fechaEnvio = orderData.order.fecha_envio
      ? new Date(orderData.order.fecha_envio).toLocaleString("es-AR", {
          timeZone: "America/Argentina/Buenos_Aires",
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : null

    return (
      <div
        style={{
          width: "220px",
          fontFamily: "Courier New, monospace",
          fontSize: "11px",
          lineHeight: "1.3",
          padding: "8px",
          background: "white",
          border: "1px solid #ddd",
          margin: "0 auto",
        }}
      >
        <div style={{ fontSize: "80px", fontWeight: "bold", textAlign: "center", lineHeight: "1" }}>{letraGrande}</div>

        <div style={{ textAlign: "center", marginTop: "8px" }}>
          <div style={{ fontSize: "16px", fontWeight: "bold", letterSpacing: "2px" }}>LA PECOSA</div>
          <div style={{ fontSize: "9px" }}>Rotisería & Comidas Rápidas</div>
          <div style={{ fontSize: "9px" }}>CUIT: 30-67117475-1</div>
          <div style={{ fontSize: "9px" }}>MEJICO 569</div>
        </div>

        <div style={{ borderTop: "1px solid #000", margin: "6px 0" }}></div>

        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "9px" }}>
          <span>Fecha: {fecha}</span>
          <span>Ticket Nº: {String(orderId).padStart(6, "0")}</span>
        </div>

        <div style={{ borderTop: "1px solid #000", margin: "6px 0" }}></div>

        {tipoEntrega === "envio" && direccion && (
          <>
            <div style={{ fontSize: "9px", marginBottom: "6px" }}>
              <strong>Dirección:</strong> {direccion}
            </div>
            {fechaEnvio && (
              <div style={{ fontSize: "9px", marginBottom: "6px" }}>
                <strong>Fecha y Hora de Envío:</strong> {fechaEnvio}
              </div>
            )}
            <div style={{ borderTop: "1px solid #000", margin: "6px 0" }}></div>
          </>
        )}

        <div>
          {orderData.details.map((item: any, index: number) => {
            let cantidadDisplay = ""
            const isUnit = item.vendido_por_unidad || item.unidad_venta === "unidad"
            if (isUnit) {
              const cantidad = Math.round(Number(item.cantidad || 0))
              cantidadDisplay = `${cantidad}u`
            } else {
              const pesoSolicitado = displayKg(item) || Number(item.peso || item.cantidad || 0)
              cantidadDisplay = `${pesoSolicitado.toFixed(3)} kg`
            }
            const subtotal = Math.round(Number(item.subtotal || 0))
            const unweighedKg = isUnweighedKg(item)
            return (
              <div
                key={index}
                style={{ display: "flex", justifyContent: "space-between", fontSize: "9px", marginBottom: "2px" }}
              >
                <span>
                  {cantidadDisplay} {item.producto_nombre}
                </span>
                <span>{unweighedKg ? "A pesar" : `$${subtotal}`}</span>
              </div>
            )
          })}
        </div>

        <div style={{ borderTop: "1px solid #000", margin: "6px 0" }}></div>

        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: "bold", fontSize: "12px" }}>
          <span>TOTAL</span>
          <span>{totalLabel}</span>
        </div>

        <div style={{ borderTop: "1px solid #000", margin: "6px 0" }}></div>

        <div style={{ fontSize: "9px" }}>Pago: {orderData.order.metodo_pago || "Efectivo"}</div>

        <div style={{ textAlign: "center", fontSize: "9px", marginTop: "8px" }}>¡Gracias por su compra!</div>
      </div>
    )
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            Ticket de Pedido #{orderId}
            <Button variant="ghost" size="sm" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {loading ? (
            <div className="text-center py-8">Cargando ticket...</div>
          ) : (
            <>
              <div className="bg-gray-50 p-4 rounded-lg max-h-[600px] overflow-y-auto flex justify-center">
                {renderPreview()}
              </div>

              <div className="flex gap-2">
                <Button onClick={handlePrint} className="flex-1 bg-red-600 hover:bg-red-700 text-white">
                  <Printer className="h-4 w-4 mr-2" />
                  Imprimir
                </Button>
                <Button
                  variant="outline"
                  onClick={handleSkipPrint}
                  className="border-red-600 text-red-600 hover:bg-red-50 bg-transparent"
                >
                  No Imprimir
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
