/**
 * Convierte una fecha UTC a la zona horaria de Argentina (UTC-3)
 * @param dateString - String de fecha en formato ISO o Date
 * @returns Date object ajustado a Argentina timezone
 */
export function convertToArgentinaTime(dateString: string | Date): Date {
  const date = typeof dateString === "string" ? new Date(dateString) : dateString

  // Crear una fecha con la zona horaria de Argentina explícita
  const argentinaDate = new Date(
    date.toLocaleString("en-US", {
      timeZone: "America/Argentina/Buenos_Aires",
    }),
  )

  return argentinaDate
}

/**
 * Formatea una fecha a formato argentino
 * @param dateString - String de fecha en formato ISO o Date
 * @returns String formateado: "DD/MM/YYYY, HH:mm"
 */
export function formatArgentinaDateTime(dateString: string | Date | undefined): string {
  if (!dateString) return "-"

  try {
    const dateStr = typeof dateString === "string" ? dateString : dateString.toISOString()

    // Match date pattern YYYY-MM-DD or DD/MM/YYYY
    const isoDateMatch = dateStr.match(/(\d{4})-(\d{2})-(\d{2})/)
    const timeMatch = dateStr.match(/(\d{2}):(\d{2})/)

    if (isoDateMatch && timeMatch) {
      const day = isoDateMatch[3]
      const month = isoDateMatch[2]
      const year = isoDateMatch[1]
      const hours = timeMatch[1]
      const minutes = timeMatch[2]

      return `${day}/${month}/${year}, ${hours}:${minutes}`
    }

    return "-"
  } catch (error) {
    console.error("Error formatting date:", error)
    return "-"
  }
}

/**
 * Formatea solo la hora en formato argentino
 * @param dateString - String de fecha en formato ISO o Date
 * @returns String formateado: "HH:mm"
 */
export function formatArgentinaTime(dateString: string | Date | undefined): string {
  if (!dateString) return "-"

  try {
    const dateStr = typeof dateString === "string" ? dateString : dateString.toISOString()

    // Extract HH:MM directly from string using regex (no timezone conversion)
    const timeMatch = dateStr.match(/(\d{2}):(\d{2})/)
    if (timeMatch) {
      return `${timeMatch[1]}:${timeMatch[2]}`
    }

    return "-"
  } catch (error) {
    console.error("Error formatting time:", error)
    return "-"
  }
}
