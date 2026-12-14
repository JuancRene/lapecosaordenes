"use client"

import { Button } from "@/components/ui/button"
import { Edit2, Minus, Plus, ShoppingCart, Trash2 } from "lucide-react"
import { formatPrice } from "@/lib/utils"
import type { CartItem } from "@/components/order/types"

function soldByWeight(item: CartItem) {
  return item.produto.tipo_precio === "peso" || item.produto.tipo_precio === "kilo"
}

function lineIsPending(item: CartItem) {
  if (item.saleUnit === "unidad" && soldByWeight(item)) return true
  if (item.produto.tipo_precio === "peso" && !item.scannedPrice && !item.peso_real) return true
  return false
}

function lineDetail(item: CartItem) {
  if (item.saleUnit === "unidad" && soldByWeight(item)) {
    return `${item.quantidade || item.cantidad} u (pendiente de peso)`
  }
  if (item.saleUnit === "unidad" || item.produto.tipo_precio === "unidad") {
    return `${item.quantidade || item.cantidad} u × $${formatPrice(item.produto.precio_unitario || 0)}`
  }
  if (soldByWeight(item)) {
    return `${item.peso || item.cantidad || 0} ${item.unidad_venta || "kg"} × $${formatPrice(item.produto.precio_unitario || 0)}`
  }
  if (item.produto.tipo_precio === "porcion") {
    const count = Number(item.quantidade || item.cantidad || 0)
    return `${count} porción${count === 1 ? "" : "es"} × $${formatPrice(item.produto.precio_unitario || 0)}`
  }
  return `${item.quantidade || item.cantidad} u × $${formatPrice(item.produto.precio_unitario || 0)}`
}

export function CartPanel(props: {
  cart: CartItem[]
  editCartItem: (item: CartItem, index: number) => void
  removeFromCart: (index: number) => void
  changeCartQuantity: (index: number, delta: number) => void
  getCartTotal: () => number | null
  handleGoHome: () => void
  handleSaveOrder: () => void
  isSaving: boolean
  isEditMode: boolean
  orderCreatorName: string | null
  orderEditorName: string | null
  variant?: "side" | "sheet"
}) {
  const {
    cart,
    editCartItem,
    removeFromCart,
    changeCartQuantity,
    getCartTotal,
    handleGoHome,
    handleSaveOrder,
    isSaving,
    isEditMode,
    orderCreatorName,
    orderEditorName,
    variant = "side",
  } = props

  const total = getCartTotal()
  const pending = cart.some(lineIsPending)
  const shell =
    variant === "sheet"
      ? "flex h-full min-h-0 w-full flex-col bg-[#fffdf8] text-[#1c1612]"
      : "hidden h-full min-h-0 w-[340px] shrink-0 flex-col border-l border-[#eadfce] bg-[#fffdf8] shadow-[-12px_0_40px_rgba(28,22,18,0.04)] lg:flex"

  return (
    <div className={shell}>
      <div className="flex items-center justify-between gap-3 border-b border-dashed border-[#eadfce] p-5">
        <h3 className="font-display text-3xl text-[#1c1612]">
          Ticket
          <span className="ml-2 text-lg text-[#5c534c]">
            {cart.filter((item) => item.produto.id_produto !== 999).length}
          </span>
        </h3>
        {isEditMode && (orderCreatorName || orderEditorName) && (
          <div className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium">
            <Edit2 className="h-3 w-3 text-blue-300" />
            <span className="text-blue-100">
              {orderEditorName && orderCreatorName !== orderEditorName
                ? `${orderCreatorName} → ${orderEditorName}`
                : orderCreatorName}
            </span>
          </div>
        )}
      </div>

      {cart.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
          <ShoppingCart className="mb-4 h-12 w-12 text-[#c23b2e]/40" />
          <p className="font-display text-2xl text-[#1c1612]">El ticket está vacío</p>
          <p className="mt-1 text-sm text-[#5c534c]">Tocá un producto para sumarlo.</p>
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
            <div className="space-y-3">
              {cart.map((item, index) => {
                const isDelivery = item.produto.id_produto === 999 || item.produto.nome === "Costo de Envío"
                return (
                  <div
                    key={`${item.produto.id_produto}-${index}`}
                    className="space-y-3 rounded-2xl border border-[#eadfce] bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h4 className="mb-1 font-semibold leading-snug text-[#1c1612]">{item.produto.nome}</h4>
                        <p className="text-sm text-[#5c534c]">{lineDetail(item)}</p>
                        {item.observaciones && (
                          <p className="mt-2 rounded-lg border border-gray-800/50 bg-gray-900/50 px-2 py-1 text-xs italic text-gray-400">
                            {item.observaciones}
                          </p>
                        )}
                      </div>
                      <div className="text-right text-lg font-semibold text-[#c23b2e]">
                        {lineIsPending(item) ? (
                          <span className="text-sm font-semibold text-amber-400">Pendiente</span>
                        ) : (
                          `$${formatPrice(item.subtotal || 0)}`
                        )}
                      </div>
                    </div>
                    {!isDelivery && (
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => changeCartQuantity(index, -1)}
                            className="h-12 w-12 rounded-2xl border-[#eadfce] bg-white p-0 text-[#1c1612]"
                            aria-label={`Restar ${item.produto.nome}`}
                          >
                            <Minus className="h-5 w-5" />
                          </Button>
                          <span className="min-w-8 text-center text-base font-bold text-[#1c1612]">
                            {soldByWeight(item) && item.saleUnit !== "unidad"
                              ? item.peso || item.cantidad || 0
                              : item.quantidade || item.cantidad}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => changeCartQuantity(index, 1)}
                            className="h-12 w-12 rounded-2xl border-[#eadfce] bg-white p-0 text-[#1c1612]"
                            aria-label={`Sumar ${item.produto.nome}`}
                          >
                            <Plus className="h-5 w-5" />
                          </Button>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => editCartItem(item, index)}
                            className="h-12 rounded-2xl border-[#eadfce] bg-white px-3 text-sm text-[#1c1612]"
                          >
                            <Edit2 className="h-4 w-4" />
                            Nota
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => removeFromCart(index)}
                            className="h-12 w-12 rounded-2xl border-[#eadfce] bg-white p-0 text-[#c23b2e]"
                            aria-label={`Quitar ${item.produto.nome}`}
                          >
                            <Trash2 className="h-5 w-5" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          <div className="z-10 shrink-0 border-t border-dashed border-[#eadfce] bg-[#fffaf3] p-4">
            <div className="mb-3 flex items-end justify-between">
              <span className="text-sm font-semibold uppercase tracking-wide text-[#5c534c]">Total</span>
              <span className="font-display text-4xl text-[#1c1612]">
                {total === null ? "Pendiente" : `$${formatPrice(total)}`}
              </span>
            </div>
            {pending && (
              <p className="mb-3 text-xs text-amber-300">Hay productos pendientes de peso o de precio.</p>
            )}
            <div className="flex gap-3">
              <Button
                onClick={handleGoHome}
                variant="secondary"
                className="h-14 flex-1 rounded-xl text-base font-bold"
              >
                Cancelar
              </Button>
              <Button
                onClick={handleSaveOrder}
                disabled={isSaving || cart.length === 0}
                className="h-14 flex-[1.4] rounded-2xl bg-[#c23b2e] text-base font-semibold text-white hover:bg-[#a83227]"
              >
                {isSaving ? "Guardando..." : "Guardar pedido"}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
