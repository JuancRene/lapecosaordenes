export const ALLOWED_PICKUP_DAYS = [23, 24, 30, 31] as const

export function createLocalDate(dateString: string): Date {
  const [datePart, timePart] = dateString.split("T")
  const [year, month, day] = datePart.split("-").map(Number)
  const [hours, minutes] = (timePart || "00:00").split(":").map(Number)
  return new Date(year, month - 1, day, hours, minutes)
}

export function formatLocalDate(date: Date): string {
  const year = date.getFullYear()
  const month = (date.getMonth() + 1).toString().padStart(2, "0")
  const day = date.getDate().toString().padStart(2, "0")
  const hours = date.getHours().toString().padStart(2, "0")
  const minutes = date.getMinutes().toString().padStart(2, "0")
  return `${year}-${month}-${day}T${hours}:${minutes}`
}

export function getAllowedDecemberDate(sourceDate = new Date(), direction = 1) {
  const date = new Date(sourceDate)
  const year = date.getFullYear()
  const candidates = ALLOWED_PICKUP_DAYS.map((day) => new Date(year, 11, day))
  const reference = new Date(date)
  reference.setHours(0, 0, 0, 0)

  if (date.getMonth() !== 11) {
    return direction >= 0 ? candidates[0] : candidates[candidates.length - 1]
  }

  const matching = candidates.find((candidate) => (direction >= 0 ? candidate >= reference : candidate <= reference))
  return matching || (direction >= 0 ? new Date(year + 1, 11, 23) : new Date(year - 1, 11, 31))
}

export function calculateDefaultPickupTime(source = new Date()) {
  const now = new Date(source.getTime())
  now.setHours(now.getHours() + 3)
  now.setMinutes(0)
  now.setSeconds(0)
  now.setMilliseconds(0)

  const hours = now.getHours()
  const minutes = now.getMinutes()

  if (hours < 8 || (hours === 8 && minutes < 30)) {
    now.setHours(8, 30, 0, 0)
  } else if ((hours === 13 && minutes >= 30) || (hours > 13 && hours < 17) || (hours === 17 && minutes < 30)) {
    now.setHours(17, 30, 0, 0)
  } else if (hours >= 21) {
    now.setDate(now.getDate() + 1)
    now.setHours(8, 30, 0, 0)
  }

  const allowedDate = getAllowedDecemberDate(now, 1)
  allowedDate.setHours(now.getHours(), now.getMinutes(), 0, 0)
  return formatLocalDate(allowedDate).slice(0, 16)
}

export function getPickupShift(dateTimeString?: string) {
  if (!dateTimeString) return null
  const hour = Number(dateTimeString.split("T")[1]?.slice(0, 2))
  if (!Number.isInteger(hour)) return null
  return hour < 14 ? "mañana" : "tarde"
}

export function validatePickupTime(dateTimeString: string): { valid: boolean; message?: string } {
  if (!dateTimeString) {
    return { valid: false, message: "La fecha y el turno de retiro son obligatorios." }
  }

  const datePart = dateTimeString.split("T")[0]
  const [year, month, day] = datePart.split("-").map(Number)
  const parsedDate = new Date(year, month - 1, day)
  if (
    !year ||
    !month ||
    !day ||
    parsedDate.getFullYear() !== year ||
    parsedDate.getMonth() !== month - 1 ||
    parsedDate.getDate() !== day ||
    month !== 12 ||
    ![23, 24, 30, 31].includes(day)
  ) {
    return { valid: false, message: "Solo se pueden retirar pedidos los días 23, 24, 30 y 31 de diciembre." }
  }

  const timePart = dateTimeString.split("T")[1]
  if (!timePart) {
    return { valid: false, message: "Formato de fecha/hora inválido" }
  }

  const [hoursStr, minutesStr] = timePart.split(":")
  const hours = Number.parseInt(hoursStr, 10)
  const minutes = Number.parseInt(minutesStr, 10)

  if (isNaN(hours) || isNaN(minutes)) {
    return { valid: false, message: "Formato de hora inválido" }
  }

  const timeInMinutes = hours * 60 + minutes
  const morningStart = 8 * 60 + 30
  const morningEnd = 13 * 60 + 30
  const afternoonStart = 17 * 60 + 30
  const afternoonEnd = 21 * 60

  const isInMorningRange = timeInMinutes >= morningStart && timeInMinutes <= morningEnd
  const isInAfternoonRange = timeInMinutes >= afternoonStart && timeInMinutes <= afternoonEnd

  if (!isInMorningRange && !isInAfternoonRange) {
    return {
      valid: false,
      message: "El horario seleccionado está fuera del rango permitido. Horarios: 8:30-13:30hs o 17:30-21:00hs",
    }
  }

  return { valid: true }
}
