import { enforceApiAccess } from "@/lib/guard"
import { rowsOf } from "@/lib/db-errors"
import { getDatabase } from "@/lib/database"
import { ensureOnlineOrdersSchema } from "@/lib/online-schema"
import { formatAddress } from "@/lib/utils"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"
export const revalidate = 0

type KitchenDetail = {
  id_detalle: number
  id_producto: number
  cantidad: number
  observaciones: string
  precio: number
  subtotal: number
  producto_nombre: string
}

type KitchenRow = {
  id_pedido: number
  nombre_cliente: string
  apellido_cliente: string | null
  telefono_cliente: string
  estado: string
  hora_creacion: string
  total: number
  observaciones: string | null
  costo_envio: number | null
  tipo_pedido: string | null
  origen: string | null
  fecha_retiro: string | null
  metodo_pago: string | null
  empleado_nombre: string | null
  cliente_direccion: string | null
  cliente_calle: string | null
  cliente_numero_calle: string | null
  cliente_piso: string | null
  cliente_departamento: string | null
  pedido_calle: string | null
  pedido_numero: string | null
  detalles: KitchenDetail[] | string | null
}

function readDetails(value: KitchenRow["detalles"]): KitchenDetail[] {
  if (Array.isArray(value)) return value
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown
      return Array.isArray(parsed) ? (parsed as KitchenDetail[]) : []
    } catch {
      return []
    }
  }
  return []
}

export async function GET(request: Request) {
  const denied = await enforceApiAccess(request)
  if (denied) return denied

  try {
    await ensureOnlineOrdersSchema()
    const db = getDatabase()
    const result = await db`
      SELECT
        p.id_pedido,
        p.nombre_cliente,
        p.apellido_cliente,
        p.telefono_cliente,
        p.estado,
        p.hora_creacion,
        p.total,
        p.observaciones,
        p.costo_envio,
        p.tipo_pedido,
        p.origen,
        p.fecha_retiro,
        p.metodo_pago,
        e.nombre AS empleado_nombre,
        c.direccion AS cliente_direccion,
        c.calle AS cliente_calle,
        c.numero_calle AS cliente_numero_calle,
        c.piso AS cliente_piso,
        c.departamento AS cliente_departamento,
        p.calle AS pedido_calle,
        p.numero_calle AS pedido_numero,
        COALESCE((
          SELECT json_agg(
            json_build_object(
              'id_detalle', dp.id_detalle,
              'id_producto', dp.id_producto,
              'cantidad', dp.cantidad,
              'observaciones', COALESCE(dp.observaciones, ''),
              'precio', dp.precio,
              'subtotal', dp.subtotal,
              'producto_nombre', COALESCE(pr.nombre, '')
            )
            ORDER BY dp.id_detalle
          )
          FROM detalle_pedido dp
          LEFT JOIN productos pr ON pr.id_producto = dp.id_producto
          WHERE dp.id_pedido = p.id_pedido
            AND dp.id_producto IS DISTINCT FROM 999
        ), '[]'::json) AS detalles
      FROM pedidos p
      LEFT JOIN empleados e ON p.id_empleado = e.id_empleado
      LEFT JOIN LATERAL (
        SELECT direccion, calle, numero_calle, piso, departamento
        FROM clientes
        WHERE telefono = p.telefono_cliente
        ORDER BY fecha_actualizacion DESC NULLS LAST
        LIMIT 1
      ) c ON true
      WHERE COALESCE(lower(trim(p.estado)), '') NOT IN ('completado', 'cancelado')
      ORDER BY p.id_pedido DESC
    `

    const orders = rowsOf<KitchenRow>(result).map((order) => {
      const direccion =
        formatAddress(order.cliente_calle, order.cliente_numero_calle, order.cliente_piso, order.cliente_departamento) ||
        order.cliente_direccion ||
        formatAddress(order.pedido_calle, order.pedido_numero, null, null) ||
        ""

      return {
        id_pedido: order.id_pedido,
        nombre_cliente: order.nombre_cliente,
        apellido_cliente: order.apellido_cliente,
        telefono_cliente: order.telefono_cliente,
        direccion_cliente: direccion,
        estado: order.estado,
        hora_creacion: order.hora_creacion,
        total: order.total,
        observaciones: order.observaciones || "",
        empleado_nombre: order.origen === "online" ? "Pedido online" : order.empleado_nombre || "",
        detalles: readDetails(order.detalles),
        costo_envio: order.costo_envio,
        tipo_pedido: order.tipo_pedido,
        origen: order.origen || "mostrador",
        fecha_retiro: order.fecha_retiro,
        metodo_pago: order.metodo_pago,
      }
    })

    return NextResponse.json(orders, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    console.error("Orders list API error:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "No se pudieron cargar los pedidos de cocina." }, { status: 500 })
  }
}
