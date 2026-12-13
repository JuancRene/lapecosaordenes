/**
 * Longitud actual del PIN. El dueño puede cambiarla más adelante:
 * con actualizar este número, el login, el alta de empleados y la
 * validación del servidor aceptan un PIN numérico más largo.
 */
export const PIN_LENGTH = 3

export const PIN_MAX_FAILURES_PER_IP = 8
export const PIN_MAX_FAILURES_GLOBAL = 40
export const PIN_WINDOW_MS = 15 * 60 * 1000
export const PIN_LOCKOUT_MS = 15 * 60 * 1000

const PIN_PATTERN = new RegExp(`^\\d{${PIN_LENGTH}}$`)

export function isValidPin(pin: unknown): pin is string {
  return typeof pin === "string" && PIN_PATTERN.test(pin)
}

export function isAdminRole(rol: string | null | undefined): boolean {
  return rol === "admin" || rol === "administrador"
}

export type PublicEmployee = {
  id: number
  id_empleado: number
  nombre: string
  rol: string
  activo?: boolean
}

export function toPublicEmployee(row: {
  id?: number | string | null
  id_empleado?: number | string | null
  nombre?: string | null
  rol?: string | null
  activo?: boolean | null
}): PublicEmployee {
  const id = Number(row.id ?? row.id_empleado)
  return {
    id,
    id_empleado: id,
    nombre: row.nombre ?? "",
    rol: row.rol || "tomador_pedidos",
    activo: row.activo ?? true,
  }
}

export function omitPin<T extends Record<string, unknown>>(row: T): Omit<T, "pin"> {
  const copy = { ...row }
  delete copy.pin
  return copy
}
