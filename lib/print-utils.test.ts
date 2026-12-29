import { describe, expect, it } from "vitest"
import { formatTicketDeliverySchedule, generateTicketHTMLFromData } from "./print-utils"

const shippingOrder = {
  id_pedido: 88,
  nombre_cliente: "Juan",
  apellido_cliente: "Rene",
  telefono_cliente: "3434001111",
  tipo_pedido: "envio",
  hora_creacion: "2026-12-27T10:15:00",
  fecha_retiro: null,
  fecha_envio: "2026-12-30T11:00:00",
  costo_envio: 1500,
  metodo_pago: "efectivo",
  cliente_calle: "San Martín",
  cliente_numero_calle: "120",
}

const pickupOrder = {
  id_pedido: 77,
  nombre_cliente: "Ana",
  apellido_cliente: "Gómez",
  telefono_cliente: "3434002222",
  tipo_pedido: "retiro",
  hora_creacion: "2026-12-27T09:00:00",
  fecha_retiro: "2026-12-30T08:30:00",
  fecha_envio: null,
}

const details = [{ id_detalle: 1, id_producto: 1, producto_nombre: "Pollo", cantidad: 1, vendido_por_unidad: true }]

describe("fecha de entrega del ticket", () => {
  it("lee fecha_envio en un pedido de envío cuando fecha_retiro es null", () => {
    const schedule = formatTicketDeliverySchedule(shippingOrder)
    expect(schedule.fechaFormateada).toBe("30/12/2026")
    expect(schedule.horaFormateada).toBe("11:00")
    expect(schedule.isEnvio).toBe(true)
  })

  it("mantiene fecha y turno de un pedido de retiro", () => {
    const schedule = formatTicketDeliverySchedule(pickupOrder)
    expect(schedule.fechaFormateada).toBe("30/12/2026")
    expect(schedule.horaFormateada).toBe("Turno mañana")
    expect(schedule.isEnvio).toBe(false)
  })

  it("no corre la fecha de envío por zona horaria", () => {
    const original = process.env.TZ
    process.env.TZ = "America/Argentina/Buenos_Aires"
    try {
      const schedule = formatTicketDeliverySchedule({
        tipo_pedido: "envio",
        fecha_retiro: null,
        fecha_envio: "2026-12-30T11:00:00.000Z",
      })
      expect(schedule.fechaFormateada).toBe("30/12/2026")
      expect(schedule.horaFormateada).toBe("11:00")
    } finally {
      if (original === undefined) delete process.env.TZ
      else process.env.TZ = original
    }
  })
})

describe("HTML del ticket", () => {
  it("incluye la fecha y hora de envío en el ticket interno y en el de cliente", async () => {
    const internalHtml = await generateTicketHTMLFromData(shippingOrder, details, 1, false)
    const clientHtml = await generateTicketHTMLFromData(shippingOrder, details, 1, true)

    for (const html of [internalHtml, clientHtml]) {
      expect(html).toContain("Fecha de envío:")
      expect(html).toContain("30/12/2026")
      expect(html).toContain("Hora de envío:")
      expect(html).toContain("11:00")
      expect(html).toContain("ENVÍO A DOMICILIO")
    }
  })

  it("sigue mostrando fecha y turno de retiro como antes", async () => {
    const html = await generateTicketHTMLFromData(pickupOrder, details, 1, false)
    expect(html).toContain("Retiro programado:")
    expect(html).toContain("30/12/2026")
    expect(html).toContain("Turno mañana")
    expect(html).not.toContain("Fecha de envío:")
  })

  it("muestra la cantidad pedida de un kg sin pesar y no usa peso_real 0.000", async () => {
    const html = await generateTicketHTMLFromData(
      pickupOrder,
      [
        {
          id_detalle: 2,
          id_producto: 2,
          producto_nombre: "Asado",
          cantidad: "4.000",
          peso_real: "0.000",
          subtotal: "0.00",
          precio: "29900.00",
          unidad_venta: "kg",
          vendido_por_unidad: false,
        },
      ],
      1,
      false,
    )
    expect(html).toContain("4.00 KG")
    expect(html).not.toContain("0.00 KG")
  })
})
