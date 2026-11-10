"use client"

import { useState, useEffect } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Minus, Plus } from "lucide-react"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

interface ProductDialogProps {
  isOpen: boolean
  onClose: () => void
  product: {
    id: string
    name: string
    price: number
    unit: string
    type: "weight" | "unit" | "portion"
    permite_venta_por_unidad?: boolean
  }
  initialQuantity?: number
  initialObservations?: string
  initialSaleUnit?: "kg" | "unidad"
  onConfirm: (quantity: number, observations: string, customPrice?: number, saleUnit?: "kg" | "unidad") => void
}

export function ProductDialog({
  isOpen,
  onClose,
  product,
  initialQuantity = 1,
  initialObservations = "",
  initialSaleUnit = "kg",
  onConfirm,
}: ProductDialogProps) {
  const [quantity, setQuantity] = useState(initialQuantity)
  const [observations, setObservations] = useState(initialObservations)
  const [customPrice, setCustomPrice] = useState(product.price || 0)
  const [quantityInput, setQuantityInput] = useState(initialQuantity.toString())
  const [hasBeenFocused, setHasBeenFocused] = useState(false)
  const [saleUnit, setSaleUnit] = useState<"kg" | "unidad">(initialSaleUnit)

  useEffect(() => {
    if (isOpen) {
      console.log("[v0] ProductDialog opened with product:", product)
      console.log("[v0] Product permite_venta_por_unidad:", product.permite_venta_por_unidad)
      console.log("[v0] Product type:", product.type)
      console.log("[v0] Should show unit selector:", product.type === "weight" && product.permite_venta_por_unidad)
      console.log("[v0] ProductDialog opened with initialSaleUnit:", initialSaleUnit)
      setQuantity(initialQuantity)
      setObservations(initialObservations)
      setCustomPrice(product.price || 0)
      setQuantityInput(initialQuantity.toString())
      setHasBeenFocused(false)
      setSaleUnit(initialSaleUnit)
    }
  }, [isOpen, initialQuantity, initialObservations, initialSaleUnit])

  const handleInputFocus = () => {
    if (!hasBeenFocused) {
      setQuantityInput("")
      setHasBeenFocused(true)
    }
  }

  const handleQuantityInputChange = (value: string) => {
    setQuantityInput(value)
    const numValue = Number.parseFloat(value)
    if (!isNaN(numValue) && numValue > 0) {
      if (product.type === "weight") {
        if (saleUnit === "unidad") {
          setQuantity(Math.max(1, Math.min(99, Math.floor(numValue))))
        } else {
          const rounded = Math.round(numValue * 10) / 10
          setQuantity(Math.max(0.1, Math.min(50, rounded)))
        }
      } else {
        setQuantity(Math.max(1, Math.min(99, Math.floor(numValue))))
      }
    }
  }

  const handleQuantityChange = (newQuantity: number) => {
    if (product.type === "weight") {
      if (saleUnit === "unidad") {
        const rounded = Math.max(1, Math.min(99, Math.floor(newQuantity)))
        setQuantity(rounded)
        setQuantityInput(rounded.toString())
      } else {
        const rounded = Math.round(newQuantity * 10) / 10
        const final = Math.max(0.1, Math.min(50, rounded))
        setQuantity(final)
        setQuantityInput(final.toString())
      }
    } else {
      const rounded = Math.max(1, Math.min(99, newQuantity))
      setQuantity(rounded)
      setQuantityInput(rounded.toString())
    }
  }

  const incrementQuantity = () => {
    if (product.type === "weight") {
      if (saleUnit === "unidad") {
        handleQuantityChange(quantity + 1)
      } else {
        handleQuantityChange(quantity + 0.5)
      }
    } else {
      handleQuantityChange(quantity + 1)
    }
  }

  const decrementQuantity = () => {
    if (product.type === "weight") {
      if (saleUnit === "unidad") {
        handleQuantityChange(quantity - 1)
      } else {
        handleQuantityChange(quantity - 0.5)
      }
    } else {
      handleQuantityChange(quantity - 1)
    }
  }

  const finalQuantity = quantity
  const effectivePrice = (product.price === 0 ? customPrice : product.price) || 0
  let total: number
  if (product.type === "weight" && saleUnit === "unidad") {
    // When selling by unit, don't calculate total here (price will be determined later)
    total = 0
  } else {
    total = (finalQuantity || 0) * effectivePrice
  }

  const getUnitLabel = () => {
    if (product.type === "weight") {
      return saleUnit === "kg" ? "kg" : "unidades"
    }
    switch (product.type) {
      case "unit":
        return "unidades"
      case "portion":
        return "porciones"
      default:
        return product.unit
    }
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

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md mx-auto bg-card border-0 shadow-2xl rounded-2xl p-0 overflow-hidden">
        {/* Header */}
        <DialogHeader className="bg-gradient-to-r from-primary to-secondary p-6 text-center relative">
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="absolute right-4 top-4 text-primary-foreground hover:bg-white/20 rounded-full"
          >
            <Minus className="h-6 w-6" />
          </Button>
          <DialogTitle className="text-2xl font-bold text-primary-foreground text-balance">{product.name}</DialogTitle>
          {!(product.type === "weight" && saleUnit === "unidad") && (
            <div className="text-primary-foreground/90 text-lg font-medium mt-2">
              ${(effectivePrice || 0).toLocaleString("es-AR")}/{product.unit}
            </div>
          )}
        </DialogHeader>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Price Input for products without price */}
          {product.price === 0 && (
            <div className="bg-muted/50 rounded-2xl p-4">
              <Label className="text-sm font-medium text-foreground mb-2 block">Precio por {product.unit}</Label>
              <Input
                type="number"
                value={customPrice}
                onChange={(e) => setCustomPrice(Number.parseFloat(e.target.value) || 0)}
                placeholder="Ingrese el precio"
                className="text-lg font-semibold text-center rounded-xl border-2"
                min="0"
                step="100"
              />
            </div>
          )}

          {/* Unit Selector for weight products */}
          {product.type === "weight" && product.permite_venta_por_unidad && (
            <div className="bg-muted/50 rounded-2xl p-4">
              <Label className="text-sm font-medium text-foreground mb-2 block text-center">Vender por:</Label>
              <Tabs
                value={saleUnit}
                onValueChange={(value) => {
                  console.log("[v0] SaleUnit changed to:", value)
                  setSaleUnit(value as "kg" | "unidad")
                  setQuantity(1)
                  setQuantityInput("1")
                  setHasBeenFocused(false)
                }}
                className="w-full"
              >
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="kg">Kilogramos</TabsTrigger>
                  <TabsTrigger value="unidad">Unidades</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          )}

          {/* Quantity Selector */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-center text-foreground">Cantidad</h3>

            <div className="flex items-center justify-center gap-4">
              <Button
                variant="outline"
                size="icon"
                onClick={decrementQuantity}
                disabled={
                  product.type === "weight" ? (saleUnit === "kg" ? quantity <= 0.1 : quantity <= 1) : quantity <= 1
                }
                className="h-14 w-14 rounded-full border-2 border-primary/20 hover:border-primary hover:bg-primary hover:text-primary-foreground kiosk-button bg-transparent"
              >
                <Minus className="h-6 w-6" />
              </Button>

              <div className="flex items-center gap-3 bg-white rounded-2xl px-6 py-4 shadow-inner min-w-[180px] justify-center">
                {product.type === "weight" && saleUnit === "kg" ? (
                  <Input
                    type="number"
                    value={quantityInput}
                    onChange={(e) => handleQuantityInputChange(e.target.value)}
                    onFocus={handleInputFocus}
                    className="text-3xl font-bold text-center border-0 bg-transparent p-0 h-auto w-20"
                    min="0.1"
                    max="50"
                    step="0.1"
                    placeholder="0"
                  />
                ) : (
                  <span className="text-3xl font-bold text-foreground">{quantity}</span>
                )}
                <span className="text-lg font-medium text-muted-foreground">{getUnitLabel()}</span>
              </div>

              <Button
                variant="outline"
                size="icon"
                onClick={incrementQuantity}
                disabled={
                  product.type === "weight" ? (saleUnit === "kg" ? quantity >= 50 : quantity >= 99) : quantity >= 99
                }
                className="h-14 w-14 rounded-full border-2 border-primary/20 hover:border-primary hover:bg-primary hover:text-primary-foreground kiosk-button"
              >
                <Plus className="h-6 w-6" />
              </Button>
            </div>
          </div>

          {/* Total Price */}
          {!(product.type === "weight" && saleUnit === "unidad") && (
            <div className="text-center">
              <div className="text-sm text-muted-foreground mb-1">Precio</div>
              <div className="text-2xl font-bold text-primary">
                ${(effectivePrice || 0).toLocaleString("es-AR")}/{product.unit}
              </div>
              <div className="text-sm text-muted-foreground mb-2">Total del producto</div>
              <div className="text-4xl font-bold text-primary">${(total || 0).toLocaleString("es-AR")}</div>
            </div>
          )}

          {product.type === "weight" && saleUnit === "unidad" && (
            <div className="text-center bg-muted/50 rounded-2xl p-4">
              <p className="text-sm text-muted-foreground">El precio se determinará al pesar el producto</p>
            </div>
          )}

          {/* Observations */}
          <div>
            <Label className="text-sm font-medium text-foreground mb-2 block">Observaciones (opcional)</Label>
            <Textarea
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
              placeholder="Agregar comentarios especiales..."
              className="min-h-[80px] resize-none rounded-xl border-2 border-border focus:border-primary text-base"
              maxLength={200}
            />
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 pt-2">
            <Button
              variant="outline"
              onClick={onClose}
              className="flex-1 h-14 text-lg font-semibold rounded-xl border-2 kiosk-button bg-transparent"
            >
              Cancelar
            </Button>
            <Button
              onClick={handleConfirm}
              className="flex-1 h-14 text-lg font-semibold rounded-xl bg-primary hover:bg-primary/90 kiosk-button"
            >
              Agregar al Pedido
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
