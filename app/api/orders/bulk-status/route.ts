import { type NextRequest, NextResponse } from "next/server"
import { updatePedidosEstado } from "@/lib/database"
import { normalizeOrderStatus } from "@/lib/order-status"

const MAX_BULK_ORDER_IDS = 500

function parseOrderIds(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_BULK_ORDER_IDS) return null

  const ids: number[] = []
  const seen = new Set<number>()
  for (const item of value) {
    const id = typeof item === "number" ? item : Number(item)
    if (!Number.isSafeInteger(id) || id <= 0) return null
    if (seen.has(id)) continue
    seen.add(id)
    ids.push(id)
  }
  return ids.length > 0 ? ids : null
}

function parseEditorId(value: unknown): number | null | undefined {
  if (value == null || value === "") return null
  const id = typeof value === "number" ? value : Number(value)
  if (!Number.isSafeInteger(id) || id < 0) return undefined
  return id
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "El cuerpo de la solicitud es inválido." }, { status: 400 })
    }

    const orderIds = parseOrderIds((body as { orderIds?: unknown }).orderIds)
    if (!orderIds) {
      return NextResponse.json(
        { error: "Hay que indicar entre 1 y 500 pedidos válidos." },
        { status: 400 },
      )
    }

    const estado = normalizeOrderStatus((body as { estado?: unknown }).estado)
    if (!estado) {
      return NextResponse.json({ error: "El estado del pedido es inválido." }, { status: 400 })
    }

    const editorId = parseEditorId((body as { id_empleado_editor?: unknown }).id_empleado_editor)
    if (editorId === undefined) {
      return NextResponse.json({ error: "El número de empleado editor no es válido." }, { status: 400 })
    }

    const editorNameRaw = (body as { nombre_empleado_editor?: unknown }).nombre_empleado_editor
    const editorName = typeof editorNameRaw === "string" ? editorNameRaw.trim().slice(0, 120) : null

    const count = await updatePedidosEstado(orderIds, estado, {
      id: editorId,
      nombre: editorName || null,
    })

    return NextResponse.json({
      success: true,
      count,
      message:
        count === 0
          ? "No se actualizó ningún pedido"
          : `${count} pedido(s) actualizado(s) a ${estado}`,
    })
  } catch (error) {
    console.error("Error updating orders in bulk:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al actualizar los pedidos" },
      { status: 500 },
    )
  }
}
