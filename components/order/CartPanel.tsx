"use client"

import { Button } from "@/components/ui/button"
import { Edit2, ShoppingCart, Trash2 } from "lucide-react"
import { formatPrice } from "@/lib/utils"
import type { CartItem } from "@/components/order/types"

export function CartPanel(props: {
  cart: CartItem[]
  editCartItem: (item: CartItem, index: number) => void
  removeFromCart: (index: number) => void
  getCartTotal: () => number | null
  handleGoHome: () => void
  handleSaveOrder: () => void
  isSaving: boolean
  isEditMode: boolean
  orderCreatorName: string | null
  orderEditorName: string | null
}) {
  const {
    cart,
    editCartItem,
    removeFromCart,
    getCartTotal,
    handleGoHome,
    handleSaveOrder,
    isSaving,
    isEditMode,
    orderCreatorName,
    orderEditorName,
  } = props

  return (
            <div className="w-[400px] bg-gradient-to-b from-gray-900 via-gray-900 to-black border-l border-gray-800/50 shadow-2xl flex flex-col h-screen">
              <div className="flex items-center justify-between p-4 border-b border-gray-800/50 flex-shrink-0">
                <h3 className="text-2xl font-bold flex items-center gap-3 text-white">
                  <div className="bg-gradient-to-br from-red-600 to-red-700 p-2.5 rounded-xl shadow-lg shadow-red-900/30">
                    <ShoppingCart className="h-6 w-6 text-white" />
                  </div>
                  Carrito ({cart.length})
                </h3>
                {isEditMode && (orderCreatorName || orderEditorName) && (
                  <div className="flex items-center gap-2 bg-white/10 px-3 py-1.5 rounded-full text-xs font-medium shadow-inner">
                    <Edit2 className="h-3 w-3 text-blue-300" />
                    {orderEditorName && orderCreatorName !== orderEditorName ? (
                      <span>
                        Editando: <span className="font-bold text-blue-200">{orderCreatorName}</span> →{" "}
                        <span className="font-bold text-blue-200">{orderEditorName}</span>
                      </span>
                    ) : (
                      <span>
                        Editando pedido de: <span className="font-bold text-blue-200">{orderCreatorName}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>

              {cart.length === 0 ? (
                <div className="text-center py-16 flex-1 flex flex-col items-center justify-center px-4">
                  <div className="bg-gradient-to-br from-gray-800/40 to-gray-900/40 rounded-2xl w-28 h-28 flex items-center justify-center mx-auto mb-6 border border-gray-800/50 shadow-inner">
                    <ShoppingCart className="h-14 w-14 text-gray-600" />
                  </div>
                  <p className="text-xl font-semibold text-gray-300 mb-2">El carrito está vacío</p>
                  <p className="text-sm text-gray-500">Agrega productos para comenzar</p>
                </div>
              ) : (
                <>
                  <div className="overflow-y-auto px-4 py-4" style={{ maxHeight: "calc(100vh - 350px)" }}>
                    <div className="space-y-3">
                      {cart.map(
                        (
                          item,
                          index, // Added index here
                        ) => (
                          <div
                            key={item.produto.id_produto}
                            className="bg-gradient-to-br from-gray-800/60 to-gray-900/60 rounded-xl p-4 space-y-3 border border-gray-700/50 hover:border-gray-600/50 transition-all duration-200 shadow-lg backdrop-blur-sm"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex-1 min-w-0">
                                <h4 className="font-bold text-white text-balance leading-snug mb-1.5">
                                  {item.produto.nome}
                                </h4>
                                <div className="text-sm text-gray-400 font-medium">
                                  {item.saleUnit === "unidad" && item.produto.tipo_precio === "peso" ? (
                                    `${item.quantidade || item.cantidad} u (Pendiente)`
                                  ) : item.saleUnit === "unidad" ? (
                                    <>
                                      {item.quantidade || item.cantidad} u ×{" "}
                                      <span className="text-gray-300">
                                        ${formatPrice(item.produto.precio_unitario || 0)}
                                      </span>
                                    </>
                                  ) : item.produto.tipo_precio === "peso" ? (
                                    <>
                                      {item.peso || item.cantidad || 0} {item.unidad_venta || "kg"} ×{" "}
                                      <span className="text-gray-300">
                                        ${formatPrice(item.produto.precio_unitario || 0)}
                                      </span>
                                    </>
                                  ) : item.produto.tipo_precio === "porcion" ? (
                                    <>
                                      {item.quantidade || item.cantidad} porción
                                      {item.quantidade || item.cantidad > 1 ? "es" : ""} ×{" "}
                                      <span className="text-gray-300">
                                        ${formatPrice(item.produto.precio_unitario || 0)}
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      {item.quantidade || item.cantidad} u ×{" "}
                                      <span className="text-gray-300">
                                        ${formatPrice(item.produto.precio_unitario || 0)}
                                      </span>
                                    </>
                                  )}
                                </div>
                                {item.observaciones && (
                                  <div className="text-xs text-gray-500 mt-2 italic bg-gray-900/50 rounded-lg px-2 py-1 border border-gray-800/50">
                                    {item.observaciones}
                                  </div>
                                )}
                              </div>
                              <div className="text-right flex flex-col items-end gap-2">
                                <div className="font-bold text-xl text-red-400">
                                  {item.saleUnit === "unidad" && item.produto.tipo_precio === "peso" ? (
                                    <span className="text-sm text-amber-400 font-semibold">Pendiente</span>
                                  ) : item.produto.tipo_precio === "peso" && !item.scannedPrice && !item.peso_real ? (
                                    <span className="text-sm text-amber-400 font-semibold">Pendiente</span>
                                  ) : (
                                    `$${formatPrice(item.subtotal || 0)}`
                                  )}
                                </div>
                                {item.produto.id_produto !== 999 && item.produto.nome !== "Costo de Envío" && (
                                  <div className="flex gap-1.5">
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => editCartItem(item, index)} // Pass index here
                                      className="h-8 w-8 p-0 hover:bg-gray-700/50 text-gray-400 hover:text-white rounded-lg transition-all"
                                    >
                                      <Edit2 className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => removeFromCart(index)}
                                      className="h-8 w-8 p-0 hover:bg-red-900/30 text-gray-400 hover:text-red-400 rounded-lg transition-all"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        ),
                      )}
                    </div>
                  </div>

                  <div className="border-t-2 border-gray-800/70 p-3 flex-shrink-0 bg-black/100 z-10 backdrop-blur-sm">
                    {/* Remove the special delivery cost display card (lines 2754-2762) */}
                    {/* The delivery cost will now appear in the cart items list */}

                    <div className="flex justify-between items-center mb-3 bg-gradient-to-r from-gray-800/40 to-gray-900/40 rounded-xl p-3 border border-gray-700/50">
                      <span className="text-lg font-bold text-gray-300">Total:</span>
                      <span className="text-2xl font-bold text-red-400">
                        {getCartTotal() === null ? (
                          <span className="text-sm text-amber-400 font-semibold">Pendiente</span>
                        ) : (
                          `$${formatPrice(getCartTotal() as number)}`
                        )}
                      </span>
                    </div>
                    <div className="flex gap-3">
                      <Button
                        onClick={handleGoHome}
                        variant="secondary"
                        className="flex-1 h-14 text-lg font-bold text-foreground rounded-xl shadow-inner"
                      >
                        Cancelar
                      </Button>
                      <Button
                        onClick={handleSaveOrder}
                        disabled={isSaving || cart.length === 0}
                        className="flex-1 h-14 text-lg font-bold rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground kiosk-button shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isSaving ? "Guardando..." : "Guardar Pedido"}
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </div>
  )
}
