import { type NextRequest, NextResponse } from "next/server"
import { getDatabase } from "@/lib/database"

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const date = searchParams.get("date")
    const shift = searchParams.get("shift")

    if (!date) {
      return NextResponse.json({ error: "Date parameter is required" }, { status: 400 })
    }

    const db = getDatabase()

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
          SUM(CASE WHEN NOT COALESCE(dp.vendido_por_unidad, false) AND dp.unidad_venta = 'kg' THEN dp.cantidad ELSE 0 END) as total_peso,
          COALESCE(dp.vendido_por_unidad, false) as vendido_por_unidad,
          CASE WHEN COALESCE(dp.vendido_por_unidad, false) OR dp.unidad_venta IN ('u', 'unidad') THEN 'unidad' ELSE dp.unidad_venta END as unidad
        FROM detalle_pedido dp
        JOIN productos pr ON dp.id_producto = pr.id_producto
        JOIN pedidos p ON dp.id_pedido = p.id_pedido
        WHERE TO_CHAR(COALESCE(p.fecha_retiro, p.fecha_envio), 'YYYY-MM-DD') = ${date}
          AND p.estado NOT IN ('Cancelado', 'cancelado', 'completado', 'Completado')
          AND pr.activo = true
          AND dp.id_producto != 999
          AND EXTRACT(HOUR FROM COALESCE(p.fecha_retiro, p.fecha_envio)) >= 5 
          AND EXTRACT(HOUR FROM COALESCE(p.fecha_retiro, p.fecha_envio)) < 14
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
          SUM(CASE WHEN NOT COALESCE(dp.vendido_por_unidad, false) AND dp.unidad_venta = 'kg' THEN dp.cantidad ELSE 0 END) as total_peso,
          COALESCE(dp.vendido_por_unidad, false) as vendido_por_unidad,
          CASE WHEN COALESCE(dp.vendido_por_unidad, false) OR dp.unidad_venta IN ('u', 'unidad') THEN 'unidad' ELSE dp.unidad_venta END as unidad
        FROM detalle_pedido dp
        JOIN productos pr ON dp.id_producto = pr.id_producto
        JOIN pedidos p ON dp.id_pedido = p.id_pedido
        WHERE TO_CHAR(COALESCE(p.fecha_retiro, p.fecha_envio), 'YYYY-MM-DD') = ${date}
          AND p.estado NOT IN ('Cancelado', 'cancelado', 'completado', 'Completado')
          AND pr.activo = true
          AND dp.id_producto != 999
          AND EXTRACT(HOUR FROM COALESCE(p.fecha_retiro, p.fecha_envio)) >= 17 
          AND EXTRACT(HOUR FROM COALESCE(p.fecha_retiro, p.fecha_envio)) < 22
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
          SUM(CASE WHEN NOT COALESCE(dp.vendido_por_unidad, false) AND dp.unidad_venta = 'kg' THEN dp.cantidad ELSE 0 END) as total_peso,
          COALESCE(dp.vendido_por_unidad, false) as vendido_por_unidad,
          CASE WHEN COALESCE(dp.vendido_por_unidad, false) OR dp.unidad_venta IN ('u', 'unidad') THEN 'unidad' ELSE dp.unidad_venta END as unidad
        FROM detalle_pedido dp
        JOIN productos pr ON dp.id_producto = pr.id_producto
        JOIN pedidos p ON dp.id_pedido = p.id_pedido
        WHERE TO_CHAR(COALESCE(p.fecha_retiro, p.fecha_envio), 'YYYY-MM-DD') = ${date}
          AND p.estado NOT IN ('Cancelado', 'cancelado', 'completado', 'Completado')
          AND pr.activo = true
          AND dp.id_producto != 999
        GROUP BY pr.id_producto, pr.nombre, pr.categoria, pr.tipo_precio, dp.observaciones, dp.unidad_venta, dp.vendido_por_unidad
        ORDER BY pr.categoria, pr.nombre, pr.tipo_precio, dp.observaciones
      `
    }

    let ordersCountResult

    if (shift === "morning") {
      ordersCountResult = await db`
        SELECT COUNT(*) as total_orders
        FROM pedidos p
        WHERE TO_CHAR(COALESCE(p.fecha_retiro, p.fecha_envio), 'YYYY-MM-DD') = ${date}
          AND p.estado NOT IN ('Cancelado', 'cancelado', 'completado', 'Completado')
          AND EXTRACT(HOUR FROM COALESCE(p.fecha_retiro, p.fecha_envio)) >= 5 
          AND EXTRACT(HOUR FROM COALESCE(p.fecha_retiro, p.fecha_envio)) < 14
      `
    } else if (shift === "afternoon") {
      ordersCountResult = await db`
        SELECT COUNT(*) as total_orders
        FROM pedidos p
        WHERE TO_CHAR(COALESCE(p.fecha_retiro, p.fecha_envio), 'YYYY-MM-DD') = ${date}
          AND p.estado NOT IN ('Cancelado', 'cancelado', 'completado', 'Completado')
          AND EXTRACT(HOUR FROM COALESCE(p.fecha_retiro, p.fecha_envio)) >= 17 
          AND EXTRACT(HOUR FROM COALESCE(p.fecha_retiro, p.fecha_envio)) < 22
      `
    } else {
      ordersCountResult = await db`
        SELECT COUNT(*) as total_orders
        FROM pedidos p
        WHERE TO_CHAR(COALESCE(p.fecha_retiro, p.fecha_envio), 'YYYY-MM-DD') = ${date}
          AND p.estado NOT IN ('Cancelado', 'cancelado', 'completado', 'Completado')
      `
    }

    if (!Array.isArray(productionResult)) {
      const response = {
        items: [],
        totalOrders: Number((ordersCountResult as any[])[0]?.total_orders) || 0,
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
      totalOrders: Number((ordersCountResult as any[])[0]?.total_orders) || 0,
      date: date,
    }

    return NextResponse.json(response)
  } catch (error) {
    console.error("Error generating production report:", error)
    return NextResponse.json({ error: "Error generating production report" }, { status: 500 })
  }
}
