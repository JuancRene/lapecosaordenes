import { twMerge } from "tailwind-merge"

type ClassValue = string | number | boolean | undefined | null | ClassValue[]

function clsx(...inputs: ClassValue[]): string {
  const classes: string[] = []

  for (const input of inputs) {
    if (!input) continue

    if (typeof input === "string" || typeof input === "number") {
      classes.push(String(input))
    } else if (Array.isArray(input)) {
      const nested = clsx(...input)
      if (nested) classes.push(nested)
    }
  }

  return classes.join(" ")
}

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(...inputs))
}

export function formatPrice(price: number | string | null | undefined): string {
  if (price === null || price === undefined || price === "") {
    return "0"
  }

  const numPrice = typeof price === "string" ? Number.parseFloat(price) : price
  if (isNaN(numPrice)) {
    return "0"
  }

  return Math.round(numPrice).toLocaleString("es-AR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })
}

export function formatAddress(
  calle: string | null | undefined,
  numero: string | number | null | undefined,
  piso: string | null | undefined,
  departamento: string | null | undefined,
): string {
  const parts: string[] = []

  if (calle) parts.push(String(calle).trim())
  if (numero) parts.push(String(numero).trim())
  if (piso) parts.push(String(piso).trim())
  if (departamento) parts.push(String(departamento).trim())

  return parts.length > 0 ? parts.join(" ") : ""
}
