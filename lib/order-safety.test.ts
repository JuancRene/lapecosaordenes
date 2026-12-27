import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { sqlMock } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
}))

vi.mock("@neondatabase/serverless", () => ({ neon: () => sqlMock }))

import { POST as bulkDelete } from "../app/api/orders/bulk-delete/route"
import { POST as cleanupOrders } from "../app/api/orders/cleanup/route"
import { deletePedido, updatePedidoEstado, updatePedidosEstado } from "./database"
import {
  describeOrderEdit,
  ensureOrderSafetySchema,
  formatAuditLine,
  resetOrderSafetySchemaForTests,
} from "./order-safety"

function calls(): string[] {
  return sqlMock.mock.calls.map((call) => {
    const [strings] = call as unknown as [TemplateStringsArray, ...unknown[]]
    return strings.join(" ")
  })
}

describe("protección de pedidos", () => {
  beforeEach(() => {
    process.env.DATABASE_URL = "postgres://test.invalid/db"
    resetOrderSafetySchemaForTests()
    sqlMock.mockReset()
    sqlMock.mockImplementation(() => Promise.resolve([{ id_pedido: 12 }]))
  })

  it("agrega la columna y la tabla de auditoría una sola vez por proceso", async () => {
    await ensureOrderSafetySchema()
    await ensureOrderSafetySchema()

    const queries = calls()
    expect(queries.filter((query) => query.includes("ADD COLUMN IF NOT EXISTS eliminado_en TIMESTAMPTZ"))).toHaveLength(1)
    expect(queries.filter((query) => query.includes("CREATE TABLE IF NOT EXISTS auditoria_pedidos"))).toHaveLength(1)
  })

  it("el script SQL es aditivo y no borra datos", () => {
    const sql = readFileSync(new URL("../scripts/order-safety-schema.sql", import.meta.url), "utf8")
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS eliminado_en TIMESTAMPTZ NULL")
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS auditoria_pedidos")
    expect(sql).toContain("fecha TIMESTAMPTZ DEFAULT (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')")
    expect(sql).not.toMatch(/\b(DROP|DELETE|TRUNCATE|UPDATE)\b/)
  })

  it("el borrado definitivo registra la auditoría y después elimina el pedido", async () => {
    await expect(deletePedido(12)).resolves.toBe(true)

    const deletion = calls().find((query) => query.includes("DELETE FROM pedidos"))
    expect(deletion).toBeDefined()
    expect(deletion).toContain("INSERT INTO auditoria_pedidos")
    expect(deletion).toContain("'delete'")
    expect(deletion).toContain("DELETE FROM detalle_pedido")
    expect(deletion).toContain("AND eliminado_en IS NULL")
    expect(deletion!.indexOf("INSERT INTO auditoria_pedidos")).toBeLessThan(deletion!.indexOf("DELETE FROM detalle_pedido"))
    expect(deletion!.indexOf("DELETE FROM detalle_pedido")).toBeLessThan(deletion!.indexOf("DELETE FROM pedidos"))
    expect(deletion).not.toContain("SET eliminado_en")
  })

  it("no borra un pedido que no está activo", async () => {
    sqlMock.mockImplementation(() => Promise.resolve([]))
    await expect(deletePedido(9)).resolves.toBe(false)
  })

  it("describe una edición y el historial en español", () => {
    const resumen = describeOrderEdit(
      { nombre_cliente: "Ana", apellido_cliente: "Pérez", telefono_cliente: "555", total: 15000, productos: 1 },
      { nombre_cliente: "Luis", apellido_cliente: "Gómez", telefono_cliente: "555", total: 18000, productos: 2 },
    )
    expect(resumen).toBe("cambió cliente, 2 productos, total $15.000 → $18.000")
    expect(
      describeOrderEdit(
        { nombre_cliente: "", apellido_cliente: "Klug", telefono_cliente: "555", total: 15000, productos: 1 },
        { nombre_cliente: "", apellido_cliente: "Klug", telefono_cliente: "555", total: 15000, productos: 1 },
      ),
    ).toBe("1 producto")
    expect(
      formatAuditLine({
        accion: "editado",
        resumen,
        fecha: "2026-12-21T20:30:00.000Z",
      }),
    ).toBe("Editado el 21/12 17:30 — cambió cliente, 2 productos, total $15.000 → $18.000")
    expect(
      formatAuditLine({
        accion: "delete",
        resumen: "Eliminado definitivamente. El número queda libre.",
        fecha: "2026-12-21T20:30:00.000Z",
      }),
    ).toBe("Eliminado el 21/12 17:30 — Eliminado definitivamente. El número queda libre.")
  })

  it("el cambio de estado se audita en la misma sentencia y omite pedidos ya marcados", async () => {
    await updatePedidoEstado(12, "en cocina")
    const update = calls().find((query) => query.includes("UPDATE pedidos"))
    expect(update).toContain("auditoria_pedidos")
    expect(update).toContain("'estado'")
    expect(update).toContain("eliminado_en IS NULL")
    expect(update).not.toContain("DELETE FROM")
  })

  it("el cambio masivo de estado audita cada pedido y omite los ya marcados", async () => {
    sqlMock.mockImplementation(() => Promise.resolve([{ count: 2 }]))
    await expect(updatePedidosEstado([12, 15], "completado")).resolves.toBe(2)
    const update = calls().find((query) => query.includes("UPDATE pedidos"))
    expect(update).toContain("auditoria_pedidos")
    expect(update).toContain("'estado'")
    expect(update).toContain("eliminado_en IS NULL")
    expect(update).toContain("ANY(")
    expect(update).not.toContain("DELETE FROM")
  })

  it("la limpieza por fecha y la automática borran de forma definitiva después de auditar", async () => {
    sqlMock.mockImplementation((strings: TemplateStringsArray) => {
      const query = strings.join(" ")
      if (query.includes("COUNT(*)")) return Promise.resolve([{ count: 2 }])
      return Promise.resolve([])
    })

    const bulkResponse = await bulkDelete(
      new Request("http://localhost/api/orders/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: "2026-12-23", adminPin: "123" }),
      }) as Parameters<typeof bulkDelete>[0],
    )
    const bulkPayload = await bulkResponse.json()
    expect(bulkResponse.status).toBe(200)
    expect(bulkPayload.count).toBe(2)
    expect(bulkPayload.message).toContain("eliminado")

    const cleanupResponse = await cleanupOrders(
      new Request("http://localhost/api/orders/cleanup", { method: "POST" }) as Parameters<typeof cleanupOrders>[0],
    )
    const cleanupPayload = await cleanupResponse.json()
    expect(cleanupResponse.status).toBe(200)
    expect(cleanupPayload.message).toContain("eliminado")

    const deletions = calls().filter((query) => query.includes("DELETE FROM pedidos"))
    expect(deletions).toHaveLength(2)
    for (const deletion of deletions) {
      expect(deletion).toContain("INSERT INTO auditoria_pedidos")
      expect(deletion).toContain("'bulk_delete'")
      expect(deletion).toContain("DELETE FROM detalle_pedido")
      expect(deletion).toContain("AND eliminado_en IS NULL")
      expect(deletion.indexOf("INSERT INTO auditoria_pedidos")).toBeLessThan(deletion.indexOf("DELETE FROM pedidos"))
      expect(deletion).not.toContain("SET eliminado_en")
    }
  })

  it("el backup diario cifra el volcado y se saltea si faltan secrets", () => {
    const workflow = readFileSync(new URL("../.github/workflows/backup.yml", import.meta.url), "utf8")
    expect(workflow).toContain('cron: "0 6 * * *"')
    expect(workflow).toContain("workflow_dispatch")
    expect(workflow).toContain("pg_dump")
    expect(workflow).toContain("openssl enc -aes-256-cbc -pbkdf2")
    expect(workflow).toContain("retention-days: 30")
    expect(workflow).toContain('echo "ready=false"')
  })
})
