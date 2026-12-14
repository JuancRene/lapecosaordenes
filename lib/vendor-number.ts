/** El alta de pedidos exige un vendedor de uno o dos dígitos. El empleado no tiene esa columna: usamos su id si entra en ese rango. */
export function vendorNumberForEmployee(employee: { id_empleado?: number | null; id?: number | null } | null | undefined): string {
  const id = Number(employee?.id_empleado ?? employee?.id)
  if (!Number.isInteger(id) || id < 1 || id > 99) return ""
  return String(id)
}
