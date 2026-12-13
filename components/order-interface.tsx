"use client"

import { useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { useToast } from "@/hooks/use-toast"
import { AppHeader } from "./app-header"
import { ProductDialog } from "@/components/ui/product-dialog"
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
        <div className="flex flex-col h-screen bg-background">
          <AppHeader
            employee={employee}
            currentView={currentView}
            onNavigate={navigate}
            onLogout={onLogout}
            sellerNumber={sellerNumber}
            onSellerNumberChange={handleSellerNumberChange}
          />
          <ProductsViewPanel
            onBack={() => setCurrentView("home")}
            onProductClick={order.addToCart}
            onBarcodeScanner={openScanner}
          />
        </div>
        {scannerDialog}
      </>
    )
  }

  if (currentView === "admin") {
    return (
      <>
        <div className="flex flex-col h-screen bg-background">
          <AppHeader
            employee={employee}
            currentView={currentView}
            onNavigate={navigate}
            onLogout={onLogout}
            sellerNumber={sellerNumber}
            onSellerNumberChange={handleSellerNumberChange}
          />
          <AdminPanel onBack={() => setCurrentView("home")} onEditOrder={onEditOrder} />
        </div>
        {scannerDialog}
      </>
    )
  }

  if (currentView === "orders") {
    return (
      <>
        <div className="flex flex-col h-screen bg-background">
          <AppHeader
            employee={employee}
            currentView={currentView}
            onNavigate={navigate}
            onLogout={onLogout}
            sellerNumber={sellerNumber}
            onSellerNumberChange={handleSellerNumberChange}
          />
          <OrdersDashboard employee={employee} onBack={() => setCurrentView("home")} onEditOrder={onEditOrder} />
        </div>
        {scannerDialog}
      </>
    )
  }

  return (
    <div className="flex flex-col h-screen bg-background">
      <AppHeader
        employee={employee}
        currentView={currentView}
        onNavigate={navigate}
        onLogout={onLogout}
        onBarcodeScanner={openScanner}
      />
      <div className="flex-1 overflow-hidden">
        <div className="flex h-full">
          <div className="flex-1 p-6 overflow-y-auto">
            {order.showCustomerForm ? (
              <CustomerForm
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
            ) : (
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
              />
            )}
          </div>
          {!order.showCustomerForm && (
            <CartPanel
              cart={order.cart}
              editCartItem={order.editCartItem}
              removeFromCart={order.removeFromCart}
              getCartTotal={order.getCartTotal}
              handleGoHome={order.handleGoHome}
              handleSaveOrder={order.handleSaveOrder}
              isSaving={order.isSaving}
              isEditMode={order.isEditMode}
              orderCreatorName={order.orderCreatorName}
              orderEditorName={order.orderEditorName}
            />
          )}
        </div>
      </div>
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
        onLogout={onLogout}
      />
      {scannerDialog}
    </div>
  )
}
