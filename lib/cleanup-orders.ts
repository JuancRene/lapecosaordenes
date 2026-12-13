import { neon } from "@neondatabase/serverless"

export async function runOrderCleanup(): Promise<{ count: number; message: string }> {
  const sql = neon(process.env.DATABASE_URL!)

  const oneWeekAgo = new Date()
  oneWeekAgo.setDate(oneWeekAgo.getDate() - 7)

  const oldOrders = (await sql`
    SELECT id_pedido
    FROM pedidos
    WHERE (estado = 'completado' OR estado = 'Completado')
    AND (
      fecha < ${oneWeekAgo.toISOString()}
      OR hora_creacion < ${oneWeekAgo.toISOString()}
    )
  `) as unknown as { id_pedido: number }[]

  if (oldOrders.length === 0) {
    return { count: 0, message: "No hay pedidos completados con más de 1 semana" }
  }

  const orderIds = oldOrders.map((order: { id_pedido: number }) => order.id_pedido)

  await sql`
    DELETE FROM detalle_pedido
    WHERE id_pedido = ANY(${orderIds})
  `

  await sql`
    DELETE FROM pedidos
    WHERE id_pedido = ANY(${orderIds})
  `

  console.info(`[Cleanup] Se eliminaron ${oldOrders.length} pedidos completados con más de 1 semana`)

  return {
    count: oldOrders.length,
    message: `${oldOrders.length} pedido(s) antiguo(s) eliminado(s) automáticamente`,
  }
}
