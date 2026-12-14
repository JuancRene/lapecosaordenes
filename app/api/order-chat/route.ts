import { generateText, stepCountIs, tool } from "ai"
import { z } from "zod"
import { enforceApiAccess } from "@/lib/guard"
import { readSession } from "@/lib/session"
import {
  aiGatewayConfigured,
  ensureGatewayOidc,
  GATEWAY_UNAVAILABLE,
  isGatewayAuthOrCreditError,
  ORDER_CHAT_MAX_CHARS,
  ORDER_CHAT_MAX_MESSAGES,
  ORDER_CHAT_MODEL,
} from "@/lib/order-chat-config"
import { allowChatHit } from "@/lib/order-chat-limit"
import { catalogByIds, findCustomers, loadActiveCatalog, searchCatalog } from "@/lib/order-chat-lookup"
import { compactCatalog } from "@/lib/product-match"
import { buildOrderDraft, resolvePickup, type DraftCustomer, type OrderDraft } from "@/lib/order-draft"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

type ChatTurn = { rol: "user" | "assistant"; texto: string }

export async function GET(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  return Response.json({
    configurada: aiGatewayConfigured(),
    dictado: aiGatewayConfigured(),
  })
}

export async function POST(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied
  if (!aiGatewayConfigured()) {
    return Response.json(
      { error: "IA no configurada", codigo: "sin-ia" },
      { status: 503 },
    )
  }
  await ensureGatewayOidc(request)

  const session = await readSession(request)
  const key = String(session?.id ?? "anon")
  if (!allowChatHit(`chat:${key}`, Date.now())) {
    return Response.json({ error: "Demasiados mensajes. Esperá un momento." }, { status: 429 })
  }

  let body: { mensajes?: ChatTurn[]; cliente?: { nuevo?: boolean; nombre?: string; apellido?: string } | null }
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: "El mensaje no se pudo leer." }, { status: 400 })
  }
  const clienteFijo = Boolean(body.cliente && (body.cliente.nuevo || body.cliente.nombre || body.cliente.apellido))
  const mensajes = Array.isArray(body.mensajes) ? body.mensajes.slice(-ORDER_CHAT_MAX_MESSAGES) : []
  const ultimo = mensajes.filter((item) => item?.rol === "user").at(-1)?.texto || ""
  if (!ultimo.trim()) return Response.json({ error: "Escribí el pedido." }, { status: 400 })
  if (ultimo.length > ORDER_CHAT_MAX_CHARS || mensajes.some((item) => String(item?.texto || "").length > ORDER_CHAT_MAX_CHARS)) {
    return Response.json({ error: "El mensaje es demasiado largo." }, { status: 413 })
  }

  const found: {
    candidatos: Awaited<ReturnType<typeof findCustomers>>["candidatos"]
    borrador: OrderDraft | null
  } = { candidatos: [], borrador: null }

  try {
    const carta = compactCatalog(await loadActiveCatalog())
    const result = await generateText({
      model: ORDER_CHAT_MODEL,
      stopWhen: stepCountIs(6),
      system: `Sos quien carga pedidos en La Pecosa, una rotisería de Córdoba. Hablás corto, en criollo.
Antes de decir que una persona o un producto no está, llamá buscar_clientes o buscar_productos. Si la herramienta trae candidatos, ofrecelos. Nunca digas "no está" ni "no hay" si volvió alguien o algo.
El nombre puede venir en cualquier orden: "Juan Rene" es nombre Juan y apellido René, o al revés. JyQ, J y Q y jyq son jamón y queso. Napo es napolitana. Milanga es milanesa. c/ es con y s/ es sin. Pollo al spiedo y pollo rotisado son lo mismo.
No inventes precios. Si hay más de uno razonable, preguntá mostrando los nombres.
Si dicen una cantidad de algo que se vende "kg o unidad", tomalo por unidad. Si solo se vende por kg, preguntá cuántos kilos.
Si no viene auto el cliente, no elijas: preguntá cuál es, o si es nuevo. Si el cliente ya fue elegido, no lo busques de nuevo.
Los turnos salen solo de turno_valido. Repetí su mensaje: no inventes que un turno está lleno. Mediodía, a la mañana y temprano son la mañana. Noche y tardecita son la tarde. "El 31" es el 31 de diciembre.
Cuando estén el cliente, los productos con cantidad, retiro o envío y la fecha, llamá proponer_borrador.
Si falta algo, hacé una sola pregunta.
${clienteFijo ? "El cliente de este chat ya está elegido. No llames buscar_clientes ni vuelvas a listar candidatos." : ""}
${carta ? `Carta (id | nombre | categoría | venta | precio):\n${carta}` : "La carta es grande: usá buscar_productos antes de decir que algo no está."}`,
      messages: mensajes.map((item) => ({
        role: item.rol === "assistant" ? "assistant" as const : "user" as const,
        content: String(item.texto || ""),
      })),
      tools: {
        buscar_productos: tool({
          description: "Busca productos activos por nombre o categoría, aunque esté en plural, sin tilde o con un typo. Si vuelve más de uno, preguntá. No digas que no está si hay candidatos.",
          inputSchema: z.object({ consulta: z.string().min(2).max(80) }),
          execute: async ({ consulta }) => searchCatalog(consulta),
        }),
        buscar_clientes: tool({
          description: "Busca clientes. El teléfono, si está, manda. No elijas si hay varios parecidos.",
          inputSchema: z.object({
            nombre: z.string().max(80).optional(),
            apellido: z.string().max(80).optional(),
            telefono: z.string().max(30).optional(),
          }),
          execute: async (query) => {
            const ranked = await findCustomers(query)
            found.candidatos = ranked.candidatos
            return {
              auto: ranked.auto,
              candidatos: ranked.candidatos,
              aviso: ranked.candidatos.length
                ? ranked.auto
                  ? "Hay un match. Igual mostralo para que lo puedan cambiar. No digas que no está."
                  : "Hay gente parecida. Mostrá los candidatos. No digas que no está en la base."
                : "No apareció nadie parecido. Preguntá si es un cliente nuevo.",
            }
          },
        }),
        turno_valido: tool({
          description: "Única fuente de turnos. Devuelve si el día y el turno están habilitados y la lista real. No hay cupos: mañana y tarde del 23, 24, 30 y 31 están abiertos.",
          inputSchema: z.object({
            dia: z.number().int().optional(),
            turno: z.string().max(40).optional(),
            fecha: z.string().max(30).optional(),
          }),
          execute: async (input) => resolvePickup(input),
        }),
        proponer_borrador: tool({
          description: "Arma el borrador con precios de la carta. No guarda el pedido.",
          inputSchema: z.object({
            cliente: z.object({
              id: z.number().int().nullable(),
              nombre: z.string().max(80),
              apellido: z.string().max(80),
              telefono: z.string().max(30),
              nuevo: z.boolean(),
              elegidoPor: z.enum(["telefono", "nombre", "nuevo", "manual"]),
            }),
            items: z.array(z.object({
              productId: z.number().int(),
              cantidad: z.number().positive(),
              unidad: z.string().max(20).optional(),
            })).max(30),
            tipoEntrega: z.enum(["retiro", "envio"]),
            fecha: z.string().max(20).optional(),
            calle: z.string().max(80).optional(),
            numero: z.string().max(20).optional(),
            piso: z.string().max(20).optional(),
            departamento: z.string().max(20).optional(),
          }),
          execute: async (input) => {
            const catalog = await catalogByIds(input.items.map((item) => item.productId))
            const customer: DraftCustomer = input.cliente
            const draft = buildOrderDraft({ ...input, customer }, catalog)
            found.borrador = draft
            return { borrador: draft, listo: draft.listo, preguntas: draft.preguntas }
          },
        }),
      },
    })

    return Response.json({
      texto: result.text || (found.borrador && !found.borrador.listo ? found.borrador.preguntas[0] : "Listo, mirá el borrador."),
      borrador: found.borrador,
      candidatos: clienteFijo ? [] : found.candidatos,
    })
  } catch (error) {
    console.error("Order chat error:", error instanceof Error ? error.message : "unknown")
    if (isGatewayAuthOrCreditError(error)) {
      return Response.json({ error: GATEWAY_UNAVAILABLE, codigo: "gateway" }, { status: 502 })
    }
    return Response.json({ error: "No pude armar el pedido. Probá de nuevo." }, { status: 502 })
  }
}
