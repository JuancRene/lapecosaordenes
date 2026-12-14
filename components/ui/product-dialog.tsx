"use client"

import { useEffect, useRef, useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Minus, Plus, X } from "lucide-react"
import { formatQuantity, roundQuantity } from "@/lib/product-quantity"

interface ProductDialogProps {
  isOpen: boolean
  onClose: () => void
  product: {
    id: string | number
    name: string
    price: number
    unit: string
    type: "weight" | "unit" | "portion"
    permite_venta_por_unidad?: boolean
  }
  initialQuantity?: number
  initialObservations?: string
  initialSaleUnit?: "kg" | "unidad" | "porcion"
  confirmLabel?: string
  onConfirm: (quantity: number, observations: string, customPrice?: number, saleUnit?: "kg" | "unidad" | "porcion") => void
}

const KG_PRESETS = [
  { label: "1/4", value: 0.25 },
  { label: "1/2", value: 0.5 },
  { label: "3/4", value: 0.75 },
  { label: "1", value: 1 },
  { label: "1½", value: 1.5 },
  { label: "2", value: 2 },
]

const COUNT_PRESETS = [1, 2, 3, 4, 5, 6]

export function toDialogProduct(product?: {
  id_produto?: number
  nome?: string
  precio_unitario?: string | number
  tipo_precio?: string
  permite_venta_por_unidad?: boolean
} | null) {
  if (!product) return { id: "", name: "", price: 0, unit: "u", type: "unit" as const }
  const weight = product.tipo_precio === "peso" || product.tipo_precio === "kilo"
  return {
    id: product.id_produto || "",
    name: product.nome || "",
    price: Number(product.precio_unitario || 0),
    unit: weight ? "kg" : product.tipo_precio === "porcion" ? "porción" : "u",
    type: weight ? "weight" as const : product.tipo_precio === "porcion" ? "portion" as const : "unit" as const,
    permite_venta_por_unidad: Boolean(product.permite_venta_por_unidad),
  }
}

