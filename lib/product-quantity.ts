export function roundQuantity(value: number, byWeight: boolean) {
  if (byWeight) {
    const rounded = Math.round(value * 100) / 100
    return Math.max(0.1, Math.min(50, rounded))
  }
  return Math.max(1, Math.min(99, Math.floor(value)))
}

export function formatQuantity(value: number) {
  const rounded = Math.round(value * 100) / 100
  return Number.isInteger(rounded) ? String(rounded) : String(rounded)
}
