/**
 * Arma los fragmentos SQL de fecha. Los arma el servidor, nunca con texto
 * del usuario: los filtros van como parámetros $1, $2, ...
 *
 * Cómo se guarda la hora hoy:
 * - hora_creacion se inserta con NOW() AT TIME ZONE de Argentina, o sea el
 *   reloj de pared, no un instante UTC.
 * - fecha_retiro llega como "2025-12-24T10:00:00", también hora local.
 *
 * Si la columna es "timestamp without time zone", ese reloj ya es Córdoba
 * (Argentina no tiene horario de verano; Córdoba y Buenos Aires son UTC-3).
 * Convertirla de nuevo la correría 3 horas.
 * Si la columna es "timestamp with time zone", ahí sí hay que pasarla a
 * America/Argentina/Cordoba para que el día y el turno no dependan de la
 * zona de la sesión (en Neon suele ser UTC).
 *
 * Turno: mañana es antes de las 14:00. Desde las 14:00 es tarde.
 */

export type ClockKind = "timestamptz" | "timestamp" | "text"

const ZONE = "America/Argentina/Cordoba"

export function clockKind(dataType: string): ClockKind {
  if (dataType === "timestamp with time zone") return "timestamptz"
  if (dataType === "timestamp without time zone" || dataType === "date") return "timestamp"
  if (dataType === "text" || dataType === "character varying") return "text"
  throw new Error("Tipo de fecha no soportado")
}

function assertFragment(fragment: string): string {
  if (!/^[A-Za-z0-9_ .()',:/:-]+$/.test(fragment)) {
    throw new Error("Fragmento SQL inesperado")
  }
  return fragment
}

export function localSql(column: string, kind: ClockKind): string {
  if (!/^[a-z_]+\.[a-z_]+$/.test(column)) throw new Error("Columna SQL inesperada")
  if (kind === "timestamptz") {
    return assertFragment(`(${column} AT TIME ZONE '${ZONE}')`)
  }
  if (kind === "text") {
    return assertFragment(`(NULLIF(btrim(${column}), '')::timestamp)`)
  }
  return assertFragment(column)
}

export function momentSql(fechaKind: ClockKind, horaKind: ClockKind): string {
  const fecha = localSql("p.fecha_retiro", fechaKind)
  const hora = localSql("p.hora_creacion", horaKind)
  if (fechaKind === "text") {
    return assertFragment(
      `(CASE WHEN NULLIF(btrim(p.fecha_retiro), '') IS NULL THEN ${hora} ELSE ${fecha} END)`,
    )
  }
  return assertFragment(`(CASE WHEN p.fecha_retiro IS NULL THEN ${hora} ELSE ${fecha} END)`)
}

export function rangeSql(fechaKind: ClockKind, horaKind: ClockKind): string {
  const fechaPresent =
    fechaKind === "text" ? "NULLIF(btrim(p.fecha_retiro), '') IS NOT NULL" : "p.fecha_retiro IS NOT NULL"
  return `(${fechaPresent} AND ${boundsSql("p.fecha_retiro", fechaKind)}) OR (NOT (${fechaPresent}) AND ${boundsSql("p.hora_creacion", horaKind)})`
}

function boundsSql(column: string, kind: ClockKind): string {
  if (!/^p\.(fecha_retiro|hora_creacion)$/.test(column)) throw new Error("Columna SQL inesperada")
  if (kind === "timestamptz") {
    return `(${column} >= ($1::timestamp AT TIME ZONE '${ZONE}') AND ${column} < ($2::timestamp AT TIME ZONE '${ZONE}'))`
  }
  if (kind === "text") {
    return `(NULLIF(btrim(${column}), '')::timestamp >= $1::timestamp AND NULLIF(btrim(${column}), '')::timestamp < $2::timestamp)`
  }
  return `(${column} >= $1::timestamp AND ${column} < $2::timestamp)`
}

/** $3 es el turno ('manana', 'tarde' o NULL). El día local ya está en `moment`. */
export function shiftSql(moment: string): string {
  return `(
    $3::text IS NULL
    OR (EXTRACT(HOUR FROM ${moment}) < 14 AND $3::text = 'manana')
    OR (EXTRACT(HOUR FROM ${moment}) >= 14 AND $3::text = 'tarde')
  )`
}
