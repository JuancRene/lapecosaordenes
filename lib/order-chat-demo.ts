import { demoCustomers, demoProducts } from "@/lib/demo/data"
import { rankCustomers, type MatchCustomer } from "@/lib/customer-match"
import { buildOrderDraft, resolvePickup, type CatalogProduct, type DraftCustomer, type OrderDraft } from "@/lib/order-draft"

const catalog: CatalogProduct[] = demoProducts.map((item) => ({
  id: item.id_produto,
  nombre: item.nome,
  precio: item.precio,
  tipoPrecio: item.tipo_precio,
}))

const people: MatchCustomer[] = demoCustomers.map((item) => ({
  id: item.id,
  nombre: item.nombre,
  apellido: item.apellido,
  telefono: item.telefono,
  ultimoPedido: "2026-12-10",
}))

function productId(text: string): number | null {
  const value = text.toLowerCase()
  if (value.includes("cortad")) return 13
  if (value.includes("pollo")) return 12
  if (value.includes("papa")) return 41
  if (value.includes("vac")) return 21
  if (value.includes("empan")) return 31
  if (value.includes("flan")) return 61
  return null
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
  const pattern = /(\d+(?:[.,]\d+)?)\s+([^,.\n]+?)(?=\s+y\s+|,| retira| env[ií]a|$)/gi
  for (const match of texto.matchAll(pattern)) {
    const id = productId(match[2] || "")
    if (!id) continue
    const product = catalog.find((item) => item.id === id)
    items.push({
      productId: id,
      cantidad: Number(String(match[1]).replace(",", ".")),
      unidad: product?.tipoPrecio === "kilo" ? undefined : product?.tipoPrecio === "porcion" ? "porcion" : "unidad",
    })
  }

  const day = Number(texto.match(/(?:el\s+)?(\d{1,2})(?:\s+de)?/)?.[1] || "")
  const turno = /tarde/i.test(texto) ? "tarde" : /mañana|manana/i.test(texto) ? "mañana" : ""
  const pickup = day ? resolvePickup({ dia: day, turno }, 2026) : { ok: false, mensaje: "" }
  const envio = /env[ií]a|domicilio/i.test(texto)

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
