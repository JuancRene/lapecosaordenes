import { demoCustomers, demoProducts } from "./demo/data"
import { rankCustomers, type MatchCustomer } from "./customer-match"
import { rankProducts } from "./product-match"
import { buildOrderDraft, resolvePickup, type CatalogProduct, type DraftCustomer, type OrderDraft } from "./order-draft"

const catalog: CatalogProduct[] = demoProducts.map((item) => ({
  id: item.id_produto,
  nombre: item.nome,
  categoria: item.categoria,
  precio: item.precio,
  tipoPrecio: item.tipo_precio,
  permiteUnidad: item.permite_venta_por_unidad,
}))

const CANTIDADES: Record<string, number> = {
  un: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  media: 0.5,
  medio: 0.5,
}

const people: MatchCustomer[] = demoCustomers.map((item) => ({
  id: item.id,
  nombre: item.nombre,
  apellido: item.apellido,
  telefono: item.telefono,
  ultimoPedido: "2026-12-10",
}))

function readAmount(raw: string): number | null {
  const number = Number(String(raw).replace(",", "."))
  if (Number.isFinite(number) && number > 0) return number
  return CANTIDADES[raw.toLowerCase()] || null
}

export function demoChatReply(texto: string) {
  const phone = texto.match(/(?:\+?54\s*)?(?:\d[\d\s-]{7,})/)?.[0] || ""
  const beforePhone = phone ? texto.slice(0, texto.indexOf(phone.match(/\d/) ? phone : "")).trim() : ""
  const nameChunk = (beforePhone || texto.split(",")[0] || "").replace(/[0-9]/g, "").trim()
  const words = nameChunk.split(/\s+/).filter((word) => word.length > 1 && !/^(y|el|la|de|retira|envia)$/i.test(word))
  const apellido = words[0] || ""
  const nombre = words[1] || ""
  const ranked = rankCustomers({ nombre, apellido, telefono: phone }, people)

  const items: { productId: number; cantidad: number; unidad?: string }[] = []
  const dudas: string[] = []
  const pattern = /(\d+(?:[.,]\d+)?|un|una|dos|tres|cuatro|cinco|seis|medio|media)\s+([^,.\n]+?)(?=\s+y\s+|,| retira| env[ií]a| para|$)/gi
  for (const match of texto.matchAll(pattern)) {
    const cantidad = readAmount(match[1] || "")
    const hits = rankProducts(match[2] || "", catalog).filter((item) => item.score >= 50)
    if (!cantidad || !hits.length) continue
    const segundo = hits[1]
    if (segundo && segundo.score >= 60 && hits[0].score - segundo.score < 40) {
      dudas.push(`${match[2]?.trim()}: ${hits.slice(0, 4).map((item) => item.nombre).join(", ")}`)
      continue
    }
    const product = hits[0]
    items.push({
      productId: product.id,
      cantidad,
      unidad: product.permiteUnidad ? "unidad" : product.tipoPrecio === "porcion" ? "porcion" : product.tipoPrecio === "kilo" ? undefined : "unidad",
    })
  }

  const day = Number(texto.match(/(?:el\s+)?(\d{1,2})(?:\s+de)?/)?.[1] || "")
  const turno = /tarde/i.test(texto) ? "tarde" : /mañana|manana/i.test(texto) ? "mañana" : ""
  const pickup = day ? resolvePickup({ dia: day, turno }, 2026) : { ok: false as const, fecha: undefined, mensaje: "" }
  const envio = /env[ií]a|domicilio/i.test(texto)

  if (dudas.length) {
    return {
      texto: `Hay más de uno que puede ser. ${dudas.join(". ")}. ¿Cuál va?`,
      borrador: null as OrderDraft | null,
      candidatos: ranked.candidatos,
    }
  }

  if (!ranked.auto && ranked.candidatos.length > 1 && !/cliente nuevo/i.test(texto)) {
    return {
      texto: "Hay más de uno que puede ser. Tocá cuál es, o decime que es nuevo.",
      borrador: null as OrderDraft | null,
      candidatos: ranked.candidatos,
    }
  }

  const chosen = ranked.auto
  const customer: DraftCustomer = chosen
    ? {
        id: chosen.id,
        nombre: chosen.nombre,
        apellido: chosen.apellido || "",
        telefono: chosen.telefono,
        nuevo: false,
        elegidoPor: chosen.motivo === "telefono" ? "telefono" : "nombre",
      }
    : {
        id: null,
        nombre: nombre || "Sin nombre",
        apellido: apellido || "",
        telefono: phone.replace(/\D/g, "") || "",
        nuevo: true,
        elegidoPor: "nuevo",
      }

  const draft = buildOrderDraft(
    {
      customer,
      items,
      tipoEntrega: envio ? "envio" : "retiro",
      fecha: pickup.ok ? pickup.fecha : undefined,
    },
    catalog,
  )

  return {
    texto: draft.listo
      ? "Armé el borrador. No lo guardé: confirmalo o pasalo al mostrador."
      : draft.preguntas[0] || "Contame un poco más del pedido.",
    borrador: draft.items.length || draft.customer.telefono ? draft : null,
    candidatos: ranked.auto ? [] : ranked.candidatos,
  }
}
