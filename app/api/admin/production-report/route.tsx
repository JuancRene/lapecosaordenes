import { type NextRequest, NextResponse } from "next/server"
import { getDatabase } from "@/lib/database"
import { withDbRetry } from "@/lib/db-retry"
import { AFTERNOON_RANGE, MORNING_RANGE } from "@/lib/delivery-date"
import { ensureOrderSafetySchema } from "@/lib/order-safety"

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const date = searchParams.get("date")
    const shift = searchParams.get("shift")

    if (!date) {
      return NextResponse.json({ error: "Date parameter is required" }, { status: 400 })
    }

    await ensureOrderSafetySchema()
    const db = getDatabase()

    const { productionResult, ordersCountResult, dayCountResult } = await withDbRetry(async () => {
      let productionResult

      if (shift === "morning") {
        productionResult = await db`
        SELECT 
          pr.nombre as producto_nombre,
          pr.categoria,
          pr.tipo_precio,
          dp.observaciones,
          pr.id_producto,
          CASE WHEN COALESCE(dp.vendido_por_unidad, false) OR dp.unidad_venta IN ('u', 'unidad') THEN 'unidad' ELSE dp.unidad_venta END as unidad_venta,
          SUM(dp.cantidad) as total_cantidad,
          SUM(CASE
            WHEN COALESCE(dp.vendido_por_unidad, false) OR dp.unidad_venta IN ('u', 'unidad') THEN COALESCE(dp.peso_real, 0)
            WHEN dp.unidad_venta = 'kg' THEN COALESCE(dp.cantidad, 0)
            ELSE 0
          END) as total_peso,
          COALESCE(dp.vendido_por_unidad, false) as vendido_por_unidad,
          CASE WHEN COALESCE(dp.vendido_por_unidad, false) OR dp.unidad_venta IN ('u', 'unidad') THEN 'unidad' ELSE dp.unidad_venta END as unidad
        FROM detalle_pedido dp
        JOIN productos pr ON dp.id_producto = pr.id_producto
        JOIN pedidos p ON dp.id_pedido = p.id_pedido
        WHERE TO_CHAR(COALESCE(p.fecha_retiro, p.fecha_envio), 'YYYY-MM-DD') = ${date}
          AND LOWER(p.estado) <> 'cancelado'
          AND p.eliminado_en IS NULL
          AND dp.id_producto != 999
          AND (EXTRACT(HOUR FROM COALESCE(p.fecha_retiro, p.fecha_envio)) * 60
               + EXTRACT(MINUTE FROM COALESCE(p.fecha_retiro, p.fecha_envio)))
              BETWEEN ${MORNING_RANGE[0]} AND ${MORNING_RANGE[1]}
        GROUP BY pr.id_producto, pr.nombre, pr.categoria, pr.tipo_precio, dp.observaciones, dp.unidad_venta, dp.vendido_por_unidad
        ORDER BY pr.categoria, pr.nombre, pr.tipo_precio, dp.observaciones
      `
      } else if (shift === "afternoon") {
        productionResult = await db`
        SELECT 
          pr.nombre as producto_nombre,
          pr.categoria,
          pr.tipo_precio,
          dp.observaciones,
          pr.id_producto,
          CASE WHEN COALESCE(dp.vendido_por_unidad, false) OR dp.unidad_venta IN ('u', 'unidad') THEN 'unidad' ELSE dp.unidad_venta END as unidad_venta,
          SUM(dp.cantidad) as total_cantidad,
          SUM(CASE
            WHEN COALESCE(dp.vendido_por_unidad, false) OR dp.unidad_venta IN ('u', 'unidad') THEN COALESCE(dp.peso_real, 0)
            WHEN dp.unidad_venta = 'kg' THEN COALESCE(dp.cantidad, 0)
            ELSE 0
          END) as total_peso,
          COALESCE(dp.vendido_por_unidad, false) as vendido_por_unidad,
          CASE WHEN COALESCE(dp.vendido_por_unidad, false) OR dp.unidad_venta IN ('u', 'unidad') THEN 'unidad' ELSE dp.unidad_venta END as unidad
        FROM detalle_pedido dp
        JOIN productos pr ON dp.id_producto = pr.id_producto
        JOIN pedidos p ON dp.id_pedido = p.id_pedido
        WHERE TO_CHAR(COALESCE(p.fecha_retiro, p.fecha_envio), 'YYYY-MM-DD') = ${date}
          AND LOWER(p.estado) <> 'cancelado'
          AND p.eliminado_en IS NULL
          AND dp.id_producto != 999
          AND (EXTRACT(HOUR FROM COALESCE(p.fecha_retiro, p.fecha_envio)) * 60
               + EXTRACT(MINUTE FROM COALESCE(p.fecha_retiro, p.fecha_envio)))
              BETWEEN ${AFTERNOON_RANGE[0]} AND ${AFTERNOON_RANGE[1]}
        GROUP BY pr.id_producto, pr.nombre, pr.categoria, pr.tipo_precio, dp.observaciones, dp.unidad_venta, dp.vendido_por_unidad
        ORDER BY pr.categoria, pr.nombre, pr.tipo_precio, dp.observaciones
      `
      } else {
        // Ambos turnos o sin filtro
        productionResult = await db`
        SELECT 
          pr.nombre as producto_nombre,
          pr.categoria,
          pr.tipo_precio,
          dp.observaciones,
          pr.id_producto,
          CASE WHEN COALESCE(dp.vendido_por_unidad, false) OR dp.unidad_venta IN ('u', 'unidad') THEN 'unidad' ELSE dp.unidad_venta END as unidad_venta,
          SUM(dp.cantidad) as total_cantidad,
          SUM(CASE
            WHEN COALESCE(dp.vendido_por_unidad, false) OR dp.unidad_venta IN ('u', 'unidad') THEN COALESCE(dp.peso_real, 0)
            WHEN dp.unidad_venta = 'kg' THEN COALESCE(dp.cantidad, 0)
            ELSE 0
          END) as total_peso,
          COALESCE(dp.vendido_por_unidad, false) as vendido_por_unidad,
          CASE WHEN COALESCE(dp.vendido_por_unidad, false) OR dp.unidad_venta IN ('u', 'unidad') THEN 'unidad' ELSE dp.unidad_venta END as unidad
        FROM detalle_pedido dp
        JOIN productos pr ON dp.id_producto = pr.id_producto
        JOIN pedidos p ON dp.id_pedido = p.id_pedido
        WHERE TO_CHAR(COALESCE(p.fecha_retiro, p.fecha_envio), 'YYYY-MM-DD') = ${date}
          AND LOWER(p.estado) <> 'cancelado'
          AND p.eliminado_en IS NULL
          AND dp.id_producto != 999
        GROUP BY pr.id_producto, pr.nombre, pr.categoria, pr.tipo_precio, dp.observaciones, dp.unidad_venta, dp.vendido_por_unidad
        ORDER BY pr.categoria, pr.nombre, pr.tipo_precio, dp.observaciones
      `
      }

      const countDayOrders = () => db`
      SELECT COUNT(*) as total_orders
      FROM pedidos p
      WHERE TO_CHAR(COALESCE(p.fecha_retiro, p.fecha_envio), 'YYYY-MM-DD') = ${date}
        AND LOWER(p.estado) <> 'cancelado'
        AND p.eliminado_en IS NULL
    `

      let ordersCountResult
      let dayCountResult

      if (shift === "morning") {
        ;[ordersCountResult, dayCountResult] = await Promise.all([
          db`
          SELECT COUNT(*) as total_orders
          FROM pedidos p
          WHERE TO_CHAR(COALESCE(p.fecha_retiro, p.fecha_envio), 'YYYY-MM-DD') = ${date}
            AND LOWER(p.estado) <> 'cancelado'
            AND p.eliminado_en IS NULL
            AND (EXTRACT(HOUR FROM COALESCE(p.fecha_retiro, p.fecha_envio)) * 60
                 + EXTRACT(MINUTE FROM COALESCE(p.fecha_retiro, p.fecha_envio)))
                BETWEEN ${MORNING_RANGE[0]} AND ${MORNING_RANGE[1]}
        `,
          countDayOrders(),
        ])
      } else if (shift === "afternoon") {
        ;[ordersCountResult, dayCountResult] = await Promise.all([
          db`
          SELECT COUNT(*) as total_orders
          FROM pedidos p
          WHERE TO_CHAR(COALESCE(p.fecha_retiro, p.fecha_envio), 'YYYY-MM-DD') = ${date}
            AND LOWER(p.estado) <> 'cancelado'
            AND p.eliminado_en IS NULL
            AND (EXTRACT(HOUR FROM COALESCE(p.fecha_retiro, p.fecha_envio)) * 60
                 + EXTRACT(MINUTE FROM COALESCE(p.fecha_retiro, p.fecha_envio)))
                BETWEEN ${AFTERNOON_RANGE[0]} AND ${AFTERNOON_RANGE[1]}
        `,
          countDayOrders(),
        ])
      } else {
        ordersCountResult = await countDayOrders()
        dayCountResult = ordersCountResult
      }

      return { productionResult, ordersCountResult, dayCountResult }
    })

    const totalOrders = Number((ordersCountResult as { total_orders?: number | string }[])[0]?.total_orders) || 0
    const dayTotalOrders = Number((dayCountResult as { total_orders?: number | string }[])[0]?.total_orders) || 0

    if (!Array.isArray(productionResult)) {
      const response = {
        items: [],
        totalOrders,
        dayTotalOrders,
        date: date,
      }
      return NextResponse.json(response)
    }

    const response = {
      items: productionResult.map((item: any) => ({
        id_producto: item.id_producto,
        producto_nombre: item.producto_nombre,
        categoria: item.categoria,
        tipo_precio: item.tipo_precio,
        observaciones: item.observaciones || "",
        total_cantidad: Number(item.total_cantidad) || 0,
        total_peso: Number(item.total_peso) || 0,
        vendido_por_unidad: Boolean(item.vendido_por_unidad),
        unidad: item.unidad_venta || item.unidad,
      })),
      totalOrders,
      dayTotalOrders,
      date: date,
    }

    return NextResponse.json(response)
  } catch (error) {
    console.error("Error generating production report:", error)
    return NextResponse.json({ error: "Error generating production report" }, { status: 500 })
  }
}
