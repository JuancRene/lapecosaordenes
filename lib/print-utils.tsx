import { phoneLabel } from "./order-ids"
import { asClientTextTrimmed, formatClientLabelOrSplit } from "./client-fields"
import { getDeliveryTimestampText } from "./delivery-date"
import { displayKg, isUnweighedKg } from "./kg-weight"

function ticketClientName(order: {
  nombre_cliente?: unknown
  apellido_cliente?: unknown
  cliente_nombre?: unknown
}): string {
  const nombre = asClientTextTrimmed(order.nombre_cliente) || asClientTextTrimmed(order.cliente_nombre)
  return formatClientLabelOrSplit(nombre, order.apellido_cliente).toUpperCase()
}

// Utility function to parse date strings as local time without timezone conversion
function parseLocalDateTime(dateString: string): Date {
  if (!dateString) return new Date()

  // Remove 'Z' or timezone info if present to prevent UTC interpretation
  const cleanString = dateString
    .replace("Z", "")
    .replace(/[+-]\d{2}:\d{2}$/, "")
    .trim()

  // Parse components from either ISO format (YYYY-MM-DDTHH:MM:SS) or PostgreSQL format (YYYY-MM-DD HH:MM:SS)
  // Also handles short format (YYYY-MM-DDTHH:MM)
  const parts = cleanString
    .replace("T", " ")
    .split(/[- :]/)
    .map((p) => Number.parseInt(p, 10))

  // Create Date using local time components (month is 0-indexed in JavaScript)
  // This ensures the date is always interpreted as local time, regardless of browser
  const date = new Date(
    parts[0], // year
    parts[1] - 1, // month (0-indexed)
    parts[2], // day
    parts[3] || 0, // hours
    parts[4] || 0, // minutes
    parts[5] || 0, // seconds
    0, // milliseconds
  )

  return date
}

export interface TicketDeliverySchedule {
  fechaFormateada: string
  horaFormateada: string
  isEnvio: boolean
}

function isEnvioOrder(tipoPedido: unknown): boolean {
  return tipoPedido === "envio" || tipoPedido === "ENVÍO A DOMICILIO"
}

/** Fecha/hora programada del ticket: envío usa fecha_envio; retiro usa fecha_retiro. */
export function formatTicketDeliverySchedule(order: {
  tipo_pedido?: unknown
  fecha_retiro?: unknown
  fecha_envio?: unknown
}): TicketDeliverySchedule {
  const isEnvio = isEnvioOrder(order.tipo_pedido)
  const raw = isEnvio
    ? getDeliveryTimestampText(order.fecha_envio) || getDeliveryTimestampText(order.fecha_retiro)
    : getDeliveryTimestampText(order.fecha_retiro)

  if (!raw) {
    return { fechaFormateada: "", horaFormateada: "", isEnvio }
  }

  const fechaEntrega = parseLocalDateTime(raw)
  const fechaFormateada = fechaEntrega.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
  const horaFormateada =
    order.tipo_pedido === "retiro"
      ? fechaEntrega.getHours() < 14
        ? "Turno mañana"
        : "Turno tarde"
      : `${fechaEntrega.getHours().toString().padStart(2, "0")}:${fechaEntrega.getMinutes().toString().padStart(2, "0")}`

  return { fechaFormateada, horaFormateada, isEnvio }
}

// Helper function to fetch order details with retry logic
async function fetchOrderDetailsWithRetry(
  orderId: number,
  expectedSubtotals?: Map<number, number>,
  maxRetries = 3,
  delay = 500,
): Promise<{ order: any; details: any[] }> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(`/api/orders/${orderId}`)
      if (!response.ok) {
        throw new Error(`Failed to fetch order: ${response.statusText}`)
      }

      const data = await response.json()

      // If we have expected subtotals, verify the data is up-to-date
      if (expectedSubtotals && data.details) {
        let allMatch = true
        for (const detail of data.details) {
          const expectedSubtotal = expectedSubtotals.get(detail.id_detalle)
          if (expectedSubtotal !== undefined && Math.abs(detail.subtotal - expectedSubtotal) > 0.01) {
            allMatch = false
            break
          }
        }

        // If data doesn't match and we have retries left, wait and try again
        if (!allMatch && attempt < maxRetries) {
          console.log(`[v0] Data mismatch on attempt ${attempt}, retrying...`)
          await new Promise((resolve) => setTimeout(resolve, delay * attempt))
          continue
        }
      }

      return data
    } catch (error) {
      if (attempt === maxRetries) {
        throw error
      }
      console.log(`[v0] Fetch failed on attempt ${attempt}, retrying...`)
      await new Promise((resolve) => setTimeout(resolve, delay * attempt))
    }
  }

  throw new Error("Failed to fetch order details after retries")
}