export function ProductDialog({
  isOpen,
  onClose,
  product,
  initialQuantity = 1,
  initialObservations = "",
  initialSaleUnit = "kg",
  confirmLabel = "Agregar al pedido",
  onConfirm,
}: ProductDialogProps) {
  const [quantity, setQuantity] = useState(initialQuantity)
  const [observations, setObservations] = useState(initialObservations)
  const [customPrice, setCustomPrice] = useState(product.price || 0)
  const [quantityInput, setQuantityInput] = useState(initialQuantity.toString())
  const [saleUnit, setSaleUnit] = useState<"kg" | "unidad" | "porcion">(initialSaleUnit)
  const quantityRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isOpen) {
      setQuantity(initialQuantity)
      setObservations(initialObservations)
      setCustomPrice(product.price || 0)
      setQuantityInput(formatQuantity(initialQuantity))
      setSaleUnit(initialSaleUnit)
    }
  }, [isOpen, initialQuantity, initialObservations, initialSaleUnit, product.price])

  const sellingByCount = product.type !== "weight" || saleUnit === "unidad"

  const handleQuantityInputChange = (value: string) => {
    setQuantityInput(value)
    const numValue = Number.parseFloat(value.replace(",", "."))
    if (!isNaN(numValue) && numValue > 0) {
      setQuantity(roundQuantity(numValue, product.type === "weight" && saleUnit !== "unidad"))
    }
  }

  const handleQuantityChange = (newQuantity: number) => {
    const final = roundQuantity(newQuantity, product.type === "weight" && saleUnit !== "unidad")
    setQuantity(final)
    setQuantityInput(formatQuantity(final))
  }

  const incrementQuantity = () => {
    if (product.type === "weight" && saleUnit !== "unidad") handleQuantityChange(quantity + 0.25)
    else handleQuantityChange(quantity + 1)
  }

  const decrementQuantity = () => {
    if (product.type === "weight" && saleUnit !== "unidad") handleQuantityChange(quantity - 0.25)
    else handleQuantityChange(quantity - 1)
  }

  const finalQuantity = quantity
  const effectivePrice = (product.price === 0 ? customPrice : product.price) || 0
  const priceLater = product.type === "weight" && saleUnit === "unidad"
  const total = priceLater ? 0 : (finalQuantity || 0) * effectivePrice

  const getUnitLabel = () => {
    if (product.type === "weight") return saleUnit === "kg" ? "kg" : "unidades"
    if (product.type === "portion") return "porciones"
    if (product.type === "unit") return "unidades"
    return product.unit
  }

  const handleConfirm = () => {
    onConfirm(
      finalQuantity,
      observations,
      product.price === 0 ? customPrice : undefined,
      product.type === "weight" ? saleUnit : undefined,
    )
    onClose()
  }

  const priceUnit = product.type === "unit" ? "unidad" : product.unit
  const priceLine = priceLater
    ? "Se cobra cuando se pesa"
    : `$${Math.round(effectivePrice).toLocaleString("es-AR")} / ${priceUnit}`

  const atMin = product.type === "weight" && saleUnit === "kg" ? quantity <= 0.1 : quantity <= 1
  const atMax = product.type === "weight" && saleUnit === "kg" ? quantity >= 50 : quantity >= 99

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent
        className="pecosa max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100vw-2rem))] max-w-lg gap-0 overflow-y-auto rounded-3xl border border-[#eadfce] bg-[#fffdf8] p-0 text-[#1c1612] shadow-[0_24px_60px_rgba(28,22,18,0.18)]"
        style={{ top: "1rem", left: "50%", translate: "-50% 0", transform: "none", animation: "none" }}
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          quantityRef.current?.focus()
          quantityRef.current?.select()
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return
          if (event.target instanceof HTMLTextAreaElement) return
          if (event.target instanceof HTMLButtonElement) return
          event.preventDefault()
          handleConfirm()
        }}
      >
        <DialogHeader className="border-b border-[#eadfce] bg-[#fffaf3] px-5 py-4 text-left">
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="absolute right-4 top-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#eadfce] bg-white text-[#1c1612]"
          >
            <X className="h-5 w-5" />
          </button>
          <DialogTitle className="pr-14 font-display text-3xl leading-none text-[#1c1612]">{product.name}</DialogTitle>
          <DialogDescription className="mt-2 text-lg text-[#5c534c]">{priceLine}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 px-5 py-4">
          {product.price === 0 && (
            <label className="block text-sm font-semibold text-[#5c534c]">
              Precio por {product.unit}
              <input
                type="number"
                value={customPrice}
                onChange={(event) => setCustomPrice(Number.parseFloat(event.target.value) || 0)}
                min="0"
                step="100"
                className="mt-2 h-14 w-full rounded-2xl border border-[#eadfce] bg-white text-center text-2xl font-semibold text-[#1c1612] outline-none focus:ring-2 focus:ring-[#c23b2e]"
              />
            </label>
          )}

          {product.type === "weight" && product.permite_venta_por_unidad && (
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#f6f1e7] p-1.5">
              {([
                ["kg", "Kilogramos"],
                ["unidad", "Unidades"],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setSaleUnit(value)
                    setQuantity(1)
                    setQuantityInput("1")
                  }}
                  className={`h-12 rounded-xl text-base font-semibold ${
                    saleUnit === value ? "bg-[#c23b2e] text-white" : "bg-transparent text-[#1c1612]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <div>
            <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-[#5c534c]">Cantidad</p>
            <div className="mb-3 grid grid-cols-6 gap-2">
              {(sellingByCount ? COUNT_PRESETS.map((value) => ({ label: String(value), value })) : KG_PRESETS).map((preset) => {
                const selected = Math.abs(quantity - preset.value) < 0.001
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => handleQuantityChange(preset.value)}
                    className={`h-12 rounded-2xl text-base font-semibold ${
                      selected ? "bg-[#241c17] text-[#f6f1e7]" : "border border-[#eadfce] bg-white text-[#1c1612]"
                    }`}
                  >
                    {preset.label}
                  </button>
                )
              })}
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={decrementQuantity}
                disabled={atMin}
                aria-label="Restar"
                className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#eadfce] bg-white text-[#1c1612] disabled:opacity-40"
              >
                <Minus className="h-6 w-6" />
              </button>
              <label className="flex min-w-[180px] items-center justify-center gap-2 rounded-2xl border border-[#eadfce] bg-white px-4 py-2">
                <input
                  ref={quantityRef}
                  value={quantityInput}
                  onChange={(event) => handleQuantityInputChange(event.target.value)}
                  onFocus={(event) => event.currentTarget.select()}
                  inputMode="decimal"
                  aria-label="Cantidad"
                  className="w-24 border-0 bg-transparent text-center font-display text-5xl text-[#1c1612] outline-none"
                />
                <span className="text-lg text-[#5c534c]">{getUnitLabel()}</span>
              </label>
              <button
                type="button"
                onClick={incrementQuantity}
                disabled={atMax}
                aria-label="Sumar"
                className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#eadfce] bg-white text-[#1c1612] disabled:opacity-40"
              >
                <Plus className="h-6 w-6" />
              </button>
            </div>
          </div>

          {priceLater ? (
            <p className="rounded-2xl bg-[#f6f1e7] px-4 py-3 text-center text-sm text-[#5c534c]">
              El precio se define al pesar el producto.
            </p>
          ) : (
            <div className="rounded-3xl bg-[#f6f1e7] px-5 py-4 text-center">
              <p className="text-sm font-semibold uppercase tracking-wide text-[#5c534c]">Total</p>
              <p className="font-display text-5xl leading-none text-[#1c1612]">${Math.round(total).toLocaleString("es-AR")}</p>
            </div>
          )}

          <label className="block text-sm font-semibold text-[#5c534c]">
            Observaciones
            <textarea
              value={observations}
              onChange={(event) => setObservations(event.target.value)}
              placeholder="Opcional"
              maxLength={200}
              rows={2}
              className="mt-2 min-h-14 w-full resize-none rounded-2xl border border-[#eadfce] bg-white px-3 py-2 text-base text-[#1c1612] outline-none focus:ring-2 focus:ring-[#c23b2e]"
            />
          </label>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="h-14 flex-1 rounded-2xl border border-[#eadfce] bg-white text-base font-semibold text-[#1c1612]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="h-14 flex-[1.4] rounded-2xl bg-[#c23b2e] text-base font-semibold text-white"
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
