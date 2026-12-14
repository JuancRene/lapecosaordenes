import { assertDemoNotProduction } from "@/lib/demo/guard"
import { demoChatReply } from "@/lib/order-chat-demo"
import {
  demoAdmin,
  demoCategories,
  demoCustomers,
  demoMenu,
  demoOrders,
  demoProduction,
  demoProducts,
  demoSettings,
  demoStaff,
  demoStats,
} from "@/lib/demo/data"

const orders = demoOrders.map((order) => ({ ...order }))
const SESSION_KEY = "pecosa-demo-rol"

function currentSession() {
  if (typeof sessionStorage === "undefined") return null
  const role = sessionStorage.getItem(SESSION_KEY)
  if (role === "admin") return demoAdmin
  if (role === "staff") return demoStaff
  return null
}

function remember(role: "admin" | "staff" | null) {
  if (typeof sessionStorage === "undefined") return
  if (role) sessionStorage.setItem(SESSION_KEY, role)
  else sessionStorage.removeItem(SESSION_KEY)
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  })
}

function pathOf(input: RequestInfo | URL) {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url
  try {
    return new URL(raw, "http://demo.local")
  } catch {
    return new URL("http://demo.local/api/unknown")
  }
}

export async function handleDemoFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response | null> {
  assertDemoNotProduction(process.env.NODE_ENV)
  const url = pathOf(input)
  if (!url.pathname.startsWith("/api/")) return null
  const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase()
  const path = url.pathname

  if (path === "/api/auth/session" && method === "GET") {
    const session = currentSession()
    if (!session) return json({ error: "Tenés que iniciar sesión" }, 401)
    return json({ employee: session })
  }
  if (path === "/api/auth/login" && method === "POST") {
    const body = await readBody(input, init)
    const pin = String(body.pin || "")
    if (pin === "999") remember("admin")
    else if (pin === "111") remember("staff")
    else return json({ error: "PIN incorrecto" }, 400)
    return json({ employee: currentSession() })
  }
  if (path === "/api/auth/logout") {
    remember(null)
    return json({ ok: true })
  }
  if (path === "/api/auth/verify-pin") return json({ ok: true })

  if (path === "/api/products" || path === "/api/admin/products" || path === "/api/admin/products/all") {
    return json(demoProducts)
  }
  if (path === "/api/categories") return json(demoCategories)
  if (path === "/api/admin/settings") return json(demoSettings)
  if (path.startsWith("/api/customers")) return json(demoCustomers)
  if (path === "/api/admin/clients") return json(demoCustomers)
  if (path === "/api/employees" || path === "/api/admin/employees") {
    return json([demoAdmin, demoStaff])
  }
  if (path.startsWith("/api/employees/")) return json(demoStaff)
  if (path === "/api/orders" && method === "GET") return json(orders)
  if (path === "/api/orders" && method === "POST") {
    return json({ id_pedido: 8801, success: true })
  }
  if (/^\/api\/orders\/\d+/.test(path) && method === "GET") {
    const id = Number(path.split("/")[3])
    return json(orders.find((order) => order.id_pedido === id) || orders[0])
  }
  if (path.startsWith("/api/orders/details/")) {
    const id = Number(path.split("/").pop())
    const order = orders.find((item) => item.id_pedido === id) || orders[0]
    return json({ order, detalles: order.detalles, details: order.detalles })
  }
  if (path === "/api/public/menu") return json(demoMenu)
  if (path === "/api/public/orders" && method === "POST") {
    return json({ token: "demo-token-no-es-real" })
  }
  if (path.startsWith("/api/public/orders/")) {
    return json({
      numero: 4401,
      titulo: "Estamos preparando tu pedido",
      detalle: "El local ya lo vio.",
      tono: "ok",
      tipo: "retiro",
      fecha: "23/12",
      turno: "Mañana",
      nombre: "Marta Benítez",
      total: 18400,
      costoEnvio: 0,
      pago: "Efectivo",
      notas: "",
      direccion: "",
      items: [{ nombre: "Pollo al horno", cantidad: 1, subtotal: 8900, unidad: "u" }],
    })
  }
  if (path === "/api/admin/stats") return json(demoStats)
  if (path === "/api/admin/history" && method === "POST") {
    return json({
      total: orders.length,
      pedidos: orders.map((order) => ({
        id: order.id_pedido,
        numero: order.id_pedido,
        nombre: `${order.apellido_cliente}, ${order.nombre_cliente}`,
        telefono: order.telefono_cliente,
        tipo: order.tipo_pedido,
        estado: order.estado,
        total: order.total,
        fecha: order.fecha_retiro,
        turno: "manana",
      })),
    })
  }
  if (path.startsWith("/api/admin/history/")) {
    const order = orders[0]
    return json({
      id: order.id_pedido,
      nombre: order.nombre_cliente,
      apellido: order.apellido_cliente,
      telefono: order.telefono_cliente,
      tipo: order.tipo_pedido,
      estado: order.estado,
      total: order.total,
      fecha: order.fecha_retiro,
      items: order.detalles,
    })
  }
  if (path.startsWith("/api/admin/production-report")) {
    return json(demoProduction)
  }
  if (path === "/api/order-chat" && method === "GET") {
    return json({ configurada: true, dictado: true })
  }
  if (path === "/api/order-chat" && method === "POST") {
    const body = await readBody(input, init)
    const mensajes = Array.isArray(body.mensajes) ? body.mensajes : []
    const last = [...mensajes].reverse().find((item) => item && typeof item === "object" && (item as { rol?: string }).rol === "user") as
      | { texto?: string }
      | undefined
    return json(demoChatReply(String(last?.texto || "")))
  }
  if (path === "/api/order-chat/transcribe" && method === "POST") {
    return json({ texto: "Pérez Juan 3511234567, 2 pollos enteros y 1 papas, retira el 24 a la tarde" })
  }

  if (method === "GET") return json([])
  return json({ ok: true })
}

async function readBody(input: RequestInfo | URL, init?: RequestInit): Promise<Record<string, unknown>> {
  try {
    const raw = init?.body ?? (input instanceof Request ? await input.clone().text() : "")
    if (typeof raw !== "string" || !raw) return {}
    return JSON.parse(raw) as Record<string, unknown>
  } catch {
    return {}
  }
}
