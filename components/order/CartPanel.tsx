"use client"

import { Button } from "@/components/ui/button"
import { Edit2, Minus, Plus, ShoppingCart, Trash2 } from "lucide-react"
import { formatPrice } from "@/lib/utils"
import type { CartItem } from "@/components/order/types"

function lineIsPending(item: CartItem) {
  if (item.saleUnit === "unidad" && item.produto.tipo_precio === "peso") return true
  if (item.produto.tipo_precio === "peso" && !item.scannedPrice && !item.peso_real) return true
  return false
}

function lineDetail(item: CartItem) {
  if (item.saleUnit === "unidad" && item.produto.tipo_precio === "peso") {
    return `${item.quantidade || item.cantidad} u (pendiente de peso)`
  }
  if (item.saleUnit === "unidad" || item.produto.tipo_precio === "unidad") {
    return `${item.quantidade || item.cantidad} u × $${formatPrice(item.produto.precio_unitario || 0)}`
  }
  if (item.produto.tipo_precio === "peso") {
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
      ? "flex h-full min-h-0 w-full flex-col bg-gray-900 text-white"
      : "hidden h-full min-h-0 w-[420px] flex-col border-l border-gray-800/50 bg-gradient-to-b from-gray-900 via-gray-900 to-black shadow-2xl lg:flex xl:w-[460px]"

  return (
    <div className={shell}>
      <div className="flex items-center justify-between gap-3 border-b border-gray-800/50 p-4 pr-12">
        <h3 className="flex items-center gap-3 text-xl font-bold text-white">
          <div className="rounded-xl bg-gradient-to-br from-red-600 to-red-700 p-2.5 shadow-lg shadow-red-900/30">
            <ShoppingCart className="h-6 w-6 text-white" />
          </div>
          Pedido ({cart.filter((item) => item.produto.id_produto !== 999).length})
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
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-16 text-center">
          <ShoppingCart className="mb-4 h-14 w-14 text-gray-600" />
          <p className="text-xl font-semibold text-gray-300">El carrito está vacío</p>
          <p className="mt-1 text-sm text-gray-500">Agregá productos para comenzar</p>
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
                    className="space-y-3 rounded-xl border border-gray-700/50 bg-gradient-to-br from-gray-800/60 to-gray-900/60 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h4 className="mb-1 font-bold leading-snug text-white">{item.produto.nome}</h4>
                        <p className="text-sm font-medium text-gray-300">{lineDetail(item)}</p>
                        {item.observaciones && (
                          <p className="mt-2 rounded-lg border border-gray-800/50 bg-gray-900/50 px-2 py-1 text-xs italic text-gray-400">
                            {item.observaciones}
                          </p>
                        )}
                      </div>
                      <div className="text-right text-xl font-bold text-red-400">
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
                            className="h-11 w-11 border-gray-600 bg-gray-800 p-0 text-white hover:bg-gray-700"
                            aria-label={`Restar ${item.produto.nome}`}
                          >
                            <Minus className="h-5 w-5" />
                          </Button>
                          <span className="min-w-8 text-center text-base font-bold text-white">
                            {item.produto.tipo_precio === "peso" && item.saleUnit !== "unidad"
                              ? item.peso || item.cantidad || 0
                              : item.quantidade || item.cantidad}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => changeCartQuantity(index, 1)}
                            className="h-11 w-11 border-gray-600 bg-gray-800 p-0 text-white hover:bg-gray-700"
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
                            className="h-11 border-gray-600 bg-transparent px-3 text-sm text-gray-200"
                          >
                            <Edit2 className="h-4 w-4" />
                            Nota
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => removeFromCart(index)}
                            className="h-11 w-11 border-red-900/40 bg-transparent p-0 text-red-300 hover:bg-red-900/30"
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

          <div className="z-10 shrink-0 border-t-2 border-gray-800/70 bg-black p-3">
            <div className="mb-3 flex items-center justify-between rounded-xl border border-gray-700/50 bg-gray-800/40 p-3">
              <span className="text-lg font-bold text-gray-200">Total</span>
              <span className="text-2xl font-bold text-red-400">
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
                className="h-14 flex-1 rounded-xl bg-primary text-base font-bold text-primary-foreground hover:bg-primary/90"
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
