export type AccessLevel = "public" | "cron" | "staff" | "admin"

function normalizePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.slice(0, -1)
  return pathname
}

/**
 * Quién puede llamar cada API.
 * Todo /api nuevo queda para personal logueado, salvo que se agregue acá.
 */
export function accessFor(pathname: string, method: string): AccessLevel {
  const path = normalizePath(pathname)
  const verb = method.toUpperCase()

  if (path === "/api/auth/login" || path === "/api/auth/logout") return "public"
  if (path.startsWith("/api/cron/")) return "cron"

  // Menú público, alta de un pedido online y seguimiento con un token imposible de adivinar.
  // Cualquier otro método o un token corto sigue pidiendo sesión.
  if (path === "/api/public/menu" && (verb === "GET" || verb === "HEAD")) return "public"
  if (path === "/api/public/orders" && verb === "POST") return "public"
  if (/^\/api\/public\/orders\/[a-f0-9]{64}$/.test(path) && (verb === "GET" || verb === "HEAD")) return "public"

  if (!path.startsWith("/api/")) return "public"

  if (path.startsWith("/api/admin/employees")) return "admin"
  if (path.startsWith("/api/admin/clients")) return "admin"
  if (path.startsWith("/api/admin/products")) return "admin"
  if (path.startsWith("/api/admin/production-report")) return "admin"
  if (path.startsWith("/api/admin/stats")) return "admin"
  if (path.startsWith("/api/admin/history")) return "admin"
  if (path === "/api/admin/settings") return verb === "GET" || verb === "HEAD" ? "staff" : "admin"

  if (path === "/api/customers/search") return "staff"
  if (path === "/api/customers" && (verb === "GET" || verb === "HEAD")) return "admin"
  if (path.startsWith("/api/customers/") && verb !== "GET" && verb !== "HEAD") return "admin"

  if (path === "/api/categories" && verb !== "GET" && verb !== "HEAD") return "admin"
  if (path.startsWith("/api/categories/") && verb !== "GET" && verb !== "HEAD") return "admin"

  if (path === "/api/orders/bulk-delete" || path === "/api/orders/cleanup") return "admin"
  if (/^\/api\/orders\/[^/]+$/.test(path) && verb === "DELETE") return "admin"

  return "staff"
}

const STAFF_PAGES = ["/cocina", "/barcode-scanner", "/edit-order", "/order-edit", "/ticket"]

export function isAdminPage(pathname: string): boolean {
  const path = normalizePath(pathname)
  return path === "/admin" || path.startsWith("/admin/")
}

export function isStaffPage(pathname: string): boolean {
  const path = normalizePath(pathname)
  return STAFF_PAGES.some((page) => path === page || path.startsWith(`${page}/`))
}
