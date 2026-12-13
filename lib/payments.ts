export type PagoAlRecibir = {
  metodo: "efectivo" | "transferencia"
  estado: "a_cobrar"
  proveedor: null
}

export type PagoMercadoPago = {
  metodo: "mercadopago"
  estado: "pendiente" | "aprobado" | "rechazado" | "reembolsado"
  proveedor: "mercadopago"
  preferenciaId?: string
}

export type PagoPedido = PagoAlRecibir | PagoMercadoPago

export type PagoPublico = {
  id: "efectivo" | "transferencia" | "mercadopago"
  titulo: string
  detalle: string
  disponible: boolean
}

/** Lo que el cliente puede elegir hoy. Mercado Pago queda en el código, apagado. */
export function pagosPublicos(): PagoPublico[] {
  return [
    {
      id: "efectivo",
      titulo: "Efectivo",
      detalle: "Lo pagás al retirar o cuando te lo llevan.",
      disponible: true,
    },
    {
      id: "transferencia",
      titulo: "Transferencia",
      detalle: "Lo pagás al recibir. El local te confirma los datos.",
      disponible: true,
    },
    {
      id: "mercadopago",
      titulo: "Mercado Pago",
      detalle: "Todavía no está disponible.",
      disponible: false,
    },
  ]
}

export function pagoDesdeEleccion(eleccion: unknown): PagoPedido | null {
  if (eleccion === "efectivo" || eleccion === "transferencia") {
    return { metodo: eleccion, estado: "a_cobrar", proveedor: null }
  }
  if (eleccion === "mercadopago") {
    return { metodo: "mercadopago", estado: "pendiente", proveedor: "mercadopago" }
  }
  return null
}

/**
 * Punto de extensión para Mercado Pago.
 * Hoy solo deja pasar el cobro al recibir. Cuando se conecte Mercado Pago,
 * acá se crea la preferencia y el pedido guarda proveedor "mercadopago".
 */
export async function iniciarPago(pago: PagoPedido): Promise<{ listo: true } | { listo: false; motivo: string }> {
  if (pago.metodo === "efectivo" || pago.metodo === "transferencia") return { listo: true }
  return { listo: false, motivo: "Ese medio de pago no está disponible." }
}

export function textoPago(metodo: string | null | undefined, estado: string | null | undefined): string {
  if (estado === "aprobado") return "Pagado"
  if (metodo === "transferencia") return "Pagás al recibir, por transferencia"
  if (metodo === "mercadopago") return "Pago con Mercado Pago"
  return "Pagás al recibir, en efectivo"
}
