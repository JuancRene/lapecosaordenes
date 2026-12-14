"use client"

import { useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { useToast } from "@/hooks/use-toast"
import { formatPrice } from "@/lib/utils"
import { AppHeader } from "./app-header"
import { OrderChat } from "./order-chat"
import { ProductDialog } from "@/components/ui/product-dialog"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { OrderSuccessDialog } from "@/components/order-success-dialog"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { CartPanel } from "@/components/order/CartPanel"
import { CustomerForm } from "@/components/order/CustomerForm"
import { ProductGrid } from "@/components/order/ProductGrid"
import type { OrderInterfaceProps, OrderView } from "@/components/order/types"
import { useCart } from "@/hooks/use-cart"
import { useCustomerSearch } from "@/hooks/use-customer-search"
import { useProducts } from "@/hooks/use-products"

function PanelLoading() {
  return <p className="p-6 text-sm text-muted-foreground">Cargando…</p>
}

const OrdersDashboard = dynamic(
  () => import("@/components/orders-dashboard").then((mod) => mod.OrdersDashboard),
  { loading: PanelLoading },
)
const AdminPanel = dynamic(() => import("@/components/admin-panel").then((mod) => mod.AdminPanel), {
  loading: PanelLoading,
})
const ProductsViewPanel = dynamic(
  () => import("@/components/products-view-panel").then((mod) => mod.ProductsViewPanel),
  { loading: PanelLoading },
)
const BarcodeScannerInterface = dynamic(
  () => import("@/components/barcode-scanner-interface").then((mod) => mod.BarcodeScannerInterface),
  { loading: PanelLoading },
)

export default function OrderInterface({
  employee,
  onLogout,
  editOrderId,
  onEditOrder,
  onClearEditMode,
}: OrderInterfaceProps) {
  const { toast } = useToast()
  const [sellerNumber, setSellerNumber] = useState("")
  const [currentView, setCurrentView] = useState<OrderView>("home")
  const [isScannerModalOpen, setIsScannerModalOpen] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const clearSearchRef = useRef<() => void>(() => {})

  const products = useProducts(toast)
  const order = useCart({
    toast,
    employee,
    sellerNumber,
    deliveryCost: products.deliveryCost,
    editOrderId,
    onClearEditMode,
    setCurrentView,
    clearSearchRef,
  })
  const search = useCustomerSearch(order.setCustomer)
  clearSearchRef.current = search.clearSearch

  useEffect(() => {
    if (order.showSuccessDialog) setCartOpen(false)
  }, [order.showSuccessDialog])

  useEffect(() => {
    setSellerNumber(sessionStorage.getItem("seller_number") || "")
  }, [])

  useEffect(() => {
    const handleResizeObserverError = (event: ErrorEvent) => {
      if (event.message === "ResizeObserver loop completed with undelivered notifications.") {
        event.preventDefault()
        event.stopPropagation()
        return false
      }
    }
    window.addEventListener("error", handleResizeObserverError)
    return () => window.removeEventListener("error", handleResizeObserverError)
  }, [])

  const handleSellerNumberChange = (value: string) => {
    setSellerNumber(value)
    sessionStorage.setItem("seller_number", value)
    order.setValidationErrors((prev) => (prev.sellerNumber ? { ...prev, sellerNumber: "" } : prev))
  }

  const navigate = (view: string) => setCurrentView(view as OrderView)
  const openScanner = () => setIsScannerModalOpen(true)

  const chat = (
    <OrderChat
      employee={employee}
      vendedorNumero={sellerNumber}
      onEditDraft={(draft) => {
        order.applyDraft(draft)
        setCurrentView("home")
      }}
    />
  )

  const scannerDialog = (
    <Dialog open={isScannerModalOpen} onOpenChange={setIsScannerModalOpen}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Escáner de Códigos de Barras</DialogTitle>
        </DialogHeader>
        {isScannerModalOpen ? <BarcodeScannerInterface /> : null}
      </DialogContent>
    </Dialog>
  )

  if (currentView === "products") {
    return (
      <>
        <AppHeader
          employee={employee}
          currentView={currentView}
          onNavigate={navigate}
          onLogout={onLogout}
          sellerNumber={sellerNumber}
          onSellerNumberChange={handleSellerNumberChange}
        >
          <ProductsViewPanel
            onBack={() => setCurrentView("home")}
            onProductClick={order.addToCart}
            onBarcodeScanner={openScanner}
          />
        </AppHeader>
        {chat}
        {scannerDialog}
      </>
    )
  }

  if (currentView === "admin") {
    return (
      <>
        <AppHeader
          employee={employee}
          currentView={currentView}
          onNavigate={navigate}
          onLogout={onLogout}
          sellerNumber={sellerNumber}
          onSellerNumberChange={handleSellerNumberChange}
        >
          <div className="h-full overflow-y-auto">
            <AdminPanel onBack={() => setCurrentView("home")} onEditOrder={onEditOrder} />
          </div>
        </AppHeader>
        {chat}
        {scannerDialog}
      </>
    )
  }

  if (currentView === "orders") {
    return (
      <>
        <AppHeader
          employee={employee}
          currentView={currentView}
          onNavigate={navigate}
          onLogout={onLogout}
          sellerNumber={sellerNumber}
          onSellerNumberChange={handleSellerNumberChange}
        >
          <div className="h-full overflow-y-auto">
            <OrdersDashboard employee={employee} onBack={() => setCurrentView("home")} onEditOrder={onEditOrder} />
          </div>
        </AppHeader>
        {chat}
        {scannerDialog}
      </>
    )
  }

  return (
    <AppHeader
      employee={employee}
      currentView={currentView}
      onNavigate={navigate}
      onLogout={onLogout}
      sellerNumber={sellerNumber}
      onSellerNumberChange={handleSellerNumberChange}
    >
      <div className="flex h-full min-h-0">
        <div className={`${order.showCustomerForm ? "flex" : "hidden"} min-h-0 w-full flex-col overflow-y-auto border-[#eadfce] bg-[#fffaf3] p-4 lg:flex lg:w-[360px] lg:shrink-0 lg:border-r lg:p-5`}>
          <CustomerForm
            panel
            customer={order.customer}
            setCustomer={order.setCustomer}
            validationErrors={order.validationErrors}
            setValidationErrors={order.setValidationErrors}
            customerSearchTerm={search.customerSearchTerm}
            setCustomerSearchTerm={search.setCustomerSearchTerm}
            isSearchingCustomers={search.isSearchingCustomers}
            showCustomerResults={search.showCustomerResults}
            customerSearchResults={search.customerSearchResults}
            handleSelectCustomer={search.handleSelectCustomer}
            handleCustomerSubmit={order.handleCustomerSubmit}
            sellerNumber={sellerNumber}
            handleSellerNumberChange={handleSellerNumberChange}
          />
        </div>
        <div className={`${order.showCustomerForm ? "hidden" : "block"} min-h-0 min-w-0 flex-1 overflow-y-auto p-4 pb-28 lg:block lg:p-6 lg:pb-6`}>
          <ProductGrid
            categorias={products.categorias}
            selectedCategory={products.selectedCategory}
            setSelectedCategory={products.setSelectedCategory}
            handleManualRefresh={products.handleManualRefresh}
            isRefreshing={products.isRefreshing}
            searchTerm={products.searchTerm}
            setSearchTerm={products.setSearchTerm}
            filteredProducts={products.filteredProducts}
            addToCart={order.addToCart}
            setShowCustomerForm={order.setShowCustomerForm}
            customer={order.customer}
          />
        </div>
        <CartPanel
              cart={order.cart}
              editCartItem={order.editCartItem}
              removeFromCart={order.removeFromCart}
              changeCartQuantity={order.changeCartQuantity}
              getCartTotal={order.getCartTotal}
              handleGoHome={order.handleGoHome}
              handleSaveOrder={order.handleSaveOrder}
              isSaving={order.isSaving}
              isEditMode={order.isEditMode}
              orderCreatorName={order.orderCreatorName}
              orderEditorName={order.orderEditorName}
            />
        </div>
      {!order.showCustomerForm && (
        <>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="fixed inset-x-0 bottom-0 z-40 flex min-h-14 items-center justify-between gap-3 border-t border-[#eadfce] bg-[#fffaf3] px-4 py-3 text-[#1c1612] shadow-[0_-8px_24px_rgba(28,22,18,0.08)] lg:hidden"
          >
            <span className="text-sm font-semibold">
              {order.cart.filter((item) => item.produto.id_produto !== 999).length} productos
            </span>
            <span className="text-lg font-bold text-[#c23b2e]">
              {order.getCartTotal() === null ? "Pendiente" : `$${formatPrice(order.getCartTotal() as number)}`}
            </span>
            <span className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">Ver pedido</span>
          </button>
          <Sheet open={cartOpen} onOpenChange={setCartOpen}>
            <SheetContent side="bottom" className="h-[85dvh] gap-0 bg-[#fffdf8] p-0 text-[#1c1612] [&>button]:flex [&>button]:h-12 [&>button]:w-12 [&>button]:items-center [&>button]:justify-center">
              <SheetTitle className="sr-only">Pedido</SheetTitle>
              <CartPanel
                variant="sheet"
                cart={order.cart}
                editCartItem={order.editCartItem}
                removeFromCart={order.removeFromCart}
                changeCartQuantity={order.changeCartQuantity}
                getCartTotal={order.getCartTotal}
                handleGoHome={() => {
                  setCartOpen(false)
                  order.handleGoHome()
                }}
                handleSaveOrder={order.handleSaveOrder}
                isSaving={order.isSaving}
                isEditMode={order.isEditMode}
                orderCreatorName={order.orderCreatorName}
                orderEditorName={order.orderEditorName}
              />
            </SheetContent>
          </Sheet>
        </>
      )}
      <ProductDialog
        isOpen={order.showProductDialog}
        onClose={() => order.setShowProductDialog(false)}
        product={
          order.selectedProduct
            ? {
                id: order.selectedProduct.id_produto,
                name: order.selectedProduct.nome,
                price: Number(order.selectedProduct.precio_unitario || 0),
                unit:
                  order.selectedProduct.tipo_precio === "peso"
                    ? "kg"
                    : order.selectedProduct.tipo_precio === "unidad"
                      ? "u"
                      : "porción",
                type:
                  order.selectedProduct.tipo_precio === "peso"
                    ? "weight"
                    : order.selectedProduct.tipo_precio === "unidad"
                      ? "unit"
                      : "portion",
                permite_venta_por_unidad: order.selectedProduct.permite_venta_por_unidad,
              }
            : {
                id: "",
                name: "",
                price: 0,
                unit: "u",
                type: "unit" as const,
              }
        }
        initialQuantity={
          order.editingCartItemIndex !== null && order.cart[order.editingCartItemIndex]
            ? order.cart[order.editingCartItemIndex].quantidade || order.cart[order.editingCartItemIndex].cantidad || 1
            : 1
        }
        initialObservations={
          order.editingCartItemIndex !== null && order.cart[order.editingCartItemIndex]
            ? order.cart[order.editingCartItemIndex].observaciones || ""
            : ""
        }
        initialSaleUnit={
          order.editingCartItemIndex !== null && order.cart[order.editingCartItemIndex]
            ? order.cart[order.editingCartItemIndex].saleUnit
            : "kg"
        }
        onConfirm={order.handleProductDialogConfirm}
      />
      <OrderSuccessDialog
        open={order.showSuccessDialog && order.lastOrderId !== null}
        onOpenChange={order.setShowSuccessDialog}
        orderId={order.lastOrderId || 0}
        onNewOrder={order.handleNewOrder}
        onPrintTicket={order.handlePrintTicket}
      />
      {scannerDialog}
      {chat}
    </AppHeader>
  )
}