// Utility function to generate ticket HTML
export async function generateTicketHTML(
  orderId: number,
  copies = 1,
  forClient = false,
  clientPrices = false,
  showBarcode = true,
  showPrices = true,
  expectedSubtotals?: Map<number, number>,
): Promise<string> {
  const { order, details } = await fetchOrderDetailsWithRetry(orderId, expectedSubtotals)

  const filteredDetails = details.filter((item: any) => item.id_producto !== 999)

  const fechaPedido = order.hora_creacion ? parseLocalDateTime(order.hora_creacion) : new Date()

  const fechaFormateada = fechaPedido.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })

  const horaFormateada = `${fechaPedido.getHours().toString().padStart(2, "0")}:${fechaPedido.getMinutes().toString().padStart(2, "0")}`

  const isEnvio = isEnvioOrder(order.tipo_pedido)

  const deliveryCost = Number(order.costo_envio || 0)

  // Tickets never print prices, neither internal nor client.
  showPrices = false
  clientPrices = false

  const totalPedido =
    showPrices || clientPrices
      ? filteredDetails.reduce((sum: number, item: any) => sum + (Number(item.subtotal) || 0), 0) +
        (isEnvio ? deliveryCost : 0)
      : 0

  const creatorName =
    order.empleado_creador_nombre ||
    order.empleado_nombre ||
    order.nombre_empleado ||
    order.creator_name ||
    "Desconocido"

  const wasEdited = order.id_empleado_editor !== null && order.id_empleado_editor !== undefined
  const editorName = order.empleado_editor_nombre || order.nombre_empleado_editor || order.editor_name || "Desconocido"

  const tomadoPorTelefono = order.tomado_por_telefono === true

  const metodoPago = order.metodo_pago || "efectivo"
  const metodoPagoDisplay = metodoPago.charAt(0).toUpperCase() + metodoPago.slice(1)

  const { fechaFormateada: fechaRetiroFormateada, horaFormateada: horaRetiroFormateada } =
    formatTicketDeliverySchedule(order)

  const getClientValue = (value1: any, value2: any, defaultValue = "N/A") => {
    const val1 = typeof value1 === "string" ? value1.trim() : ""
    const val2 = typeof value2 === "string" ? value2.trim() : ""
    return val1 || val2 || defaultValue
  }

  const clientName = ticketClientName(order)

  const clientPhone = phoneLabel(getClientValue(order.telefono_cliente, order.cliente_telefono, ""))

  let clientAddress = ""
  if (isEnvio) {
    const calle = order.cliente_calle || ""
    const numero = order.cliente_numero_calle || ""
    const direccion = order.cliente_direccion || order.direccion_cliente || ""

    console.log("[v0] Generando ticket para pedido de envío #", orderId)
    console.log("[v0] Datos de dirección disponibles:", {
      cliente_calle: order.cliente_calle,
      cliente_numero_calle: order.cliente_numero_calle,
      cliente_direccion: order.cliente_direccion,
      direccion_cliente: order.direccion_cliente,
      cliente_piso: order.cliente_piso,
      cliente_departamento: order.cliente_departamento,
      tipo_pedido: order.tipo_pedido,
      telefono_cliente: order.telefono_cliente,
    })

    if (calle && numero) {
      clientAddress = `${calle} ${numero}`
    } else if (direccion) {
      clientAddress = direccion
    } else if (calle) {
      clientAddress = calle
    }

    console.log("[v0] clientAddress construido:", clientAddress)
  }

  const clientPiso = order.cliente_piso || order.piso_cliente || ""
  const clientDpto = order.cliente_departamento || order.departamento_cliente || ""

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8">
        <title>Ticket #${orderId.toString().padStart(4, "0")}</title>
        <style>
          @media print {
            @page {
              size: 80mm auto;
              margin: 0;
            }
            body {
              margin: 0;
              padding: 0;
            }
            .page-break {
              page-break-after: always;
            }
          }
          body {
            font-family: 'Courier New', monospace;
            width: 80mm;
            margin: 0 auto;
            padding: 5mm;
            font-size: 18px;
            line-height: 1.3;
            font-weight: bold;
          }
          .ticket {
            margin-bottom: 10mm;
          }
          .tipo-letra {
            font-size: 102px;
            font-weight: bold;
            text-align: center;
            line-height: 0.9;
            margin: 0 0 5px 0;
          }
          .header {
            text-align: center;
            margin-bottom: 5px;
            border-bottom: 2px dashed #000;
            padding-bottom: 5px;
          }
          .title {
            font-size: 26px;
            font-weight: bold;
            margin-bottom: 2px;
          }
          .subtitle {
            font-size: 16px;
            font-weight: bold;
            margin-bottom: 2px;
          }
          .order-info {
            margin: 5px 0;
            padding: 5px 0;
            border-bottom: 2px dashed #000;
          }
          .row {
            display: flex;
            justify-content: space-between;
            margin: 3px 0;
            font-size: 16px;
            font-weight: bold;
          }
          .order-number {
            font-size: 24px;
            font-weight: bold;
          }
          .section {
            margin: 8px 0;
            padding: 5px 0;
            border-bottom: 1px dashed #000;
          }
          .client-name {
            font-size: 20px;
            font-weight: bold;
          }
          .item {
            margin: 6px 0;
            padding: 4px 0;
          }
          .item-name {
            font-weight: bold;
            font-size: 20px;
            margin-bottom: 2px;
          }
          .item-details {
            font-size: 15px;
            font-weight: bold;
            color: #333;
            margin: 2px 0;
          }
          .item-price {
            display: flex;
            justify-content: space-between;
            font-size: 16px;
            font-weight: bold;
            margin-top: 2px;
          }
          .pending-badge {
            color: #f59e0b;
            font-weight: bold;
          }
          .total-section {
            margin: 8px 0;
            padding: 8px 0;
            border-top: 2px solid #000;
            border-bottom: 2px solid #000;
          }
          .total-row {
            display: flex;
            justify-content: space-between;
            font-size: 20px;
            font-weight: bold;
          }
          .footer {
            text-align: center;
            margin-top: 8px;
            font-size: 15px;
            font-weight: bold;
          }
          .barcode-container {
            text-align: center;
            margin-top: 8px;
          }
          .barcode-container img {
            width: 80%;
            max-width: 80%;
            height: 60px;
            object-fit: contain;
          }
          .employee-info {
            margin: 8px 0;
            padding: 8px;
            background-color: #f8f9fa;
            border: 1px solid #dee2e6;
            border-radius: 4px;
            font-size: 15px;
          }
          .employee-row {
            margin: 3px 0;
            font-weight: bold;
          }
          .phone-notice {
            padding: 8px;
            margin: 8px 0;
            text-align: center;
            font-weight: bold;
            font-size: 18px;
          }
        </style>
      </head>
      <body>
        ${Array.from({ length: copies })
          .map(
            () => `
          <div class="ticket">

            ${
              isEnvio
                ? `
            <div class="tipo-letra">E</div>
            `
                : ""
            }

            <div class="order-info">
              <div class="row">
                <span>Pedido #:</span>
                <span class="order-number">${orderId.toString().padStart(4, "0")}</span>
              </div>
              <div class="row">
                <span>Fecha:</span>
                <span>${fechaFormateada}</span>
              </div>
              <div class="row">
                <span>Hora:</span>
                <span>${horaFormateada}</span>
              </div>
              <div class="row">
                <span>Vendedor:</span>
                <span>${(order as any).vendedor_numero || "-"}</span>
              </div>
            </div>

            ${
              tomadoPorTelefono
                ? `
            <div class="phone-notice">
              PEDIDO TOMADO POR TELÉFONO
            </div>
            `
                : ""
            }

            <div class="section">
              <div class="row">
                <span>Cliente:</span>
                <span class="client-name">${clientName}</span>
              </div>
              <div class="row">
                <span>Teléfono:</span>
                <span>${clientPhone}</span>
              </div>
              ${
                clientAddress
                  ? `
              <div class="row">
                <span>Dirección:</span>
                <span>${clientAddress}</span>
              </div>
              `
                  : ""
              }
              ${
                clientPiso
                  ? `
              <div class="row">
                <span>Piso:</span>
                <span>${clientPiso}</span>
              </div>
              `
                  : ""
              }
              ${
                clientDpto
                  ? `
              <div class="row">
                <span>Dpto:</span>
                <span>${clientDpto}</span>
              </div>
              `
                  : ""
              }
              <div class="row">
                <span>Tipo:</span>
                <span>${order.tipo_pedido === "envio" ? "ENVÍO A DOMICILIO" : "RETIRO EN LOCAL"}</span>
              </div>
              ${
                isEnvio
                  ? `
              <div class="row">
                <span>Método de Pago:</span>
                <span>${metodoPagoDisplay}</span>
              </div>
              `
                  : ""
              }
              ${
                fechaRetiroFormateada
                  ? isEnvio
                    ? `
              <div class="row" style="margin-top: 8px; padding-top: 8px; border-top: 1px dashed #000;">
                <span>Fecha de envío:</span>
                <span>${fechaRetiroFormateada}</span>
              </div>
              <div class="row">
                <span>Hora de envío:</span>
                <span>${horaRetiroFormateada}</span>
              </div>
              `
                    : `
              <div class="row" style="margin-top: 8px; padding-top: 8px; border-top: 1px dashed #000;">
                <span style="font-weight: bold;">Retiro programado:</span>
              </div>
              <div class="row">
                <span>${fechaRetiroFormateada}</span>
                <span>${horaRetiroFormateada}</span>
              </div>
              `
                  : ""
              }
            </div>

            <div class="section">
              <div style="font-weight: bold; margin-bottom: 4px; font-size: 18px;">PRODUCTOS:</div>
              ${filteredDetails
                .map((item: any) => {
                  const isUnit = item.vendido_por_unidad || item.unidad_venta === "unidad"
                  const unidadDisplay = isUnit ? "U" : "KG"
                  const productName = (item.producto_nombre || "PRODUCTO").toUpperCase()
                  const cantidad = Number(item.cantidad || 0)
                  const kgCantidad = isUnit ? cantidad : displayKg(item)
                  const quantityDisplay = `${isUnit ? Math.round(cantidad) : kgCantidad.toFixed(2)} ${unidadDisplay}`

                  const subtotal = Number(item.subtotal || 0)
                  const precio = Number(item.precio || 0)
                  const unweighedKg = isUnweighedKg(item)

                  let isItemPending = unweighedKg
                  if (subtotal === 0 || precio === 0 || !Number.isFinite(subtotal) || !Number.isFinite(precio))
                    isItemPending = true

                  return `
                <div class="item">
                  <div class="item-name">${quantityDisplay} ${productName}</div>
                  ${item.observaciones ? `<div class="item-details">Obs: ${item.observaciones.toUpperCase()}</div>` : ""}
                  ${
                    showPrices && !unweighedKg
                      ? `
                  <div class="item-price">
                    <span>Total:</span>
                    <span style="font-weight: bold;">
                      $${subtotal.toFixed(2)}
                    </span>
                  </div>
                  `
                      : showPrices && isItemPending
                        ? `
                  <div class="item-price">
                    <span>Total:</span>
                    <span style="font-weight: bold;">A pesar</span>
                  </div>
                  `
                      : ""
                  }
                </div>
              `
                })
                .join("")}
              
              ${
                isEnvio && showPrices
                  ? `
              <div class="item" style="border-top: 1px dashed #000; padding-top: 4px; margin-top: 4px;">
                <div class="item-name">COSTO DE ENVÍO</div>
                <div class="item-details">ENVÍO A DOMICILIO</div>
                <div class="item-price">
                  <span>Total:</span>
                  <span style="font-weight: bold;">$${(deliveryCost || 0).toFixed(2)}</span>
                </div>
              </div>
              `
                  : ""
              }
            </div>

            ${
              order.observaciones
                ? `
            <div class="section">
              <div style="font-weight: bold; font-size: 18px;">OBSERVACIONES:</div>
              <div style="font-size: 16px; font-weight: bold; margin-top: 2px;">${order.observaciones.toUpperCase()}</div>
            </div>
            `
                : ""
            }

            ${
              showPrices
                ? `
            <div class="total-section">
              <div class="total-row">
                <span>TOTAL:</span>
                <span style="font-weight: bold;">
                  $${totalPedido.toFixed(2)}
                </span>
              </div>
            </div>
            `
                : ""
            }

            <div class="employee-info">
              <div class="employee-row">Creado por: ${creatorName}</div>
              ${wasEdited ? `<div class="employee-row" style="margin-top: 4px;">Editado por: ${editorName}</div>` : ""}
            </div>


            ${
              showBarcode && !forClient
                ? `
            <div class="barcode-container">
              <img src="https://bwipjs-api.metafloor.com/?bcid=code128&text=${orderId.toString().padStart(4, "0")}&scale=3&height=16&includetext" alt="Código de barras" onerror="this.style.display='none'" />
            </div>
            `
                : ""
            }

            ${forClient ? '<div style="text-align: center; font-size: 11px; margin-top: 12px;">TICKET NO VALIDO COMO FACTURA</div>' : ""}
          </div>
        `,
          )
          .join("")}
      </body>
    </html>
  `
}

// Mock function to simulate fetching order data with details
async function getPedidoWithDetails(orderId: number): Promise<any> {
  // Simulate fetching data from an API
  return {
    order: {
      id: orderId,
      estado: "pendiente",
      hora_creacion: "2023-10-01T12:00:00",
      tipo_pedido: "envio",
      costo_envio: 100,
      empleado_creador_nombre: "Juan",
      cliente_nombre: "Pedro",
      cliente_telefono: "123456789",
      cliente_calle: "Av. Siempre Viva",
      cliente_numero_calle: "123",
      observaciones: "Sin observaciones",
    },
    details: [
      { id_detalle: 1, producto_nombre: "Producto 1", cantidad: 1, subtotal: 50, precio: 50 },
      { id_detalle: 2, producto_nombre: "Producto 2", cantidad: 2, subtotal: 100, precio: 50 },
    ],
  }
}

// Export function to print ticket with order ID
export async function printTicket(
  orderId: number,
  copies = 1,
  forClient = false,
  clientPrices = false,
  showBarcode = true,
  showPrices = true,
  expectedSubtotals?: Map<number, number>,
): Promise<void> {
  const html = await generateTicketHTML(
    orderId,
    copies,
    forClient,
    clientPrices,
    showBarcode,
    showPrices,
    expectedSubtotals,
  )
  const printWindow = window.open("", "_blank")
  if (printWindow) {
    printWindow.document.write(html)
    printWindow.document.close()
    printWindow.print()
  }
}

// Export function to print ticket with raw data
export async function printTicketWithData(
  order: any,
  details: any[],
  copies = 1,
  forClient = false,
  clientPrices = false,
  showBarcode = true,
  showPrices = true,
): Promise<void> {
  const html = await generateTicketHTMLFromData(order, details, copies, forClient, clientPrices, showBarcode, showPrices)
  const printWindow = window.open("", "_blank")
  if (printWindow) {
    printWindow.document.write(html)
    printWindow.document.close()
    printWindow.print()
  }
}

// Generate ticket HTML directly from order and details data
export async function generateTicketHTMLFromData(
  order: any,
  details: any[],
  copies = 1,
  forClient = false,
  clientPrices = false,
  showBarcode = true,
  showPrices = true,
): Promise<string> {
  const filteredDetails = details.filter((item: any) => item.id_producto !== 999)
  const orderId = order.id_pedido || order.id

  const fechaPedido = order.hora_creacion ? parseLocalDateTime(order.hora_creacion) : new Date()

  const fechaFormateada = fechaPedido.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })

  const horaFormateada = `${fechaPedido.getHours().toString().padStart(2, "0")}:${fechaPedido.getMinutes().toString().padStart(2, "0")}`

  const isEnvio = isEnvioOrder(order.tipo_pedido)

  const deliveryCost = Number(order.costo_envio || 0)

  // Tickets never print prices, neither internal nor client.
  showPrices = false
  clientPrices = false

  const totalPedido =
    showPrices || clientPrices
      ? filteredDetails.reduce((sum: number, item: any) => sum + (Number(item.subtotal) || 0), 0) +
        (isEnvio ? deliveryCost : 0)
      : 0

  const creatorName =
    order.empleado_creador_nombre ||
    order.empleado_nombre ||
    order.nombre_empleado ||
    order.creator_name ||
    "Desconocido"

  const wasEdited = order.id_empleado_editor !== null && order.id_empleado_editor !== undefined
  const editorName = order.empleado_editor_nombre || order.nombre_empleado_editor || order.editor_name || "Desconocido"

  const tomadoPorTelefono = order.tomado_por_telefono === true

  const metodoPago = order.metodo_pago || "efectivo"
  const metodoPagoDisplay = metodoPago.charAt(0).toUpperCase() + metodoPago.slice(1)

  const { fechaFormateada: fechaRetiroFormateada, horaFormateada: horaRetiroFormateada } =
    formatTicketDeliverySchedule(order)

  const getClientValue = (value1: any, value2: any, defaultValue = "N/A") => {
    const val1 = typeof value1 === "string" ? value1.trim() : ""
    const val2 = typeof value2 === "string" ? value2.trim() : ""
    return val1 || val2 || defaultValue
  }

  const clientName = ticketClientName(order)

  const clientPhone = phoneLabel(getClientValue(order.telefono_cliente, order.cliente_telefono, ""))

  let clientAddress = ""
  if (isEnvio) {
    const calle = order.cliente_calle || ""
    const numero = order.cliente_numero_calle || ""
    const direccion = order.cliente_direccion || order.direccion_cliente || ""

    if (calle && numero) {
      clientAddress = `${calle} ${numero}`
    } else if (direccion) {
      clientAddress = direccion
    } else if (calle) {
      clientAddress = calle
    }
  }

  const clientPiso = order.cliente_piso || order.piso_cliente || ""
  const clientDpto = order.cliente_departamento || order.departamento_cliente || ""

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8">
        <title>Ticket #${orderId.toString().padStart(4, "0")}</title>
        <style>
          @media print {
            @page {
              size: 80mm auto;
              margin: 0;
            }
            body {
              margin: 0;
              padding: 0;
            }
            .page-break {
              page-break-after: always;
            }
          }
          body {
            font-family: 'Courier New', monospace;
            width: 80mm;
            margin: 0 auto;
            padding: 5mm;
            font-size: 18px;
            line-height: 1.3;
            font-weight: bold;
          }
          .ticket {
            margin-bottom: 10mm;
          }
          .tipo-letra {
            font-size: 102px;
            font-weight: bold;
            text-align: center;
            line-height: 0.9;
            margin: 0 0 5px 0;
          }
          .header {
            text-align: center;
            margin-bottom: 5px;
            border-bottom: 2px dashed #000;
            padding-bottom: 5px;
          }
          .title {
            font-size: 26px;
            font-weight: bold;
            margin-bottom: 2px;
          }
          .subtitle {
            font-size: 16px;
            font-weight: bold;
            margin-bottom: 2px;
          }
          .order-info {
            margin: 5px 0;
            padding: 5px 0;
            border-bottom: 2px dashed #000;
          }
          .row {
            display: flex;
            justify-content: space-between;
            margin: 3px 0;
            font-size: 16px;
            font-weight: bold;
          }
          .order-number {
            font-size: 24px;
            font-weight: bold;
          }
          .section {
            margin: 8px 0;
            padding: 5px 0;
            border-bottom: 1px dashed #000;
          }
          .client-name {
            font-size: 20px;
            font-weight: bold;
          }
          .item {
            margin: 6px 0;
            padding: 4px 0;
          }
          .item-name {
            font-weight: bold;
            font-size: 20px;
            margin-bottom: 2px;
          }
          .item-details {
            font-size: 15px;
            font-weight: bold;
            color: #333;
            margin: 2px 0;
          }
          .item-price {
            display: flex;
            justify-content: space-between;
            font-size: 16px;
            font-weight: bold;
            margin-top: 2px;
          }
          .pending-badge {
            color: #f59e0b;
            font-weight: bold;
          }
          .total-section {
            margin: 8px 0;
            padding: 8px 0;
            border-top: 2px solid #000;
            border-bottom: 2px solid #000;
          }
          .total-row {
            display: flex;
            justify-content: space-between;
            font-size: 20px;
            font-weight: bold;
          }
          .footer {
            text-align: center;
            margin-top: 8px;
            font-size: 15px;
            font-weight: bold;
          }
          .barcode-container {
            text-align: center;
            margin-top: 8px;
          }
          .barcode-container img {
            width: 80%;
            max-width: 80%;
            height: 60px;
            object-fit: contain;
          }
          .employee-info {
            margin: 8px 0;
            padding: 8px;
            background-color: #f8f9fa;
            border: 1px solid #dee2e6;
            border-radius: 4px;
            font-size: 15px;
          }
          .employee-row {
            margin: 3px 0;
            font-weight: bold;
          }
          .phone-notice {
            padding: 8px;
            margin: 8px 0;
            text-align: center;
            font-weight: bold;
            font-size: 18px;
          }
        </style>
      </head>
      <body>
        ${Array.from({ length: copies })
          .map(
            () => `
          <div class="ticket">

            ${
              isEnvio
                ? `
            <div class="tipo-letra">E</div>
            `
                : ""
            }

            <div class="order-info">
              <div class="row">
                <span>Pedido #:</span>
                <span class="order-number">${orderId.toString().padStart(4, "0")}</span>
              </div>
              <div class="row">
                <span>Fecha:</span>
                <span>${fechaFormateada}</span>
              </div>
              <div class="row">
                <span>Hora:</span>
                <span>${horaFormateada}</span>
              </div>
              <div class="row">
                <span>Vendedor:</span>
                <span>${(order as any).vendedor_numero || "-"}</span>
              </div>
            </div>

            ${
              tomadoPorTelefono
                ? `
            <div class="phone-notice">
              PEDIDO TOMADO POR TELÉFONO
            </div>
            `
                : ""
            }

            <div class="section">
              <div class="row">
                <span>Cliente:</span>
                <span class="client-name">${clientName}</span>
              </div>
              <div class="row">
                <span>Teléfono:</span>
                <span>${clientPhone}</span>
              </div>
              ${
                clientAddress
                  ? `
              <div class="row">
                <span>Dirección:</span>
                <span>${clientAddress}</span>
              </div>
              `
                  : ""
              }
              ${
                clientPiso
                  ? `
              <div class="row">
                <span>Piso:</span>
                <span>${clientPiso}</span>
              </div>
              `
                  : ""
              }
              ${
                clientDpto
                  ? `
              <div class="row">
                <span>Dpto:</span>
                <span>${clientDpto}</span>
              </div>
              `
                  : ""
              }
              <div class="row">
                <span>Tipo:</span>
                <span>${order.tipo_pedido === "envio" ? "ENVÍO A DOMICILIO" : "RETIRO EN LOCAL"}</span>
              </div>
              ${
                isEnvio
                  ? `
              <div class="row">
                <span>Método de Pago:</span>
                <span>${metodoPagoDisplay}</span>
              </div>
              `
                  : ""
              }
              ${
                fechaRetiroFormateada
                  ? isEnvio
                    ? `
              <div class="row" style="margin-top: 8px; padding-top: 8px; border-top: 1px dashed #000;">
                <span>Fecha de envío:</span>
                <span>${fechaRetiroFormateada}</span>
              </div>
              <div class="row">
                <span>Hora de envío:</span>
                <span>${horaRetiroFormateada}</span>
              </div>
              `
                    : `
              <div class="row" style="margin-top: 8px; padding-top: 8px; border-top: 1px dashed #000;">
                <span style="font-weight: bold;">Retiro programado:</span>
              </div>
              <div class="row">
                <span>${fechaRetiroFormateada}</span>
                <span>${horaRetiroFormateada}</span>
              </div>
              `
                  : ""
              }
            </div>

            <div class="section">
              <div style="font-weight: bold; margin-bottom: 4px; font-size: 18px;">PRODUCTOS:</div>
              ${filteredDetails
                .map((item: any) => {
                  const isUnit = item.vendido_por_unidad || item.unidad_venta === "unidad"
                  const unidadDisplay = isUnit ? "U" : "KG"
                  const productName = (item.producto_nombre || "PRODUCTO").toUpperCase()
                  const cantidad = Number(item.cantidad || 0)
                  const kgCantidad = isUnit ? cantidad : displayKg(item)
                  const quantityDisplay = `${isUnit ? Math.round(cantidad) : kgCantidad.toFixed(2)} ${unidadDisplay}`

                  const subtotal = Number(item.subtotal || 0)
                  const precio = Number(item.precio || 0)
                  const unweighedKg = isUnweighedKg(item)

                  let isItemPending = unweighedKg
                  if (subtotal === 0 || precio === 0 || !Number.isFinite(subtotal) || !Number.isFinite(precio))
                    isItemPending = true

                  return `
                <div class="item">
                  <div class="item-name">${quantityDisplay} ${productName}</div>
                  ${item.observaciones ? `<div class="item-details">Obs: ${item.observaciones.toUpperCase()}</div>` : ""}
                  ${
                    showPrices && !unweighedKg
                      ? `
                  <div class="item-price">
                    <span>Total:</span>
                    <span style="font-weight: bold;">
                      $${subtotal.toFixed(2)}
                    </span>
                  </div>
                  `
                      : showPrices && isItemPending
                        ? `
                  <div class="item-price">
                    <span>Total:</span>
                    <span style="font-weight: bold;">A pesar</span>
                  </div>
                  `
                      : ""
                  }
                </div>
              `
                })
                .join("")}
              
              ${
                isEnvio && showPrices
                  ? `
              <div class="item" style="border-top: 1px dashed #000; padding-top: 4px; margin-top: 4px;">
                <div class="item-name">COSTO DE ENVÍO</div>
                <div class="item-details">ENVÍO A DOMICILIO</div>
                <div class="item-price">
                  <span>Total:</span>
                  <span style="font-weight: bold;">$${(deliveryCost || 0).toFixed(2)}</span>
                </div>
              </div>
              `
                  : ""
              }
            </div>

            ${
              order.observaciones
                ? `
            <div class="section">
              <div style="font-weight: bold; font-size: 18px;">OBSERVACIONES:</div>
              <div style="font-size: 16px; font-weight: bold; margin-top: 2px;">${order.observaciones.toUpperCase()}</div>
            </div>
            `
                : ""
            }

            ${
              showPrices
                ? `
            <div class="total-section">
              <div class="total-row">
                <span>TOTAL:</span>
                <span style="font-weight: bold;">
                  $${totalPedido.toFixed(2)}
                </span>
              </div>
            </div>
            `
                : ""
            }

            <div class="employee-info">
              <div class="employee-row">Creado por: ${creatorName}</div>
              ${wasEdited ? `<div class="employee-row" style="margin-top: 4px;">Editado por: ${editorName}</div>` : ""}
            </div>


            ${
              showBarcode && !forClient
                ? `
            <div class="barcode-container">
              <img src="https://bwipjs-api.metafloor.com/?bcid=code128&text=${orderId.toString().padStart(4, "0")}&scale=3&height=16&includetext" alt="Código de barras" onerror="this.style.display='none'" />
            </div>
            `
                : ""
            }

            ${forClient ? '<div style="text-align: center; font-size: 11px; margin-top: 12px;">TICKET NO VALIDO COMO FACTURA</div>' : ""}
          </div>
        `,
          )
          .join("")}
      </body>
    </html>
  `
}
