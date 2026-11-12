"use client"

import { useState, useEffect, useCallback, useRef, useMemo } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Search, ShoppingCart, Edit2, Trash2, ChevronUp, ChevronDown, RefreshCw } from "lucide-react"
import type { Empleado, Produto, Cliente } from "@/lib/database"
import { useToast } from "@/hooks/use-toast"
import { OrdersDashboard } from "@/components/orders-dashboard"
import { AdminPanel } from "@/components/admin-panel"
import { ProductsViewPanel } from "@/components/products-view-panel"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { formatPrice } from "@/lib/utils"
// import { getThermalPrinter } from "@/lib/thermal-printer" // Import thermal printer utility
import { printTicket } from "@/lib/print-utils" // Importar función compartida de impresión
import { AppHeader } from "./app-header"
import { ProductDialog } from "@/components/ui/product-dialog"
import { OrderSuccessDialog } from "@/components/order-success-dialog" // Import OrderSuccessDialog
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog" // Import Dialog components
import { BarcodeScannerInterface } from "@/components/barcode-scanner-interface" // Import BarcodeScannerInterface

interface OrderInterfaceProps {
  employee: Empleado
  onLogout: () => void
  editOrderId?: number // Add editOrderId prop for editing existing orders
  onEditOrder?: (orderId: number) => void
  onClearEditMode?: () => void
}

interface CartItem {
  produto: Produto
  cantidad: number
  observaciones?: string
  peso?: number // Weight in the current unit (g or kg)
  unit?: string // Unit for weight display (grams or kilograms)
  saleUnit?: "kg" | "unidad" | "porcion" // Added "porcion"
  scannedPrice?: number // Added to store price from barcode scan
  quantidade?: number // Alias for cantidad
  precio?: number // Price for the item in cart
  peso_real?: number // Real weight, might be different from 'peso' if displayed in different units
  unidad_venta?: string // Unit of sale
  subtotal?: number // Subtotal for the item
}

type CustomerData = {
  nombre: string
  apellido: string
  telefono: string
  direccion: string
  numero_calle?: string // Nuevo campo para el número
  tipoEntrega: "retiro" | "envio"
  fechaRetiro: string
  fechaEnvio: string
  metodoPago?: "efectivo" | "debito" | "credito" | "transferencia" | "mercado_pago" | "tarjeta" // Added "tarjeta"
  piso: string
  departamento: string
  tomadoPorTelefono: boolean | undefined
  calle: string
}

interface ValidationErrors {
  [key: string]: string
}

// Helper function para crear fechas locales desde string sin conversión UTC
const createLocalDate = (dateString: string): Date => {
  const [datePart, timePart] = dateString.split("T")
  const [year, month, day] = datePart.split("-").map(Number)
  const [hours, minutes] = (timePart || "00:00").split(":").map(Number)
  return new Date(year, month - 1, day, hours, minutes)
}

// Helper function para formatear fecha local a string ISO sin conversión UTC
const formatLocalDate = (date: Date): string => {
  const year = date.getFullYear()
  const month = (date.getMonth() + 1).toString().padStart(2, "0")
  const day = date.getDate().toString().padStart(2, "0")
  const hours = date.getHours().toString().padStart(2, "0")
  const minutes = date.getMinutes().toString().padStart(2, "0")
  return `${year}-${month}-${day}T${hours}:${minutes}`
}

export default function OrderInterface({
  employee,
  onLogout,
  editOrderId,
  onEditOrder,
  onClearEditMode,
}: OrderInterfaceProps) {
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [categorias, setCategorias] = useState<string[]>([])
  const [selectedCategory, setSelectedCategory] = useState<string>("Todos")
  const [searchTerm, setSearchTerm] = useState("")
  const [barcodeInput, setBarcodeInput] = useState("")
  const [sellerNumber, setSellerNumber] = useState("")
  const [cart, setCart] = useState<CartItem[]>([])
  const [customer, setCustomer] = useState<CustomerData | null>({
    nombre: "",
    apellido: "",
    telefono: "",
    direccion: "",
    numero_calle: "", // Inicializar nuevo campo
    tipoEntrega: "retiro", // Changed default to "retiro" based on updates
    fechaRetiro: "",
    fechaEnvio: "",
    metodoPago: undefined,
    piso: "",
    departamento: "",
    tomadoPorTelefono: undefined as boolean | undefined, // Cambiar de false a undefined para que no haya selección por defecto
    calle: "", // Initialize calle
  })
  const [showCustomerForm, setShowCustomerForm] = useState(true)
  const [showConfirmDialog, setShowConfirmDialog] = useState(false) // Changed from showConfirmation
  // State for OrderSuccessDialog
  const [showSuccessDialog, setShowSuccessDialog] = useState(false)
  const [isProcessingOrder, setIsProcessingOrder] = useState(false)
  const [lastOrderId, setLastOrderId] = useState<number | null>(null)
  const [showOrdersDashboard, setShowOrdersDashboard] = useState(false)
  const [customerSearchTerm, setCustomerSearchTerm] = useState("")
  const [customerSearchResults, setCustomerSearchResults] = useState<Cliente[]>([])
  const [showCustomerResults, setShowCustomerResults] = useState(false)
  const [isSearchingCustomers, setIsSearchingCustomers] = useState(false)
  const [editingPriceForProduct, setEditingPriceForProduct] = useState<number | null>(null)
  const [tempPrice, setTempPrice] = useState<string>("")
  const [showCart, setShowCart] = useState(true)
  const [currentStep, setCurrentStep] = useState<string>("products")
  const { toast } = useToast()

  useEffect(() => {
    setSellerNumber(sessionStorage.getItem("seller_number") || "")
  }, [])

  const handleSellerNumberChange = (value: string) => {
    setSellerNumber(value)
    sessionStorage.setItem("seller_number", value)
  }

  const [selectedProduct, setSelectedProduct] = useState<Produto | null>(null)
  const [showProductDialog, setShowProductDialog] = useState(false)
  const [editingCartItem, setEditingCartItem] = useState<CartItem | null>(null)
  const [editingCartItemIndex, setEditingCartItemIndex] = useState<number | null>(null) // Added to track index for dialog

  const [currentView, setCurrentView] = useState<
    "home" | "admin" | "orders" | "products" | "main" | "dashboard" | "product-selection"
  >("home") // Added "products", "main", "dashboard" and "product-selection" to view options

  const [validationErrors, setValidationErrors] = useState<ValidationErrors>({})

  const [isEditMode, setIsEditMode] = useState(false)
  const [editingOrderId, setEditingOrderId] = useState<number | null>(null)
  const [orderCreatorName, setOrderCreatorName] = useState<string | null>(null)
  const [orderEditorName, setOrderEditorName] = useState<string | null>(null)
  const router = useRouter()

  const [isScannerModalOpen, setIsScannerModalOpen] = useState(false)

  const [showPrinterSettings, setShowPrinterSettings] = useState(false)

  const [deliveryCost, setDeliveryCost] = useState(2000)

  // Define showConfirmation and isCreatingOrder here
  const [isCreatingOrder, setIsCreatingOrder] = useState(false)
  const [isSaving, setIsSaving] = useState(false) // Added for save indicator
  const [isRefreshing, setIsRefreshing] = useState(false) // Added for manual refresh

  // Define customerData and resetCustomerData here
  const [customerData, setCustomerData] = useState<CustomerData | null>(null)
  const resetCustomerData = () => {
    setCustomer({
      nombre: "",
      apellido: "",
      telefono: "",
      direccion: "",
      numero_calle: "", // Reset nuevo campo
      tipoEntrega: "retiro", // Changed default to "retiro"
      fechaRetiro: "",
      fechaEnvio: "", // Reset fechaEnvio
      metodoPago: undefined,
      piso: "",
      departamento: "",
      tomadoPorTelefono: undefined, // Reset to undefined
      calle: "", // Reset calle
    })
  }

  const dateInputRef = useRef<HTMLInputElement>(null)
  const timeInputRef = useRef<HTMLInputElement>(null)

  const productForDialog = useMemo(() => {
    const produto = selectedProduct || editingCartItem?.produto
    if (!produto) return null

    const priceString = produto.precio_unitario || "0"
    const priceNumber = Number.parseFloat(priceString)

    const result = {
      id: produto.id_produto.toString(),
      name: produto.nome,
      price: isNaN(priceNumber) ? 0 : priceNumber,
      unit: produto.tipo_precio === "peso" ? "kg" : "u",
      type: produto.tipo_precio === "peso" ? "weight" : "unit",
      permite_venta_por_unidad: produto.permite_venta_por_unidad,
    }

    return result
  }, [selectedProduct, editingCartItem])

  const calculateDefaultDeliveryTime = () => {
    const now = new Date()
    now.setMinutes(0)
    now.setSeconds(0)
    now.setMilliseconds(0)

    const hours = now.getHours()
    const minutes = now.getMinutes()

    // Si es antes de 8:30, ajustar a 8:30
    if (hours < 8 || (hours === 8 && minutes < 30)) {
      now.setHours(8, 30, 0, 0)
    }
    // Si es entre 13:30 y 17:30, ajustar a 17:30
    else if ((hours === 13 && minutes >= 30) || (hours > 13 && hours < 17) || (hours === 17 && minutes < 30)) {
      now.setHours(17, 30, 0, 0)
    }
    // Si es después de 21:00, mover al día siguiente a las 8:30
    else if (hours >= 21) {
      now.setDate(now.getDate() + 1)
      now.setHours(8, 30, 0, 0)
    }

    const allowedDate = getAllowedDecemberDate(now, 1)
    allowedDate.setHours(now.getHours(), now.getMinutes(), 0, 0)
    return formatLocalDate(allowedDate).slice(0, 16) // Format: YYYY-MM-DDTHH:MM
  }

  const allowedPickupDays = [23, 24, 30, 31]

  const getAllowedDecemberDate = (sourceDate = new Date(), direction = 1) => {
    const date = new Date(sourceDate)
    const year = date.getFullYear()
    const candidates = allowedPickupDays.map((day) => new Date(year, 11, day))
    const reference = new Date(date)
    reference.setHours(0, 0, 0, 0)

    if (date.getMonth() !== 11) {
      return direction >= 0 ? candidates[0] : candidates[candidates.length - 1]
    }

    const matching = candidates.find((candidate) =>
      direction >= 0 ? candidate >= reference : candidate <= reference,
    )
    return matching || (direction >= 0 ? new Date(year + 1, 11, 23) : new Date(year - 1, 11, 31))
  }

  const calculateDefaultPickupTime = () => {
    const now = new Date()
    now.setHours(now.getHours() + 3)
    now.setMinutes(0)
    now.setSeconds(0)
    now.setMilliseconds(0)

    const hours = now.getHours()
    const minutes = now.getMinutes()

    // Si es antes de 8:30, ajustar a 8:30
    if (hours < 8 || (hours === 8 && minutes < 30)) {
      now.setHours(8, 30, 0, 0)
    }
    // Si es entre 13:30 y 17:30, ajustar a 17:30
    else if ((hours === 13 && minutes >= 30) || (hours > 13 && hours < 17) || (hours === 17 && minutes < 30)) {
      now.setHours(17, 30, 0, 0)
    }
    // Si es después de 21:00, mover al día siguiente a las 8:30
    else if (hours >= 21) {
      now.setDate(now.getDate() + 1)
      now.setHours(8, 30, 0, 0)
    }

    const allowedDate = getAllowedDecemberDate(now, 1)
    allowedDate.setHours(now.getHours(), now.getMinutes(), 0, 0)
    return formatLocalDate(allowedDate).slice(0, 16) // Format: YYYY-MM-DDTHH:MM
  }

  const validatePickupTime = (dateTimeString: string): { valid: boolean; message?: string } => {
    if (!dateTimeString) {
      return { valid: false, message: "La fecha y hora de retiro son obligatorias." }
    }

    const datePart = dateTimeString.split("T")[0]
    const [year, month, day] = datePart.split("-").map(Number)
    const parsedDate = new Date(year, month - 1, day)
    if (
      !year || !month || !day ||
      parsedDate.getFullYear() !== year ||
      parsedDate.getMonth() !== month - 1 ||
      parsedDate.getDate() !== day ||
      month !== 12 ||
      ![23, 24, 30, 31].includes(day)
    ) {
      return { valid: false, message: "Solo se pueden retirar pedidos los días 23, 24, 30 y 31 de diciembre." }
    }

    // Extraer la parte de tiempo del string ISO (formato: "2025-10-16T08:18")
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

    // Horarios permitidos: 8:30-13:30 (mañana) o 17:30-21:00 (tarde)
    const morningStart = 8 * 60 + 30 // 8:30 = 510 minutos
    const morningEnd = 13 * 60 + 30 // 13:30 = 810 minutos
    const afternoonStart = 17 * 60 + 30 // 17:30 = 1050 minutos
    const afternoonEnd = 21 * 60 // 21:00 = 1260 minutos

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

  // </CHANGE> Eliminada función validateDeliveryTime completa

  useEffect(() => {
    console.log("[v0] currentView changed:", currentView)
  }, [currentView])

  useEffect(() => {
    loadData()
    loadDeliveryCost()

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "products_updated") {
        console.log("[v0] Storage event detected, reloading products immediately...")
        loadData()
      }
    }

    const handleProductsUpdated = (e?: CustomEvent) => {
      console.log("[v0] Custom event detected, reloading products immediately...", e?.detail)
      loadData()
    }

    // BroadcastChannel para sincronización robusta
    let channel: BroadcastChannel | null = null
    try {
      channel = new BroadcastChannel("products_channel")
      channel.onmessage = (event) => {
        if (event.data.type === "PRODUCTS_UPDATED") {
          console.log("[v0] BroadcastChannel message received, reloading products immediately...", event.data)
          loadData()
        }
      }
    } catch (e) {
      console.log("[v0] BroadcastChannel not supported")
    }

    const handleFocus = () => {
      console.log("[v0] Window focused, reloading data...")
      loadDeliveryCost()
      loadData()
    }

    window.addEventListener("storage", handleStorageChange)
    window.addEventListener("productsUpdated", handleProductsUpdated as EventListener)
    window.addEventListener("focus", handleFocus)

    // Polling más agresivo (cada 5 segundos)
    const pollInterval = setInterval(() => {
      console.log("[v0] Polling: checking for product updates...")
      loadData()
    }, 5000)
    // </CHANGE>

    return () => {
      window.removeEventListener("storage", handleStorageChange)
      window.removeEventListener("productsUpdated", handleProductsUpdated as EventListener)
      window.removeEventListener("focus", handleFocus)
      clearInterval(pollInterval)
      if (channel) {
        channel.close()
      }
      // </CHANGE>
    }
  }, [selectedCategory])

  useEffect(() => {
    syncDeliveryCostToCart()
  }, [customer?.tipoEntrega, deliveryCost])

  useEffect(() => {
    console.log("[v0] OrderInterface useEffect - editOrderId changed:", editOrderId)
    if (editOrderId) {
      console.log("[v0] OrderInterface - calling loadOrderForEditing with orderId:", editOrderId)
      loadOrderForEditing(editOrderId)
    }
  }, [editOrderId])

  // Moved the useEffect hook here to fix the "noUndeclaredVariables" error
  useEffect(() => {
    const handleResizeObserverError = (e: ErrorEvent) => {
      if (e.message === "ResizeObserver loop completed with undelivered notifications.") {
        e.preventDefault()
        e.stopPropagation()
        return false
      }
    }

    window.addEventListener("error", handleResizeObserverError)
    return () => window.removeEventListener("error", handleResizeObserverError)
  }, [])

  useEffect(() => {
    const searchCustomers = async () => {
      if (customerSearchTerm.length >= 2) {
        setIsSearchingCustomers(true)
        try {
          const [phoneResults, nameResults] = await Promise.all([
            fetch(`/api/customers/search?q=${encodeURIComponent(customerSearchTerm)}&type=phone`).then((res) =>
              res.json(),
            ),
            fetch(`/api/customers/search?q=${encodeURIComponent(customerSearchTerm)}&type=name`).then((res) =>
              res.json(),
            ),
          ])

          // Combine results and remove duplicates
          const allResults = [...phoneResults, ...nameResults]
          const uniqueResults = allResults.filter(
            (customer, index, self) => index === self.findIndex((c) => c.id === customer.id),
          )

          setCustomerSearchResults(uniqueResults)
          setShowCustomerResults(true)
        } catch (error) {
          console.error("Error searching customers:", error)
        } finally {
          setIsSearchingCustomers(false)
        }
      } else {
        setCustomerSearchResults([])
        setShowCustomerResults(false)
      }
    }

    const debounceTimer = setTimeout(searchCustomers, 300)
    return () => clearTimeout(debounceTimer)
  }, [customerSearchTerm])

  const handleBarcodeInput = useCallback(
    (barcode: string) => {
      if (barcode.length !== 13) {
        return
      }

      if (!barcode.startsWith("00") || !barcode.endsWith("0")) {
        return
      }

      const productIdStr = barcode.substring(2, 5)
      const productId = Number.parseInt(productIdStr, 10)

      const totalPriceCentavos = Number.parseInt(barcode.substring(5, 12), 10)
      const scannedPrice = totalPriceCentavos / 100

      const product = produtos.find((p) => p.id_produto === productId)

      if (!product) {
        toast({
          title: "Producto no encontrado",
          description: `No se encontró el producto con ID ${productId}`,
          variant: "destructive",
        })
        return
      }

      if (product.tipo_precio !== "peso") {
        toast({
          title: "Producto inválido",
          description: `${product.nome} no es un producto por peso`,
          variant: "destructive",
        })
        return
      }

      const pricePerKg = Number(product.precio_unitario)
      if (pricePerKg <= 0) {
        toast({
          title: "Error de precio",
          description: `${product.nome} no tiene precio configurado`,
          variant: "destructive",
        })
        return
      }

      const calculatedWeight = scannedPrice / pricePerKg

      const existingItemIndex = cart.findIndex((item) => item.produto.id_produto === product.id_produto)

      if (existingItemIndex >= 0) {
        const updatedCart = [...cart]
        updatedCart[existingItemIndex] = {
          ...updatedCart[existingItemIndex],
          peso: calculatedWeight,
          unit: "kg",
          cantidad: calculatedWeight,
          saleUnit: "kg",
          scannedPrice: scannedPrice,
        }
        setCart(updatedCart)
      } else {
        const newItem: CartItem = {
          produto: product,
          cantidad: calculatedWeight,
          observaciones: "",
          peso: calculatedWeight,
          unit: "kg",
          saleUnit: "kg",
          scannedPrice: scannedPrice,
        }
        setCart([...cart, newItem])
      }

      setBarcodeInput("")
    },
    [cart, produtos, toast],
  )

  const loadData = async () => {
    try {
      const timestamp = new Date().getTime()
      console.log("[v0] Loading products, timestamp:", timestamp)

      const [productosResponse, categoriasResponse] = await Promise.all([
        fetch(`/api/products?t=${timestamp}`, {
          cache: "no-store",
          headers: {
            "Cache-Control": "no-cache",
          },
        }),
        fetch(`/api/categories?t=${timestamp}`, {
          cache: "no-store",
          headers: {
            "Cache-Control": "no-cache",
          },
        }),
      ])
      // </CHANGE>

      if (!productosResponse.ok || !categoriasResponse.ok) {
        throw new Error("Error al cargar los datos")
      }

      const [productosData, categoriasData] = await Promise.all([productosResponse.json(), categoriasResponse.json()])

      console.log("[v0] Products loaded in order interface:", productosData.length, "products")
      // </CHANGE>

      setProdutos(productosData)
      setCategorias(["Todos", ...categoriasData])
    } catch (error) {
      console.error("Error loading data:", error)
      toast({
        title: "Error",
        description: "Error al cargar los datos",
        variant: "destructive",
      })
    }
  }

  const loadDeliveryCost = async () => {
    try {
      const response = await fetch("/api/admin/settings")
      if (!response.ok) throw new Error("Error al cargar configuración")

      const settings = await response.json()
      const deliveryCostSetting = settings.find((s: any) => s.clave === "costo_envio")
      if (deliveryCostSetting) {
        const newCost = Number(deliveryCostSetting.valor)
        setDeliveryCost(newCost)
      }
    } catch (error) {
      console.error("Error loading delivery cost:", error)
    }
  }

  const loadOrderForEditing = async (orderId: number) => {
    console.log("[v0] loadOrderForEditing called with orderId:", orderId)
    try {
      console.log("[v0] Fetching order details from API...")
      const response = await fetch(`/api/orders/details/${orderId}`)
      if (!response.ok) throw new Error("Error al cargar el pedido")

      const data = await response.json()
      console.log("[v0] Order data loaded:", data)
      const order = data.order
      const details = data.details

      console.log("[v0] Order details (items):", JSON.stringify(details, null, 2))

      setOrderCreatorName(order.empleado_nombre || null)
      setOrderEditorName(order.empleado_editor_nombre || null)

      const [nombre, ...apellidoParts] = (order.nombre_cliente || "").split(" ")
      setCustomer({
        nombre: nombre || "",
        apellido: apellidoParts.join(" ") || "",
        telefono: order.telefono_cliente || "",
        direccion: order.direccion_cliente || "",
        numero_calle: order.numero_calle_cliente || "", // Cargar numero_calle desde el pedido
        tipoEntrega: order.tipo_pedido || "retiro",
        fechaRetiro: order.tipo_pedido === "retiro" ? order.fecha_retiro || "" : "", // Set only if 'retiro'
        fechaEnvio: order.tipo_pedido === "envio" ? order.fecha_retiro || "" : "", // Use fecha_retiro for envio too, rename later
        metodoPago: order.metodo_pago || undefined,
        piso: order.piso || "",
        departamento: order.departamento || "",
        tomadoPorTelefono: order.tomado_por_telefono || undefined,
        calle: order.calle_cliente || "", // Load calle
      })

      const cartItems: CartItem[] = details.map((item: any) => {
        const productName = item.producto_nombre || "Producto sin nombre"
        const productPrice = item.precio && Number(item.precio) > 0 ? Number(item.precio) : null
        const quantity = item.cantidad || 0
        const productId = item.id_producto

        console.log("[v0] Processing item:", {
          productName,
          cantidad: item.cantidad,
          precio: item.precio,
          subtotal: item.subtotal,
          unidad_venta: item.unidad_venta,
          peso_real: item.peso_real,
          tipo_precio: item.producto_tipo_precio || item.tipo_precio,
        })

        let tipoPrecio = item.producto_tipo_precio || item.tipo_precio || "unidad"
        if (!item.producto_tipo_precio && item.unidad_venta === "kg") {
          tipoPrecio = "peso"
        }

        let saleUnit: "kg" | "unidad" | "porcion" = "unidad"

        if (tipoPrecio === "porcion") {
          saleUnit = "porcion"
        } else if (tipoPrecio === "peso") {
          saleUnit = "kg"
        } else if (item.unidad_venta === "kg") {
          saleUnit = "kg"
        }

        const hasScannedPrice =
          item.subtotal && productPrice && Math.abs(item.subtotal - quantity * productPrice) > 0.01

        const itemPrecio =
          tipoPrecio === "peso" && !item.peso_real ? undefined : item.precio ? Number(item.precio) : undefined

        const cartItem = {
          produto: {
            id_produto: productId,
            nome: productName,
            precio_unitario: productPrice !== null ? productPrice.toString() : null,
            tipo_precio: tipoPrecio,
            categoria: "",
            permite_venta_por_unidad: item.permite_venta_por_unidad,
          },
          cantidad: saleUnit === "unidad" || saleUnit === "porcion" ? quantity : undefined,
          quantidade: saleUnit === "unidad" || saleUnit === "porcion" ? quantity : undefined, // Use quantidade for non-kg sales
          observaciones: item.observaciones || "",
          peso: saleUnit === "kg" ? item.peso_real : undefined, // Store actual weight in kg
          unit: saleUnit === "kg" ? "kg" : "u",
          saleUnit: saleUnit,
          scannedPrice: hasScannedPrice ? item.subtotal : undefined,
          precio: itemPrecio,
          peso_real: saleUnit === "kg" ? item.peso_real || quantity : undefined, // Store actual weight in kg
          unidad_venta: item.unidad_venta || undefined,
          subtotal: item.subtotal || undefined,
        }

        console.log("[v0] Created cartItem:", cartItem)

        return cartItem
      })

      setCart(cartItems)
      setIsEditMode(true)
      console.log("[v0] Edit mode activated - cart loaded with", cartItems.length, "items")
      console.log("[v0] Cart items:", JSON.stringify(cartItems, null, 2))
      setEditingOrderId(orderId)
      setShowCustomerForm(true) // Show customer form to confirm/edit details
    } catch (error) {
      console.error("[v0] Error loading order for editing:", error)
      toast({
        title: "Error",
        description: "No se pudo cargar el pedido para editar",
        variant: "destructive",
      })
    }
  }

  const loadCustomer = async (selectedCustomer: Cliente) => {
    const nombre = selectedCustomer.nombre || ""
    const apellido = selectedCustomer.apellido || ""

    setCustomer({
      nombre,
      apellido,
      telefono: selectedCustomer.telefono,
      direccion: selectedCustomer.direccion || "",
      numero_calle: selectedCustomer.numero_calle || "",
      tipoEntrega: selectedCustomer.direccion ? "envio" : "retiro",
      fechaRetiro: "",
      fechaEnvio: "",
      metodoPago: undefined,
      piso: selectedCustomer.piso || "",
      departamento: selectedCustomer.departamento || "",
      tomadoPorTelefono: undefined,
      calle: selectedCustomer.calle || "",
    })
    setCustomerSearchTerm(selectedCustomer.telefono)
    setShowCustomerResults(false)

    try {
      await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre,
          apellido,
          telefono: selectedCustomer.telefono,
          direccion: selectedCustomer.direccion || "",
          numero_calle: selectedCustomer.numero_calle || "",
          piso: selectedCustomer.piso || "",
          departamento: selectedCustomer.departamento || "",
          // No calle here as per original update snippet
        }),
      })
    } catch (error) {
      console.error("Error updating customer:", error)
    }
  }

  const filteredProducts = produtos.filter((produto) => {
    const matchesCategory = selectedCategory === "Todos" || produto.categoria === selectedCategory
    const matchesSearch =
      (produto.nome || "").toLowerCase().includes((searchTerm || "").toLowerCase()) ||
      (produto.id_produto?.toString() || "").includes(searchTerm || "")
    const isNotEnvioProduct = produto.id_produto !== 999 // Exclude special Envio product
    return matchesCategory && matchesSearch && isNotEnvioProduct
  })

  const addToCart = (produto: Produto) => {
    console.log("[v0] addToCart called with produto:", produto.nome)
    setSelectedProduct(produto)
    setEditingCartItem(null)
    setEditingCartItemIndex(null) // Reset index when adding new item
    setShowProductDialog(true)
    console.log("[v0] showProductDialog set to true")
  }

  const handleProductDialogConfirm = (
    quantity: number,
    observations: string,
    customPrice?: number,
    saleUnit?: "kg" | "unidad" | "porcion", // Added "porcion"
  ) => {
    if (!selectedProduct) return

    const effectivePrice = customPrice !== undefined ? customPrice : Number(selectedProduct.precio_unitario) || 0

    const isWeightProduct = selectedProduct.tipo_precio === "peso"
    const isPortionProduct = selectedProduct.tipo_precio === "porcion"

    let newItem: CartItem

    if (editingCartItemIndex !== null) {
      // Update existing item
      const itemToUpdate = cart[editingCartItemIndex]

      newItem = {
        ...itemToUpdate,
        observaciones: observations,
        produto: {
          ...itemToUpdate.produto,
          precio_unitario: effectivePrice.toString(),
        },
        precio: effectivePrice,
      }

      if (isWeightProduct) {
        if (saleUnit === "unidad") {
          // Selling by unit - quantity is unit count, price will be set later when weighed
          newItem.quantidade = quantity
          newItem.cantidad = quantity
          newItem.unit = "u"
          newItem.saleUnit = "unidad"
          newItem.unidad_venta = "unidad"
          newItem.peso_real = undefined
          newItem.peso = undefined
          newItem.subtotal = 0 // Price TBD when weighed
        } else {
          const weightInKg = quantity
          newItem.peso_real = undefined
          newItem.peso = weightInKg
          newItem.unit = "kg"
          newItem.saleUnit = "kg"
          newItem.unidad_venta = "kg"
          newItem.quantidade = undefined
          newItem.cantidad = weightInKg
          newItem.subtotal = weightInKg * effectivePrice // Calculate subtotal with requested weight
        }
      } else if (isPortionProduct) {
        const portionCount = quantity
        newItem.quantidade = portionCount
        newItem.cantidad = portionCount
        newItem.saleUnit = "porcion"
        newItem.unidad_venta = "porcion"
        newItem.peso_real = undefined
        newItem.peso = undefined
        newItem.unit = "u"
        newItem.subtotal = portionCount * effectivePrice
      } else {
        // Unit-based product
        const unitCount = quantity
        newItem.quantidade = unitCount
        newItem.cantidad = unitCount
        newItem.saleUnit = saleUnit || "unidad"
        newItem.unidad_venta = saleUnit || "unidad"
        newItem.peso_real = undefined
        newItem.peso = undefined
        newItem.subtotal = unitCount * effectivePrice
      }

      const updatedCart = [...cart]
      updatedCart[editingCartItemIndex] = newItem
      setCart(updatedCart)
    } else {
      // Add new item
      newItem = {
        produto: {
          ...selectedProduct,
          precio_unitario: effectivePrice.toString(),
        },
        observaciones: observations,
        precio: effectivePrice,
      }

      if (isWeightProduct) {
        if (saleUnit === "unidad") {
          // Selling by unit - quantity is unit count, price will be set later when weighed
          newItem.quantidade = quantity
          newItem.cantidad = quantity
          newItem.unit = "u"
          newItem.saleUnit = "unidad"
          newItem.unidad_venta = "unidad"
          newItem.peso_real = undefined
          newItem.peso = undefined
          newItem.subtotal = 0 // Price TBD when weighed
        } else {
          const weightInKg = quantity
          newItem.peso_real = undefined
          newItem.peso = weightInKg
          newItem.unit = "kg"
          newItem.saleUnit = "kg"
          newItem.unidad_venta = "kg"
          newItem.quantidade = undefined
          newItem.cantidad = weightInKg
          newItem.subtotal = weightInKg * effectivePrice // Calculate subtotal with requested weight
        }
      } else if (isPortionProduct) {
        const portionCount = quantity
        newItem.quantidade = portionCount
        newItem.cantidad = portionCount
        newItem.saleUnit = "porcion"
        newItem.unidad_venta = "porcion"
        newItem.peso_real = undefined
        newItem.peso = undefined
        newItem.unit = "u"
        newItem.subtotal = portionCount * effectivePrice
      } else {
        // Unit-based product
        const unitCount = quantity
        newItem.quantidade = unitCount
        newItem.cantidad = unitCount
        newItem.saleUnit = saleUnit || "unidad"
        newItem.unidad_venta = saleUnit || "unidad"
        newItem.peso_real = undefined
        newItem.peso = undefined
        newItem.subtotal = unitCount * effectivePrice
      }

      setCart([...cart, newItem])
    }

    setShowProductDialog(false)
    setEditingCartItem(null)
    setEditingCartItemIndex(null)
  }

  const editCartItem = (item: CartItem, index: number) => {
    setSelectedProduct(item.produto)
    setEditingCartItem(item)
    setEditingCartItemIndex(index) // Set the index of the item being edited
    setShowProductDialog(true)
  }

  const updateCartItemQuantity = (productId: number, newQuantity: number) => {
    if (newQuantity <= 0) {
      setCart(cart.filter((item) => item.produto.id_produto !== productId))
    } else {
      setCart(
        cart.map((item) => {
          if (item.produto.id_produto === productId) {
            const newItem = { ...item, cantidad: newQuantity, quantidade: newQuantity }
            // Recalculate subtotal if price is available
            if (newItem.precio !== undefined && newItem.precio !== null) {
              newItem.subtotal = newItem.precio * newQuantity
            }
            return newItem
          }
          return item
        }),
      )
    }
  }

  const updateCartItemObservations = (productId: number, observaciones: string) => {
    setCart(cart.map((item) => (item.produto.id_produto === productId ? { ...item, observaciones } : item)))
  }

  const updateCartItemPrice = (productId: number, precio: number) => {
    setCart(
      cart.map((item) => {
        if (item.produto.id_produto === productId) {
          const newItem = { ...item, precio: precio }
          // Recalculate subtotal based on new price and quantity
          const quantity = newItem.quantidade || newItem.cantidad || 0
          newItem.subtotal = precio * quantity
          return newItem
        }
        return item
      }),
    )
  }

  const updateCartItemWeight = (productId: number, newWeight: number) => {
    setCart(
      cart.map((item) => {
        if (item.produto.id_produto === productId) {
          const weightInKg = item.unit === "g" ? newWeight / 1000 : newWeight
          const newItem: CartItem = {
            ...item,
            peso: newWeight, // Store in current unit
            peso_real: weightInKg, // Store in kg
            precio: Number(item.produto.precio_unitario) * weightInKg, // Calculate price based on kg
            cantidad: weightInKg, // Set cantidad to weight in kg for database storage
            quantidade: weightInKg, // Set quantidade for consistency
            saleUnit: "kg", // Assuming weight implies kg sale
            unidad_venta: "kg",
            subtotal: Number(item.produto.precio_unitario) * weightInKg,
          }
          return newItem
        }
        return item
      }),
    )
  }

  const toggleCartItemUnit = (productId: number) => {
    setCart(
      cart.map((item) => {
        if (item.produto.id_produto === productId) {
          const newUnit = item.unit === "kg" ? "g" : "kg"
          let newWeight = item.peso || 0

          // Convert weight when switching units
          if (newUnit === "g" && item.unit === "kg") {
            newWeight = newWeight * 1000 // kg to g
          } else if (newUnit === "kg" && item.unit === "g") {
            newWeight = newWeight / 1000 // g to kg
          }

          const weightInKg = newUnit === "kg" ? newWeight : newWeight / 1000
          const newItem: CartItem = {
            ...item,
            unit: newUnit,
            peso: newWeight, // Store in new unit
            peso_real: weightInKg,
            precio: (item.produto.precio_unitario || 0) * weightInKg,
            cantidad: weightInKg, // Store weight in kg for database
            quantidade: weightInKg, // Set quantidade for consistency
            saleUnit: newUnit === "kg" ? "kg" : "unidad", // Update sale unit accordingly
            unidad_venta: newUnit === "kg" ? "kg" : "unidad",
            subtotal: (item.produto.precio_unitario || 0) * weightInKg,
          }
          return newItem
        }
        return item
      }),
    )
  }

  const getCartTotal = () => {
    const productsTotal = cart.reduce((total, item) => {
      // For items sold by unit from weight-based products that haven't been weighed
      if (item.saleUnit === "unidad" && item.produto.tipo_precio === "peso" && !item.peso_real) {
        // Price not determined until weighed - contribute 0 to total
        return total + 0
      }

      if (item.saleUnit === "unidad") {
        // For items sold by unit with defined prices
        return total + (item.quantidade || item.cantidad) * Number(item.produto.precio_unitario || 0)
      }

      let itemTotal = 0
      if (item.produto.tipo_precio === "peso") {
        // For weight-based items sold by kg
        if (!item.scannedPrice && !item.peso_real) {
          // No price determined yet - contribute 0 to total
          itemTotal = 0
        } else {
          itemTotal = item.scannedPrice
            ? item.scannedPrice
            : (item.peso_real || item.cantidad) * Number(item.produto.precio_unitario)
        }
      } else {
        // For unit-based items with determined price
        itemTotal = (item.quantidade || item.cantidad) * Number(item.produto.precio_unitario || 0)
      }
      return total + itemTotal
    }, 0)

    // Don't add deliveryCost here - it's already in the cart as item 999
    return productsTotal
  }

  const capitalizeName = (name: string) => {
    return name
      .toLowerCase()
      .split(" ")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ")
  }

  const handleCustomerSubmit = () => {
    const errors: ValidationErrors = {}

    if (!customer?.nombre?.trim()) {
      errors.nombre = "Nombre requerido"
    }

    if (!customer?.apellido?.trim()) {
      errors.apellido = "Apellido requerido"
    }

    if (!customer?.telefono?.trim()) {
      errors.telefono = "Teléfono requerido"
    } else {
      const phoneRegex = /^[0-9+\-\s()]+$/
      if (!phoneRegex.test(customer.telefono.trim())) {
        errors.telefono = "Formato de teléfono inválido"
      }
    }

    if (!customer?.tipoEntrega) {
      errors.tipoEntrega = "Seleccione tipo de entrega"
    }

    if (customer?.tipoEntrega === "retiro") {
      if (!customer.fechaRetiro) {
        errors.fechaRetiro = "Fecha y hora de retiro requeridas"
      } else {
        const pickupValidation = validatePickupTime(customer.fechaRetiro)
        if (!pickupValidation.valid) {
          errors.fechaRetiro = pickupValidation.message
        }
      }
    }

    if (customer?.tipoEntrega === "envio") {
      if (!customer.fechaEnvio) {
        errors.fechaEnvio = "Fecha y hora de envío requeridas"
      }
      if (!customer.calle?.trim()) {
        errors.calle = "Calle requerida para envío"
      }
      // Nuevo chequeo para numero_calle si es envío
      if (!customer?.numero_calle?.trim()) {
        errors.numero_calle = "Número de calle requerido para envío"
      }
    }

    if (customer?.tomadoPorTelefono === undefined || customer?.tomadoPorTelefono === null) {
      errors.tomadoPorTelefono = "Debe indicar si el pedido fue tomado por teléfono"
    }

    setValidationErrors(errors)

    if (Object.keys(errors).length > 0) {
      const firstError = Object.values(errors)[0]
      toast({
        title: "❌ Campos requeridos",
        description: `${firstError}. Revise los campos marcados en rojo.`,
        variant: "destructive",
      })
      return
    }

    setValidationErrors({})

    try {
      fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: `${customer.nombre} ${customer.apellido}`.trim(),
          telefono: customer.telefono,
          direccion: customer.direccion,
          numero_calle: customer.numero_calle || "", // Enviar numero_calle separado
          piso: customer.piso,
          departamento: customer.departamento,
          calle: customer.calle,
        }),
      })
    } catch (error) {
      console.error("Error saving customer:", error)
    }

    setShowCustomerForm(false)
  }

  const handleGoHome = () => {
    setCurrentView("home") // Changed from "main" to "home" to match initial state
    setShowCustomerForm(true)
    setCart([])
    setCustomer({
      nombre: "",
      apellido: "",
      telefono: "",
      direccion: "",
      numero_calle: "", // Reset numero_calle
      tipoEntrega: "retiro", // Changed default to "retiro"
      fechaRetiro: "",
      fechaEnvio: "", // Reset fechaEnvio
      metodoPago: undefined,
      piso: "",
      departamento: "",
      tomadoPorTelefono: undefined, // Reset
      calle: "", // Reset calle
    })
    setCustomerSearchTerm("")
    setCustomerSearchResults([])
    setShowCustomerResults(false)
    setValidationErrors({})
    setCurrentStep("products")
    setIsEditMode(false)
    setEditingOrderId(null)
    setOrderCreatorName(null) // Clear creator/editor names
    setOrderEditorName(null) // Clear creator/editor names
    if (onClearEditMode) {
      onClearEditMode()
    }
  }

  const handleCheckout = useCallback(() => {
    if (cart.length === 0) {
      toast({
        title: "Carrito vacío",
        description: "Debe agregar al menos un producto al carrito antes de continuar",
        variant: "destructive",
      })
      return
    }

    const invalidItems = cart.filter((item) => {
      if (item.produto.tipo_precio === "peso") {
        return !item.peso || item.peso <= 0 // Validate item.peso for weight-based products
      } else {
        return !item.quantidade || item.quantidade <= 0 // Use quantidade for validation
      }
    })

    if (invalidItems.length > 0) {
      toast({
        title: "Cantidades inválidas",
        description: "Todos los productos deben tener cantidades válidas mayores a cero",
        variant: "destructive",
      })
      return
    }

    const itemsWithoutPrice = cart.filter(
      (item) =>
        item.saleUnit !== "unidad" && (!item.produto.precio_unitario || Number(item.produto.precio_unitario) <= 0),
    )

    if (itemsWithoutPrice.length > 0) {
      toast({
        title: "Productos sin precio",
        description: "Hay productos en el carrito sin precio configurado. Contacte al administrador",
        variant: "destructive",
      })
      return
    }

    if (!sellerNumber.trim()) {
      toast({
        title: "Número de vendedor requerido",
        description: "Ingrese el número de vendedor antes de continuar.",
        variant: "destructive",
      })
      return
    }

    // Validar fecha y horario según el tipo de entrega
    if (customer?.tipoEntrega === "retiro") {
      const validation = validatePickupTime(customer.fechaRetiro)
      if (!validation.valid) {
        toast({
          title: "❌ Horario no válido para Retiro",
          description: validation.message,
          variant: "destructive",
        })
        return
      }
    } else if (customer?.tipoEntrega === "envio" && customer?.fechaEnvio) {
      // </CHANGE> Eliminada validación de fechaEnvio en envío
      // Si es envío, asegurarse de que hay una dirección válida
      if (!customer.direccion?.trim() && !customer.calle?.trim()) {
        toast({
          title: "❌ Dirección requerida",
          description: "Por favor ingresa una dirección para el envío.",
          variant: "destructive",
        })
        return
      }
      // Validar número de calle si es envío
      if (!customer?.numero_calle?.trim()) {
        toast({
          title: "❌ Número de calle requerido",
          description: "Por favor ingresa el número de calle para el envío.",
          variant: "destructive",
        })
        return
      }
    }

    setTimeout(() => {
      setShowConfirmDialog(true)
    }, 100)
  }, [cart, customer, toast, deliveryCost]) // Added deliveryCost dependency

  const handleConfirmOrder = async (observaciones: string) => {
    if (isProcessingOrder) {
      return
    }

    setIsProcessingOrder(true)
    setIsCreatingOrder(true)

    if (!sellerNumber.trim()) {
      toast({ title: "Número de vendedor requerido", description: "Ingrese el número de vendedor.", variant: "destructive" })
      setIsProcessingOrder(false)
      setIsCreatingOrder(false)
      return
    }

    // Validation for customer name and phone
    if (!customer || !customer.nombre?.trim() || !customer.telefono?.trim()) {
      toast({
        title: "Datos del cliente incompletos",
        description: "Por favor, complete el nombre y el teléfono del cliente.",
        variant: "destructive",
      })
      setIsProcessingOrder(false)
      setIsCreatingOrder(false)
      return
    }

    if (cart.length === 0) {
      toast({
        title: "Carrito vacío",
        description: "No se puede crear un pedido sin productos",
        variant: "destructive",
      })
      setIsProcessingOrder(false)
      setIsCreatingOrder(false)
      return
    }

    try {
      const url = isEditMode && editingOrderId ? `/api/orders/${editingOrderId}` : "/api/orders"
      const method = isEditMode && editingOrderId ? "PUT" : "POST"

      const orderItems = cart.map((item) => {
        const isWeightBased = item.produto.tipo_precio === "peso"
        const isSoldByUnit = item.saleUnit === "unidad" || item.unidad_venta === "unidad"

        let cantidad: number
        if (isWeightBased && !isSoldByUnit) {
          // peso_real es 0 hasta que se pese, pero cantidad debe guardar lo elegido
          cantidad = Number(item.peso) || 0
          console.log(
            `[v0] Producto por kg - ${item.produto.nome} - item.peso:`,
            item.peso,
            "cantidad asignada:",
            cantidad,
          )
        } else {
          // Para productos por unidad, usar quantidade o cantidad
          cantidad = Number(item.quantidade || item.cantidad) || 1
        }

        // Asegurar que cantidad sea un número válido
        if (isNaN(cantidad) || cantidad === null || cantidad === undefined) {
          cantidad = isWeightBased && !isSoldByUnit ? 0 : 1
        }

        // Calculate subtotal for the item
        let itemSubtotal = 0
        if (item.produto.tipo_precio === "peso" && !isSoldByUnit) {
          // Weight product sold by kg
          const pesoKg = Number(item.peso) || 0
          const precioUnitario = Number(item.produto.precio_unitario) || 0
          itemSubtotal = pesoKg * precioUnitario
        } else if (isSoldByUnit) {
          // Weight product sold by unit - subtotal is 0 (price TBD)
          itemSubtotal = item.subtotal || 0
        } else {
          // Regular unit-based product
          const cantidadItem = Number(item.quantidade || item.cantidad) || 0
          const precioUnitario = Number(item.produto.precio_unitario) || 0
          itemSubtotal = cantidadItem * precioUnitario
        }

        return {
          produto: item.produto, // Include the full produto object
          id_producto: item.produto.id_produto,
          cantidad: Number(cantidad),
          precio: Number(item.produto.precio_unitario), // Price per unit
          unidad_venta:
            item.saleUnit ||
            item.unidad_venta ||
            (item.produto.tipo_precio === "peso"
              ? "kg"
              : item.produto.tipo_precio === "porcion"
                ? "porcion"
                : "unidad"),
          peso_real: isWeightBased && !isSoldByUnit ? Number(item.peso_real) || 0 : null, // Only set peso_real for kg sales
          subtotal: itemSubtotal,
          observaciones: item.observaciones || "",
        }
      })

      const totalAmount = cartTotal // Use the calculated cartTotal

      const orderNotes = observaciones

      let orderData: any

      if (isEditMode && editingOrderId) {
        // Para PUT: usar formato que espera la API PUT
        console.log("[v0] Editing mode - id_empleado_editor:", employee.id)
        console.log("[v0] Editing mode - nombre_empleado_editor:", employee.nombre)

        const validOrderItems = orderItems.filter((item) => {
          const hasValidId = item.produto?.id_produto != null
          if (!hasValidId) {
            console.warn("[v0] Filtering out item without valid id_producto:", item)
          }
          return hasValidId
        })

        const updateData = {
          nombre_cliente: customer.nombre,
          apellido_cliente: customer.apellido,
          telefono_cliente: customer.telefono,
          direccion_cliente: customer.direccion || "",
          numero_calle_cliente: customer.numero_calle || "", // Enviar numero_calle en modo PUT
          calle_cliente: customer.calle || "", // Add calle to updateData
          piso_cliente: customer.piso || null,
          departamento_cliente: customer.departamento || null,
          tipo_pedido: customer.tipoEntrega,
          fecha_retiro: customer.tipoEntrega === "envio" ? customer.fechaEnvio || null : customer.fechaRetiro || null,
          metodo_pago: customer.metodoPago || null,
          observaciones: orderNotes || "",
          costo_envio: customer.tipoEntrega === "envio" ? deliveryCost : 0,
          tomado_por_telefono: customer.tomadoPorTelefono || false,
          detalles: validOrderItems.map((item) => ({
            // Use orderItems here
            id_producto: item.produto.id_producto,
            cantidad: item.quantidade,
            precio: item.precio,
            unidad_venta: item.unidad_venta,
            peso_real: item.peso_real,
            subtotal: item.subtotal,
            observaciones: item.observaciones || "",
          })),
          total: cartTotal,
          // </CHANGE>
          id_empleado_editor: employee.id,
          nombre_empleado_editor: employee.nombre,
        }

        console.log("[v0] updateData.detalles:", JSON.stringify(updateData.detalles, null, 2))

        orderData = updateData
      } else {
        // Para POST: usar formato original
        const costoEnvioValue = customer.tipoEntrega === "envio" ? deliveryCost : 0
        console.log("[v0] POST mode - costo_envio value:", costoEnvioValue)
        console.log("[v0] POST mode - employee object:", JSON.stringify(employee, null, 2))
        console.log("[v0] POST mode - employee.id_empleado value:", employee.id_empleado)
        console.log("[v0] POST mode - employee.id_empleado type:", typeof employee.id_empleado)

        orderData = {
          customer: {
            nombre: customer.nombre,
            apellido: customer.apellido,
            telefono: customer.telefono,
            direccion: customer.numero_calle || "", // Usar numero_calle para el número
            calle: customer.calle || "",
            piso: customer.piso || "",
            departamento: customer.departamento || "",
            tipoEntrega: customer.tipoEntrega,
            fechaRetiro: customer.fechaRetiro || customer.fechaEnvio || null,
            metodoPago: customer.metodoPago || null,
            tomadoPorTelefono: customer.tomadoPorTelefono || false,
          },
          cart: orderItems,
          employeeId: employee.id_empleado,
        vendedorNumero: sellerNumber || null,
          observaciones: orderNotes || "",
          costo_envio: costoEnvioValue,
        }

        console.log("[v0] POST orderData:", JSON.stringify(orderData, null, 2))
      }

      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(orderData),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || `Error al ${isEditMode ? "actualizar" : "crear"} el pedido`)
      }

      const orderId = isEditMode && editingOrderId ? editingOrderId : data.orderId
      setLastOrderId(orderId)
      setShowConfirmDialog(false) // Use setShowConfirmDialog instead of showConfirmation
      // Show OrderSuccessDialog instead of toast
      setShowSuccessDialog(true)

      window.dispatchEvent(new CustomEvent("ordersUpdated"))
      localStorage.setItem("orders_updated", Date.now().toString())
      // </CHANGE>

      // </CHANGE> Removed success toast "Pedido creado/actualizado"

      if (isEditMode) {
        setIsEditMode(false)
        setEditingOrderId(null)
        setOrderCreatorName(null)
        setOrderEditorName(null)
        if (onClearEditMode) {
          onClearEditMode()
        }
      }
    } catch (error) {
      toast({
        title: "Error",
        description:
          error instanceof Error ? error.message : `Error al ${isEditMode ? "actualizar" : "crear"} el pedido`,
        variant: "destructive",
      })
    } finally {
      setIsProcessingOrder(false)
      setIsCreatingOrder(false)
    }
  }

  const handleOrderConfirmationClose = (open: boolean) => {
    setShowConfirmDialog(open) // Changed from setShowConfirmation

    // If the dialog is closing and the order was successfully created
    if (!open && showSuccessDialog) {
      setShowSuccessDialog(false)
    }
  }

  const handlePrintTicket = async (copies = 1, forClient = false) => {
    if (!lastOrderId) return

    try {
      await printTicket(lastOrderId, copies, forClient)
    } catch (error) {
      console.error("Error printing ticket:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "No se pudo imprimir el ticket",
        variant: "destructive",
      })
    }
  }

  const handleSelectCustomer = async (selectedCustomer: Cliente) => {
    const nombre = selectedCustomer.nombre || ""
    const apellido = selectedCustomer.apellido || ""

    setCustomer({
      nombre,
      apellido,
      telefono: selectedCustomer.telefono,
      direccion: selectedCustomer.direccion || "",
      numero_calle: selectedCustomer.numero_calle || "", // Cargar desde DB
      tipoEntrega: selectedCustomer.direccion ? "envio" : "retiro",
      fechaRetiro: "",
      fechaEnvio: "",
      metodoPago: undefined,
      piso: selectedCustomer.piso || "",
      departamento: selectedCustomer.departamento || "",
      tomadoPorTelefono: undefined,
      calle: selectedCustomer.calle || "",
    })
    // </CHANGE> Limpiar búsqueda y ocultar resultados después de seleccionar cliente
    setCustomerSearchTerm("")
    setShowCustomerResults(false)
    setCustomerSearchResults([])

    // Save/update customer in database
    try {
      await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre,
          apellido,
          telefono: selectedCustomer.telefono,
          direccion: selectedCustomer.direccion || "",
          numero_calle: selectedCustomer.numero_calle || "", // Enviar numero_calle
          piso: selectedCustomer.piso || "",
          departamento: selectedCustomer.departamento || "",
          calle: selectedCustomer.calle || "",
        }),
      })
    } catch (error) {
      console.error("Error updating customer:", error)
    }
  }

  const refreshProducts = async () => {
    await loadData()
    // </CHANGE> Removed success toast
  }

  const handlePriceEdit = (productId: number, currentPrice: number) => {
    setEditingPriceForProduct(productId)
    setTempPrice(currentPrice.toString())
  }

  const handlePriceSave = async (productId: number) => {
    const newPrice = Number.parseFloat(tempPrice)
    if (isNaN(newPrice) || newPrice < 0) {
      alert("Por favor ingrese un precio válido")
      return
    }

    try {
      // Update the product price in the database
      const response = await fetch("/api/productos", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id_produto: productId,
          precio_unitario: newPrice,
        }),
      })

      if (!response.ok) {
        throw new Error("Error al actualizar el precio")
      }

      // Update the local products state
      setProdutos((prev) =>
        prev.map((p) => (p.id_produto === productId ? { ...p, precio_unitario: newPrice.toString() } : p)),
      )

      // Update cart items with the new price
      setCart((prev) =>
        prev.map((item) =>
          item.produto.id_produto === productId
            ? {
                ...item,
                produto: { ...item.produto, precio_unitario: newPrice.toString() },
                precio: newPrice, // Update item price
                subtotal: (item.quantidade || item.cantidad || 0) * newPrice, // Recalculate subtotal
              }
            : item,
        ),
      )

      setEditingPriceForProduct(null)
      setTempPrice("")
    } catch (error) {
      console.error("Error updating price:", error)
      alert("Error al actualizar el precio")
    }
  }

  const handlePriceCancel = () => {
    setEditingPriceForProduct(null)
    setTempPrice("")
  }

  const getProductEmoji = (produto: Produto) => {
    const name = produto.nome?.toLowerCase() || ""
    const category = produto.categoria?.toLowerCase() || ""

    // Define categories for Argentine rotisserie
    const categories = {
      carnes: "🥩", // All beef cuts (vacío, bife, asado, costilla, etc.)
      pollo: "🍗", // All chicken products
      empanadas: "🥟", // All empanadas
      achuras: "🫀", // Organ meats (morcilla, chinchulin, riñón, etc.)
      milanesas: "🍖", // Breaded cutlets
      tartas: "🍕", // Pies and pizzas
      ensaladas: "🥗", // Salads
      guarniciones: "🍟", // Side dishes (papas, pure, etc.)
      panaderia: "🥖", // Bread products
      bebidas: "🥤", // Beverages
      postres: "🍰", // Desserts
      pastas: "🍝", // Pasta dishes
      sandwiches: "🥪", // Sandwiches and similar
    }

    // Carnes (Beef) - All beef cuts get the same emoji
    if (
      name.includes("vacío") ||
      name.includes("bife") ||
      name.includes("costilla") ||
      name.includes("asado") ||
      name.includes("carne") ||
      name.includes("matambre") ||
      name.includes("entraña") ||
      name.includes("ojo de bife") ||
      category.includes("carne")
    ) {
      return categories.carnes
    }

    // Pollo (Chicken)
    if (name.includes("pollo") || name.includes("gallina") || category.includes("pollo")) {
      return categories.pollo
    }

    // Empanadas - All empanadas get the same emoji regardless of filling
    if (name.includes("empanada") || category.includes("empanada")) {
      return categories.empanadas
    }

    // Achuras (Organ meats)
    if (
      name.includes("morcilla") ||
      name.includes("chinchulin") ||
      name.includes("riñón") ||
      name.includes("molleja") ||
      name.includes("corazón") ||
      category.includes("achura")
    ) {
      return categories.achuras
    }

    // Milanesas
    if (name.includes("milanesa") || category.includes("milanesa")) {
      return categories.milanesas
    }

    // Tartas y Pizzas
    if (
      name.includes("tarta") ||
      name.includes("pizza") ||
      name.includes("fugazza") ||
      category.includes("tarta") ||
      category.includes("pizza")
    ) {
      return categories.tartas
    }

    // Ensaladas
    if (name.includes("ensalada") || category.includes("ensalada")) {
      return categories.ensaladas
    }

    // Guarniciones (Side dishes)
    if (
      name.includes("papa") ||
      name.includes("pure") ||
      name.includes("frita") ||
      name.includes("batata") ||
      category.includes("guarnicion")
    ) {
      return categories.guarniciones
    }

    // Panadería
    if (name.includes("pan") || name.includes("factura") || category.includes("panaderia")) {
      return categories.panaderia
    }

    // Bebidas
    if (
      name.includes("gaseosa") ||
      name.includes("agua") ||
      name.includes("jugo") ||
      name.includes("cerveza") ||
      name.includes("vino") ||
      category.includes("bebida")
    ) {
      return categories.bebidas
    }

    // Postres
    if (
      name.includes("flan") ||
      name.includes("postre") ||
      name.includes("helado") ||
      name.includes("torta") ||
      category.includes("postre")
    ) {
      return categories.postres
    }

    // Pastas
    if (
      name.includes("pasta") ||
      name.includes("ñoqui") ||
      name.includes("raviole") ||
      name.includes("canelone") ||
      category.includes("pasta")
    ) {
      return categories.pastas
    }

    // Sandwiches
    if (
      name.includes("sanguche") ||
      name.includes("sandwich") ||
      name.includes("tostado") ||
      name.includes("pancho") ||
      category.includes("sandwich")
    ) {
      return categories.sandwiches
    }

    // Default emoji for unclassified products
    return "🍽️"
  }

  const handleBarcodeScanner = () => {
    setIsScannerModalOpen(true)
  }

  // </CHANGE> Updated removeFromCart to use index instead of productId to handle duplicate products with different sale units
  const removeFromCart = (index: number) => {
    setCart(cart.filter((_, i) => i !== index))
  }

  const handleNewOrder = () => {
    setCart([])
    setCustomer({
      nombre: "",
      apellido: "",
      telefono: "",
      direccion: "",
      numero_calle: "", // Reset numero_calle
      tipoEntrega: "retiro", // Changed default to "retiro"
      fechaRetiro: "",
      fechaEnvio: "", // Reset fechaEnvio
      metodoPago: undefined,
      piso: "",
      departamento: "",
      tomadoPorTelefono: undefined, // Reset
      calle: "", // Reset calle
    })
    setShowCustomerForm(true)
    setValidationErrors({})
    setCurrentStep("products")
    setLastOrderId(null)
    setOrderCreatorName(null) // Clear creator/editor names
    setOrderEditorName(null) // Clear creator/editor names
    if (onClearEditMode) {
      onClearEditMode()
    }
  }

  const cartTotal = useMemo(() => {
    const subtotal = cart.reduce((sum, item) => {
      let itemSubtotal = 0
      if (item.saleUnit === "unidad" && item.produto.tipo_precio === "peso") {
        // If it's a weight-based product sold by unit, its final price is pending
        itemSubtotal = 0
      } else if (item.produto.tipo_precio === "peso") {
        // For weight-based products, calculate based on peso_real (in kg) and price per kg
        const pesoKg = item.peso_real || 0
        const precioUnitario = Number(item.produto.precio_unitario) || 0
        itemSubtotal = pesoKg * precioUnitario
      } else {
        // For unit-based products, calculate based on quantity and price per unit
        const cantidad = Number(item.quantidade || item.cantidad) || 0
        const precioUnitario = Number(item.produto.precio_unitario) || 0
        itemSubtotal = cantidad * precioUnitario
      }
      return sum + itemSubtotal
    }, 0)

    // Don't add deliveryCost here - it's already in the cart as item 999
    return subtotal
  }, [cart, deliveryCost, customer])

  const syncDeliveryCostToCart = () => {
    const deliveryCostItems = cart.filter((item) => item.produto.id_produto === 999)

    if (customer?.tipoEntrega === "envio") {
      // Add or update delivery cost item in cart
      const deliveryCostItem: CartItem = {
        produto: {
          id_produto: 999, // Special ID for delivery cost product
          nome: "Costo de Envío",
          precio_unitario: deliveryCost.toString(),
          tipo_precio: "unidad",
          categoria: "Servicio",
          disponible: true,
        },
        cantidad: 1,
        observaciones: "",
        precio: deliveryCost,
        quantidade: 1,
        unidad_venta: "unidad",
        subtotal: deliveryCost,
      }

      const cartWithoutDeliveryCost = cart.filter((item) => item.produto.id_produto !== 999)
      setCart([...cartWithoutDeliveryCost, deliveryCostItem])
    } else {
      if (deliveryCostItems.length > 0) {
        const updatedCart = cart.filter((item) => item.produto.id_produto !== 999)
        setCart(updatedCart)
      }
    }
  }

  const handleSaveOrder = async () => {
    console.log("[v0] handleSaveOrder called - isEditMode:", isEditMode)
    console.log("[v0] showCustomerForm:", showCustomerForm)
    console.log("[v0] customer data:", customer)

    if (cart.length === 0) {
      toast({
        title: "Carrito vacío",
        description: "Agrega productos al carrito antes de guardar",
        variant: "destructive",
      })
      return
    }

    // Validar fecha y horario según el tipo de entrega antes de guardar
    if (customer?.tipoEntrega === "retiro") {
      if (!customer.fechaRetiro) {
        toast({ title: "Fecha y hora requeridas", description: "Seleccione la fecha y hora de retiro.", variant: "destructive" })
        return
      }
      const validation = validatePickupTime(customer.fechaRetiro)

      if (!validation.valid) {
        toast({
          title: "Horario no válido",
          description: validation.message,
          variant: "destructive",
        })
        return
      }
    } else if (customer?.tipoEntrega === "envio") {
      if (!customer.fechaEnvio) {
        toast({ title: "Fecha y hora requeridas", description: "Seleccione la fecha y hora de envío.", variant: "destructive" })
        return
      }
      // </CHANGE> Eliminada validación de fechaEnvio en edición
      // Si es envío, asegurarse de que hay una dirección válida
      if (!customer.direccion?.trim() && !customer.calle?.trim()) {
        toast({
          title: "❌ Dirección requerida",
          description: "Por favor ingresa una dirección para el envío.",
          variant: "destructive",
        })
        return
      }
      // Validar número de calle si es envío
      if (!customer?.numero_calle?.trim()) {
        toast({
          title: "❌ Número de calle requerido",
          description: "Por favor ingresa el número de calle para el envío.",
          variant: "destructive",
        })
        return
      }
    }

    if (showCustomerForm) {
      // The customer form is the gate before products can be loaded. It owns
      // validation and only closes itself when every required field is valid.
      handleCustomerSubmit()
      return
    }

    console.log("[v0] Cart before mapping to orderItems:", cart)
    cart.forEach((item, index) => {
      console.log(`[v0] Cart item ${index}:`, {
        nombre: item.produto.nome,
        tipo_precio: item.produto.tipo_precio,
        peso: item.peso,
        peso_real: item.peso_real,
        cantidad: item.cantidad,
        quantidade: item.quantidade,
        saleUnit: item.saleUnit,
        unidad_venta: item.unidad_venta,
      })
    })

    const orderItems = cart.map((item) => {
      const isWeightBased = item.produto.tipo_precio === "peso"
      const isSoldByUnit = item.saleUnit === "unidad" || item.unidad_venta === "unidad"

      let cantidad: number
      if (isWeightBased && !isSoldByUnit) {
        // peso_real es 0 hasta que se pese, pero cantidad debe guardar lo elegido
        cantidad = Number(item.peso) || 0
        console.log(
          `[v0] Producto por kg - ${item.produto.nome} - item.peso:`,
          item.peso,
          "cantidad asignada:",
          cantidad,
        )
      } else {
        // Para productos por unidad, usar quantidade o cantidad
        cantidad = Number(item.quantidade || item.cantidad) || 1
      }

      // Asegurar que cantidad sea un número válido
      if (isNaN(cantidad) || cantidad === null || cantidad === undefined) {
        cantidad = isWeightBased && !isSoldByUnit ? 0 : 1
      }

      // Calculate subtotal for the item
      let itemSubtotal = 0
      if (item.produto.tipo_precio === "peso" && !isSoldByUnit) {
        // Weight product sold by kg
        const pesoKg = Number(item.peso) || 0
        const precioUnitario = Number(item.produto.precio_unitario) || 0
        itemSubtotal = pesoKg * precioUnitario
      } else if (isSoldByUnit) {
        // Weight product sold by unit - subtotal is 0 (price TBD)
        itemSubtotal = item.subtotal || 0
      } else {
        // Regular unit-based product
        const cantidadItem = Number(item.quantidade || item.cantidad) || 0
        const precioUnitario = Number(item.produto.precio_unitario) || 0
        itemSubtotal = cantidadItem * precioUnitario
      }

      return {
        produto: item.produto, // Include the full produto object
        id_producto: item.produto.id_produto,
        cantidad: Number(cantidad),
        precio: Number(item.produto.precio_unitario), // Price per unit
        unidad_venta:
          item.saleUnit ||
          item.unidad_venta ||
          (item.produto.tipo_precio === "peso" ? "kg" : item.produto.tipo_precio === "porcion" ? "porcion" : "unidad"),
        peso_real: isWeightBased && !isSoldByUnit ? Number(item.peso_real) || 0 : null, // Only set peso_real for kg sales
        subtotal: itemSubtotal,
        observaciones: item.observaciones || "",
      }
    })

    const orderNotes = "" // Ensure orderNotes is declared
    const totalPrice = cartTotal // Use cartTotal for the overall total price

    let orderData: any

    if (isEditMode && editingOrderId) {
      // Para PUT: usar formato que espera la API PUT
      console.log("[v0] Editing mode - id_empleado_editor:", employee.id)
      console.log("[v0] Editing mode - nombre_empleado_editor:", employee.nombre)

      const validOrderItems = orderItems.filter((item) => {
        const hasValidId = item.produto?.id_produto != null
        if (!hasValidId) {
          console.warn("[v0] Filtering out item without valid id_producto:", item)
        }
        return hasValidId
      })

      const updateData = {
        nombre_cliente: customer.nombre,
        apellido_cliente: customer.apellido,
        telefono_cliente: customer.telefono,
        direccion_cliente: customer.direccion || "",
        numero_calle_cliente: customer.numero_calle || "", // Enviar numero_calle en modo PUT
        calle_cliente: customer.calle || "", // Add calle to updateData
        piso_cliente: customer.piso || null,
        departamento_cliente: customer.departamento || null,
        tipo_pedido: customer.tipoEntrega,
        fecha_retiro: customer.tipoEntrega === "envio" ? customer.fechaEnvio || null : customer.fechaRetiro || null,
        metodo_pago: customer.metodoPago || null,
        observaciones: orderNotes || "",
        costo_envio: customer.tipoEntrega === "envio" ? deliveryCost : 0,
        tomado_por_telefono: customer.tomadoPorTelefono || false,
        detalles: validOrderItems.map((item) => ({
          // Use orderItems here
          id_producto: item.produto.id_producto,
          cantidad: item.quantidade,
          precio: item.precio,
          unidad_venta: item.unidad_venta,
          peso_real: item.peso_real,
          subtotal: item.subtotal,
          observaciones: item.observaciones || "",
        })),
        total: cartTotal,
        // </CHANGE>
        id_empleado_editor: employee.id,
        nombre_empleado_editor: employee.nombre,
      }

      console.log("[v0] updateData.detalles:", JSON.stringify(updateData.detalles, null, 2))

      orderData = updateData
    } else {
      // Para POST: usar formato original
      const costoEnvioValue = customer.tipoEntrega === "envio" ? deliveryCost : 0
      console.log("[v0] POST mode - costo_envio value:", costoEnvioValue)
      console.log("[v0] POST mode - employee object:", JSON.stringify(employee, null, 2))
      console.log("[v0] POST mode - employee.id_empleado value:", employee.id_empleado)
      console.log("[v0] POST mode - employee.id_empleado type:", typeof employee.id_empleado)

      orderData = {
        customer: {
          nombre: customer.nombre,
          apellido: customer.apellido,
          telefono: customer.telefono,
          direccion: customer.numero_calle || "", // Usar numero_calle para el número
          calle: customer.calle || "",
          piso: customer.piso || "",
          departamento: customer.departamento || "",
          tipoEntrega: customer.tipoEntrega,
          fechaRetiro: customer.tipoEntrega === "retiro" ? customer.fechaRetiro || null : null,
          fechaEnvio: customer.tipoEntrega === "envio" ? customer.fechaEnvio || null : null,
          metodoPago: customer.metodoPago || null,
          tomadoPorTelefono: customer.tomadoPorTelefono || false,
        },
        cart: orderItems,
        employeeId: employee.id_empleado,
        vendedorNumero: sellerNumber || null,
        observaciones: orderNotes || "",
        costo_envio: costoEnvioValue,
      }

      console.log("[v0] POST orderData:", JSON.stringify(orderData, null, 2))
    }

    const url = isEditMode && editingOrderId ? `/api/orders/${editingOrderId}` : "/api/orders"
    const method = isEditMode && editingOrderId ? "PUT" : "POST"

    try {
      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(orderData),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || `Error al ${isEditMode ? "actualizar" : "crear"} el pedido`)
      }

      const orderId = isEditMode && editingOrderId ? editingOrderId : data.orderId
      setLastOrderId(orderId)
      setShowConfirmDialog(false)
      setShowSuccessDialog(true)

      window.dispatchEvent(new CustomEvent("ordersUpdated"))
      localStorage.setItem("orders_updated", Date.now().toString())
      // </CHANGE>

      // </CHANGE> Removed success toast "Pedido creado/actualizado"

      if (isEditMode) {
        setIsEditMode(false)
        setEditingOrderId(null)
        setOrderCreatorName(null)
        setOrderEditorName(null)
        if (onClearEditMode) {
          onClearEditMode()
        }
      }
    } catch (error) {
      console.error("Error al guardar pedido:", error)
      toast({
        title: "Error al guardar",
        description: error instanceof Error ? error.message : `Ocurrió un error al guardar el pedido.`,
        variant: "destructive",
      })
    } finally {
      setIsSaving(false)
      setIsCreatingOrder(false)
    }
  }

  const handleManualRefresh = async () => {
    setIsRefreshing(true)
    try {
      await loadData()
      toast({
        title: "Actualizado",
        description: "Productos actualizados correctamente",
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Error al actualizar productos",
        variant: "destructive",
      })
    } finally {
      setIsRefreshing(false)
    }
  }
  // </CHANGE>

  // Render logic for different views
  const scannerDialog = (
    <Dialog open={isScannerModalOpen} onOpenChange={setIsScannerModalOpen}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Escáner de Códigos de Barras</DialogTitle>
        </DialogHeader>
        <BarcodeScannerInterface />
      </DialogContent>
    </Dialog>
  )
  // </CHANGE>

  if (currentView === "products") {
    // Added debug log to render ProductsViewPanel
    console.log("[v0] Rendering ProductsViewPanel")
    return (
      <>
        <div className="flex flex-col h-screen bg-background">
          <AppHeader
            employee={employee}
            currentView={currentView}
            onNavigate={(view) => {
              console.log("[v0] order-interface - onNavigate called with view:", view)
              console.log("[v0] order-interface - current view before change:", currentView)
              setCurrentView(view)
              console.log("[v0] order-interface - setCurrentView called with:", view)
            }}
            onLogout={onLogout}
            sellerNumber={sellerNumber}
            onSellerNumberChange={handleSellerNumberChange}
          />
          <ProductsViewPanel
            onBack={() => setCurrentView("home")}
            onProductClick={addToCart}
            onBarcodeScanner={handleBarcodeScanner}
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
            onNavigate={setCurrentView}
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
            onNavigate={setCurrentView}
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

  if (currentView === "main") {
    // This is likely the same as the 'home' view, or a specific landing page before orders
    // For now, redirecting to home view for simplicity
    return (
      <>
        <div className="flex flex-col h-screen bg-background">
          <AppHeader
            employee={employee}
            currentView={currentView}
            onNavigate={setCurrentView}
            onLogout={onLogout}
            sellerNumber={sellerNumber}
            onSellerNumberChange={handleSellerNumberChange}
          />
          {/* Render the main interface when currentView is 'main' */}
          <div className="flex-1 overflow-hidden">
            <div className="flex h-full">
              <div className="flex-1 p-6 overflow-y-auto">
                {showCustomerForm ? (
                  <Card className="w-full max-w-5xl mx-auto">
                    <CardHeader>
                      <CardTitle>Datos del Cliente</CardTitle>
                    </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_180px] md:items-start">
                          <div className="min-w-0 space-y-4">
                            <div className="space-y-3">
                        <label className="text-sm font-medium text-foreground">
                          Buscar Cliente (Teléfono o Nombre)
                        </label>
                        <div className="relative">
                          <Input
                            type="text"
                            value={customerSearchTerm}
                            onChange={(e) => setCustomerSearchTerm(e.target.value)}
                            placeholder="Ingrese teléfono o nombre..."
                            className="w-full p-3 text-base border-2 rounded-xl focus:border-primary focus:outline-none bg-card border-primary"
                          />
                          {isSearchingCustomers && (
                            <div className="absolute right-4 top-1/2 transform -translate-y-1/2">
                              <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary"></div>
                            </div>
                          )}
                        </div>

                        {showCustomerResults && customerSearchResults.length > 0 && (
                          <div className="bg-card border-2 border-border rounded-xl max-h-40 overflow-y-auto">
                            {customerSearchResults.map((customer) => {
                              // Format as "Apellido, Nombre"
                              const nombre = customer.nombre
                              const apellido = customer.apellido
                              const displayName = apellido ? `${apellido}, ${nombre}` : nombre

                              return (
                                <div
                                  key={customer.id}
                                  onClick={() => handleSelectCustomer(customer)}
                                  className="p-3 hover:bg-muted cursor-pointer border-b border-border last:border-b-0 transition-colors"
                                >
                                  <div className="font-semibold">{displayName}</div>
                                  <div className="text-sm text-muted-foreground">{customer.telefono}</div>
                                  {customer.direccion && (
                                    <div className="text-sm text-muted-foreground">{customer.direccion}</div>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>

                      <div className="space-y-4">
                        <div className="grid grid-cols-3 gap-3">
                          {/* // Cambiando orden de campos: Apellido primero, luego Nombre */}
                          <div>
                            <Label htmlFor="apellido" className="text-sm font-medium">
                              Apellido *
                            </Label>
                            <Input
                              id="apellido"
                              value={customer?.apellido || ""}
                              onChange={(e) => {
                                const capitalizedSurname = capitalizeName(e.target.value)
                                setCustomer({ ...customer, apellido: capitalizedSurname })
                                if (validationErrors.apellido) {
                                  setValidationErrors((prev) => ({ ...prev, apellido: "" }))
                                }
                              }}
                              placeholder="Apellido del cliente"
                              className={`mt-1 h-10 text-sm border-primary ${validationErrors.apellido ? "border-red-500 bg-red-50" : ""}`}
                            />
                            {validationErrors.apellido && (
                              <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                <span>⚠️</span> {validationErrors.apellido}
                              </p>
                            )}
                          </div>

                          <div>
                            <Label htmlFor="nombre" className="text-sm font-medium">
                              Nombre *
                            </Label>
                            <Input
                              id="nombre"
                              value={customer?.nombre || ""}
                              onChange={(e) => {
                                const capitalizedName = capitalizeName(e.target.value)
                                setCustomer({ ...customer, nombre: capitalizedName })
                                if (validationErrors.nombre) {
                                  setValidationErrors((prev) => ({ ...prev, nombre: "" }))
                                }
                              }}
                              placeholder="Nombre del cliente"
                              className={`mt-1 h-10 text-sm border-primary ${validationErrors.nombre ? "border-red-500 bg-red-50" : ""}`}
                            />
                            {validationErrors.nombre && (
                              <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                <span>⚠️</span> {validationErrors.nombre}
                              </p>
                            )}
                          </div>

                          <div>
                            <Label htmlFor="telefono" className="text-sm font-medium">
                              Teléfono *
                            </Label>
                            <Input
                              id="telefono"
                              type="tel"
                              inputMode="numeric"
                              value={customer?.telefono || ""}
                              onChange={(e) => {
                                const value = e.target.value.replace(/[^0-9\s\-$$$$+]/g, "")
                                setCustomer({ ...customer, telefono: value })
                                if (validationErrors.telefono) {
                                  setValidationErrors((prev) => ({ ...prev, telefono: "" }))
                                }
                              }}
                              placeholder="Número de teléfono"
                              className={`mt-1 h-10 text-sm border-primary ${validationErrors.telefono ? "border-red-500 bg-red-50" : ""}`}
                            />
                            {validationErrors.telefono && (
                              <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                <span>⚠️</span> {validationErrors.telefono}
                              </p>
                            )}
                          </div>
                        </div>
                          </div>
                          </div>
                          <div className="w-fit max-w-full rounded-lg border border-red-200 bg-red-50 p-3">
                            <label htmlFor="seller-number" className="mb-1 block text-[10px] font-semibold text-red-900">
                              NÚMERO DE VENDEDOR <span aria-hidden="true">*</span>
                            </label>
                            <input
                              id="seller-number"
                              value={sellerNumber}
                              onChange={(event) => handleSellerNumberChange(event.target.value.replace(/\D/g, "").slice(0, 2))}
                              inputMode="numeric"
                              required
                              className="h-9 w-24 rounded-md border border-red-300 bg-white px-2 text-xs text-gray-900 outline-none focus:ring-2 focus:ring-red-500"
                              placeholder="N.º"
                            />
                          </div>
                        </div>
                        <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <Label className="text-sm font-medium">¿Pedido tomado por teléfono? *</Label>
                            <div
                              className={`flex gap-2 mt-2 ${validationErrors.tomadoPorTelefono ? "ring-2 ring-red-500 rounded-lg p-1" : ""}`}
                            >
                              <Button
                                type="button"
                                variant={customer?.tomadoPorTelefono === true ? "default" : "outline"}
                                onClick={() => {
                                  setCustomer({ ...customer, tomadoPorTelefono: true })
                                  if (validationErrors.tomadoPorTelefono) {
                                    setValidationErrors((prev) => ({ ...prev, tomadoPorTelefono: "" }))
                                  }
                                }}
                                className="w-24 h-9 text-sm"
                              >
                                📞 Sí
                              </Button>
                              <Button
                                type="button"
                                variant={customer?.tomadoPorTelefono === false ? "default" : "outline"}
                                onClick={() => {
                                  setCustomer({ ...customer, tomadoPorTelefono: false })
                                  if (validationErrors.tomadoPorTelefono) {
                                    setValidationErrors((prev) => ({ ...prev, tomadoPorTelefono: "" }))
                                  }
                                }}
                                className="w-24 h-9 text-sm"
                              >
                                ❌ No
                              </Button>
                            </div>
                            {validationErrors.tomadoPorTelefono && (
                              <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                <span>⚠️</span> {validationErrors.tomadoPorTelefono}
                              </p>
                            )}
                          </div>

                          <div>
                            <Label className="text-sm font-medium">Tipo de Entrega</Label>
                            <div
                              className={`flex gap-2 mt-2 ${validationErrors.tipoEntrega ? "ring-2 ring-red-500 rounded-lg p-1" : ""}`}
                            >
                              <Button
                                type="button"
                                variant={customer?.tipoEntrega === "retiro" ? "default" : "outline"}
                                onClick={() => {
                                  const defaultTime = calculateDefaultPickupTime()
                                  setCustomer({ ...customer, tipoEntrega: "retiro", fechaRetiro: defaultTime })
                                  if (validationErrors.tipoEntrega) {
                                    setValidationErrors((prev) => ({ ...prev, tipoEntrega: "" }))
                                  }
                                }}
                                className="flex-1 h-9 text-sm"
                              >
                                🏪 Retiro en Local
                              </Button>
                              <Button
                                type="button"
                                variant={customer?.tipoEntrega === "envio" ? "default" : "outline"}
                                onClick={() => {
                                  setCustomer({ ...customer, tipoEntrega: "envio" })
                                  if (validationErrors.tipoEntrega) {
                                    setValidationErrors((prev) => ({ ...prev, tipoEntrega: "" }))
                                  }
                                }}
                                className="flex-1 h-9 text-sm"
                              >
                                🚚 Envío a Domicilio
                              </Button>
                            </div>
                            {validationErrors.tipoEntrega && (
                              <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                <span>⚠️</span> {validationErrors.tipoEntrega}
                              </p>
                            )}
                          </div>
                        </div>
                        {/* Selector de fecha y hora de envío */}
                        {customer?.tipoEntrega === "envio" && (
                          <div>
                            <Label className="text-sm font-medium">Fecha y Hora de Envío</Label>

                            <div className="flex gap-2">
                              <div className="flex-1 border-2 border-primary rounded-lg p-3 bg-background border-none px-0 py-0">
                                <div className="flex items-center justify-center gap-2">
                                  {/* Day selector */}
                                  <div className="flex flex-col items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentDate = customer?.fechaEnvio
                                          ? createLocalDate(customer.fechaEnvio)
                                          : new Date()
                                        const newDate = new Date(currentDate)
                                        newDate.setDate(newDate.getDate() + 1)
                                        const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                        const timeValue = customer?.fechaEnvio
                                          ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                          : "11:00"
                                        setCustomer({
                                          ...customer,
                                          fechaEnvio: `${dateStr}T${timeValue}`,
                                        })
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                    <span className="text-3xl font-bold text-foreground tabular-nums">
                                      {customer?.fechaEnvio
                                        ? createLocalDate(customer.fechaEnvio).getDate().toString().padStart(2, "0")
                                        : new Date().getDate().toString().padStart(2, "0")}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentDate = customer?.fechaEnvio
                                          ? createLocalDate(customer.fechaEnvio)
                                          : new Date()
                                        const newDate = new Date(currentDate)
                                        newDate.setDate(newDate.getDate() - 1)
                                        const today = new Date()
                                        today.setHours(0, 0, 0, 0)
                                        if (newDate >= today) {
                                          const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                          const timeValue = customer?.fechaEnvio
                                            ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                            : "11:00"
                                          setCustomer({
                                            ...customer,
                                            fechaEnvio: `${dateStr}T${timeValue}`,
                                          })
                                        }
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                  </div>

                                  <span className="text-2xl font-bold text-muted-foreground self-center">/</span>

                                  {/* Month selector */}
                                  <div className="flex flex-col items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentDate = customer?.fechaEnvio
                                          ? createLocalDate(customer.fechaEnvio)
                                          : new Date()
                                        const newDate = new Date(currentDate)
                                        newDate.setMonth(newDate.getMonth() + 1)
                                        const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                        const timeValue = customer?.fechaEnvio
                                          ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                          : "11:00"
                                        setCustomer({
                                          ...customer,
                                          fechaEnvio: `${dateStr}T${timeValue}`,
                                        })
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                    <span className="text-3xl font-bold text-foreground tabular-nums">
                                      {customer?.fechaEnvio
                                        ? (createLocalDate(customer.fechaEnvio).getMonth() + 1)
                                            .toString()
                                            .padStart(2, "0")
                                        : (new Date().getMonth() + 1).toString().padStart(2, "0")}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentDate = customer?.fechaEnvio
                                          ? createLocalDate(customer.fechaEnvio)
                                          : new Date()
                                        const newDate = new Date(currentDate)
                                        newDate.setMonth(newDate.getMonth() - 1)
                                        const today = new Date()
                                        today.setHours(0, 0, 0, 0)
                                        if (newDate >= today) {
                                          const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                          const timeValue = customer?.fechaEnvio
                                            ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                            : "11:00"
                                          setCustomer({
                                            ...customer,
                                            fechaEnvio: `${dateStr}T${timeValue}`,
                                          })
                                        }
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                  </div>

                                  <span className="text-2xl font-bold text-muted-foreground self-center">/</span>

                                  {/* Year selector */}
                                  <div className="flex flex-col items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentDate = customer?.fechaEnvio
                                          ? createLocalDate(customer.fechaEnvio)
                                          : new Date()
                                        const newDate = new Date(currentDate)
                                        newDate.setFullYear(newDate.getFullYear() + 1)
                                        const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                        const timeValue = customer?.fechaEnvio
                                          ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                          : "11:00"
                                        setCustomer({
                                          ...customer,
                                          fechaEnvio: `${dateStr}T${timeValue}`,
                                        })
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                    <span className="text-3xl font-bold text-foreground tabular-nums">
                                      {customer?.fechaEnvio
                                        ? createLocalDate(customer.fechaEnvio).getFullYear()
                                        : new Date().getFullYear()}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentDate = customer?.fechaEnvio
                                          ? createLocalDate(customer.fechaEnvio)
                                          : new Date()
                                        const newDate = new Date(currentDate)
                                        newDate.setFullYear(newDate.getFullYear() - 1)
                                        const today = new Date()
                                        today.setHours(0, 0, 0, 0)
                                        if (newDate >= today) {
                                          const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                          const timeValue = customer?.fechaEnvio
                                            ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                            : "11:00"
                                          setCustomer({
                                            ...customer,
                                            fechaEnvio: `${dateStr}T${timeValue}`,
                                          })
                                        }
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                  </div>
                                </div>
                              </div>

                              <span className="text-2xl font-bold text-muted-foreground self-center">:</span>

                              {/* Time selector */}
                              <div className="flex-1 border-2 border-primary rounded-lg p-3 bg-background border-none px-0 py-0">
                                <div className="flex items-center justify-center gap-2">
                                  {/* Hour selector (11-13) */}
                                  <div className="flex flex-col items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentTime =
                                          customer?.fechaEnvio?.split("T")[1]?.substring(0, 5) || "11:00"
                                        const [hours, minutes] = currentTime.split(":").map(Number)

                                        let newHours = hours + 1
                                        if (newHours > 13) newHours = 11

                                        const dateStr = customer?.fechaEnvio
                                          ? customer.fechaEnvio.split("T")[0]
                                          : formatLocalDate(getAllowedDecemberDate(new Date(), 1)).split("T")[0]
                                        setCustomer({
                                          ...customer,
                                          fechaEnvio: `${dateStr}T${newHours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`,
                                        })
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                    <span className="text-3xl font-bold text-foreground tabular-nums">
                                      {customer?.fechaEnvio
                                        ? customer.fechaEnvio.split("T")[1]?.substring(0, 2) || "11"
                                        : "11"}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentTime =
                                          customer?.fechaEnvio?.split("T")[1]?.substring(0, 5) || "11:00"
                                        const [hours, minutes] = currentTime.split(":").map(Number)

                                        let newHours = hours - 1
                                        if (newHours < 11) newHours = 13

                                        const dateStr = customer?.fechaEnvio
                                          ? customer.fechaEnvio.split("T")[0]
                                          : formatLocalDate(getAllowedDecemberDate(new Date(), 1)).split("T")[0]
                                        setCustomer({
                                          ...customer,
                                          fechaEnvio: `${dateStr}T${newHours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`,
                                        })
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                  </div>

                                  <span className="text-2xl font-bold text-muted-foreground self-center">:</span>

                                  {/* Minute selector (00, 15, 30, 45) - pero solo 00 y 30 para las 13hs */}
                                  <div className="flex flex-col items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentTime =
                                          customer?.fechaEnvio?.split("T")[1]?.substring(0, 5) || "11:00"
                                        const [hours, minutes] = currentTime.split(":").map(Number)

                                        let newMinutes = minutes + 15

                                        // Para las 13hs, permitir 00, 15, 30
                                        if (hours === 13) {
                                          if (minutes === 0) newMinutes = 15
                                          else if (minutes === 15) newMinutes = 30
                                          else newMinutes = 0
                                        } else if (hours === 11) {
                                          // Para 11hs, solo permitir 30, 45
                                          if (minutes === 30) newMinutes = 45
                                          else newMinutes = 30
                                        } else {
                                          // Para 12hs, permitir 00, 15, 30, 45
                                          if (newMinutes > 45) newMinutes = 0
                                        }

                                        const dateStr = customer?.fechaEnvio
                                          ? customer.fechaEnvio.split("T")[0]
                                          : formatLocalDate(getAllowedDecemberDate(new Date(), 1)).split("T")[0]
                                        setCustomer({
                                          ...customer,
                                          fechaEnvio: `${dateStr}T${hours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`,
                                        })
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                    <span className="text-3xl font-bold text-foreground tabular-nums">
                                      {customer?.fechaEnvio
                                        ? customer.fechaEnvio.split("T")[1]?.substring(3, 5) || "00"
                                        : "00"}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentTime =
                                          customer?.fechaEnvio?.split("T")[1]?.substring(0, 5) || "11:00"
                                        const [hours, minutes] = currentTime.split(":").map(Number)

                                        let newMinutes = minutes - 15

                                        // Para las 13hs, permitir 00, 15, 30
                                        if (hours === 13) {
                                          if (minutes === 30) newMinutes = 15
                                          else if (minutes === 15) newMinutes = 0
                                          else newMinutes = 30
                                        } else if (hours === 11) {
                                          // Para 11hs, solo permitir 30, 45
                                          if (minutes === 45) newMinutes = 30
                                          else newMinutes = 45
                                        } else {
                                          // Para 12hs, permitir 00, 15, 30, 45
                                          if (newMinutes < 0) newMinutes = 45
                                        }

                                        const dateStr = customer?.fechaEnvio
                                          ? customer.fechaEnvio.split("T")[0]
                                          : formatLocalDate(getAllowedDecemberDate(new Date(), 1)).split("T")[0]
                                        setCustomer({
                                          ...customer,
                                          fechaEnvio: `${dateStr}T${hours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`,
                                        })
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                        {customer?.tipoEntrega === "retiro" && (
                          <div>
                            <Label className="text-sm font-medium">Fecha y Hora de Retiro (Obligatorio)</Label>

                            <div className="flex gap-2">
                              <div className="flex-1 border-2 border-primary rounded-lg p-3 bg-background border-none px-0 py-0">
                                <div className="flex items-center justify-center gap-2">
                                  {/* Day selector */}
                                  <div className="flex flex-col items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentDate = customer?.fechaRetiro
                                          ? createLocalDate(customer.fechaRetiro)
                                          : new Date()
                                        const newDate = new Date(currentDate)
                                        newDate.setDate(newDate.getDate() + 1)
                                        const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                        const timeValue = customer?.fechaRetiro
                                          ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                          : "08:30"
                                        setCustomer({
                                          ...customer,
                                          fechaRetiro: `${dateStr}T${timeValue}`,
                                        })
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                    <span className="text-3xl font-bold text-foreground tabular-nums">
                                      {customer?.fechaRetiro
                                        ? createLocalDate(customer.fechaRetiro).getDate().toString().padStart(2, "0")
                                        : new Date().getDate().toString().padStart(2, "0")}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentDate = customer?.fechaRetiro
                                          ? createLocalDate(customer.fechaRetiro)
                                          : new Date()
                                        const newDate = new Date(currentDate)
                                        newDate.setDate(newDate.getDate() - 1)
                                        const today = new Date()
                                        today.setHours(0, 0, 0, 0)
                                        if (newDate >= today) {
                                          const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                          const timeValue = customer?.fechaRetiro
                                            ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                            : "08:30"
                                          setCustomer({
                                            ...customer,
                                            fechaRetiro: `${dateStr}T${timeValue}`,
                                          })
                                        }
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                  </div>

                                  <span className="text-2xl font-bold text-muted-foreground self-center">/</span>

                                  <div className="flex flex-col items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentDate = customer?.fechaRetiro
                                          ? createLocalDate(customer.fechaRetiro)
                                          : new Date()
                                        const newDate = new Date(currentDate)
                                        newDate.setMonth(newDate.getMonth() + 1)
                                        const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                        const timeValue = customer?.fechaRetiro
                                          ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                          : "08:30"
                                        setCustomer({
                                          ...customer,
                                          fechaRetiro: `${dateStr}T${timeValue}`,
                                        })
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                    <span className="text-3xl font-bold text-foreground tabular-nums">
                                      {customer?.fechaRetiro
                                        ? (createLocalDate(customer.fechaRetiro).getMonth() + 1)
                                            .toString()
                                            .padStart(2, "0")
                                        : (new Date().getMonth() + 1).toString().padStart(2, "0")}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentDate = customer?.fechaRetiro
                                          ? createLocalDate(customer.fechaRetiro)
                                          : new Date()
                                        const newDate = new Date(currentDate)
                                        newDate.setMonth(newDate.getMonth() - 1)
                                        const today = new Date()
                                        today.setHours(0, 0, 0, 0)
                                        if (newDate >= today) {
                                          const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                          const timeValue = customer?.fechaRetiro
                                            ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                            : "08:30"
                                          setCustomer({
                                            ...customer,
                                            fechaRetiro: `${dateStr}T${timeValue}`,
                                          })
                                        }
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                  </div>

                                  <span className="text-2xl font-bold text-muted-foreground self-center">/</span>

                                  <div className="flex flex-col items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentDate = customer?.fechaRetiro
                                          ? createLocalDate(customer.fechaRetiro)
                                          : new Date()
                                        const newDate = new Date(currentDate)
                                        newDate.setFullYear(newDate.getFullYear() + 1)
                                        const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                        const timeValue = customer?.fechaRetiro
                                          ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                          : "08:30"
                                        setCustomer({
                                          ...customer,
                                          fechaRetiro: `${dateStr}T${timeValue}`,
                                        })
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                    <span className="text-3xl font-bold text-foreground tabular-nums">
                                      {customer?.fechaRetiro
                                        ? createLocalDate(customer.fechaRetiro).getFullYear()
                                        : new Date().getFullYear()}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentDate = customer?.fechaRetiro
                                          ? createLocalDate(customer.fechaRetiro)
                                          : new Date()
                                        const newDate = new Date(currentDate)
                                        newDate.setFullYear(newDate.getFullYear() - 1)
                                        const today = new Date()
                                        today.setHours(0, 0, 0, 0)
                                        if (newDate >= today) {
                                          const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                          const timeValue = customer?.fechaRetiro
                                            ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                            : "08:30"
                                          setCustomer({
                                            ...customer,
                                            fechaRetiro: `${dateStr}T${timeValue}`,
                                          })
                                        }
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                  </div>
                                </div>
                              </div>

                              <span className="text-2xl font-bold text-muted-foreground self-center">/</span>

                              <div className="flex-1 border-2 border-primary rounded-lg p-3 bg-background border-none px-0 py-0">
                                <div className="flex items-center justify-center gap-2">
                                  {/* Hour selector */}
                                  <div className="flex flex-col items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentTime =
                                          customer?.fechaRetiro?.split("T")[1]?.substring(0, 5) || "08:30"
                                        const [hours, minutes] = currentTime.split(":").map(Number)

                                        let newHours = hours + 1
                                        if (newHours > 21) newHours = 8
                                        else if (newHours === 14) newHours = 17

                                        let newMinutes = minutes
                                        if (newHours === 8) {
                                          newMinutes = 30
                                        } else if (newHours === 13) {
                                          if (minutes > 30) newMinutes = 0
                                        } else if (newHours === 17) {
                                          if (minutes > 30) newMinutes = 0
                                        } else if (newHours === 21) {
                                          newMinutes = 0
                                        }

                                        const timeValue = `${newHours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`
                                        const dateValue = customer?.fechaRetiro
                                          ? customer.fechaRetiro.split("T")[0]
                                          : new Date().toISOString().split("T")[0]

                                        // Validar que la fecha/hora no sea pasada
                                        const selectedDateTime = new Date(`${dateValue}T${timeValue}:00`)
                                        const now = new Date()

                                        if (selectedDateTime >= now) {
                                          setCustomer({
                                            ...customer,
                                            fechaRetiro: `${dateValue}T${timeValue}`,
                                          })
                                        }
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                    <span className="text-3xl font-bold text-foreground tabular-nums">
                                      {customer?.fechaRetiro
                                        ? customer.fechaRetiro.split("T")[1]?.substring(0, 2)
                                        : "08"}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentTime =
                                          customer?.fechaRetiro?.split("T")[1]?.substring(0, 5) || "08:30"
                                        const [hours, minutes] = currentTime.split(":").map(Number)

                                        let newHours = hours - 1
                                        if (newHours < 8) newHours = 21
                                        else if (newHours === 16) newHours = 13

                                        let newMinutes = minutes
                                        if (newHours === 8) {
                                          newMinutes = 45
                                        } else if (newHours === 13) {
                                          if (minutes > 30) newMinutes = 30
                                        } else if (newHours === 17) {
                                          if (minutes > 30) newMinutes = 30
                                        } else if (newHours === 21) {
                                          newMinutes = 0
                                        }

                                        const timeValue = `${newHours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`
                                        const dateValue = customer?.fechaRetiro
                                          ? customer.fechaRetiro.split("T")[0]
                                          : new Date().toISOString().split("T")[0]

                                        // Validar que la fecha/hora no sea pasada
                                        const selectedDateTime = new Date(`${dateValue}T${timeValue}:00`)
                                        const now = new Date()

                                        if (selectedDateTime >= now) {
                                          setCustomer({
                                            ...customer,
                                            fechaRetiro: `${dateValue}T${timeValue}`,
                                          })
                                        }
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                  </div>

                                  <span className="text-2xl font-bold text-muted-foreground self-center">:</span>

                                  {/* Minute selector */}
                                  <div className="flex flex-col items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentTime =
                                          customer?.fechaRetiro?.split("T")[1]?.substring(0, 5) || "08:30"
                                        const [hours, minutes] = currentTime.split(":").map(Number)

                                        let allowedMinutes: number[] = []
                                        if (hours === 8) {
                                          allowedMinutes = [30, 45]
                                        } else if (hours === 13) {
                                          allowedMinutes = [0, 15, 30]
                                        } else if (hours === 17) {
                                          allowedMinutes = [0, 15, 30]
                                        } else if (hours === 21) {
                                          allowedMinutes = [0]
                                        } else {
                                          allowedMinutes = [0, 15, 30, 45]
                                        }

                                        const currentIndex = allowedMinutes.indexOf(minutes)
                                        const nextIndex = (currentIndex + 1) % allowedMinutes.length
                                        const newMinutes = allowedMinutes[nextIndex]

                                        const timeValue = `${hours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`
                                        const dateValue = customer?.fechaRetiro
                                          ? customer.fechaRetiro.split("T")[0]
                                          : new Date().toISOString().split("T")[0]

                                        // Validar que la fecha/hora no sea pasada
                                        const selectedDateTime = new Date(`${dateValue}T${timeValue}:00`)
                                        const now = new Date()

                                        if (selectedDateTime >= now) {
                                          setCustomer({
                                            ...customer,
                                            fechaRetiro: `${dateValue}T${timeValue}`,
                                          })
                                        }
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                    <span className="text-3xl font-bold text-foreground tabular-nums">
                                      {customer?.fechaRetiro
                                        ? customer.fechaRetiro.split("T")[1]?.substring(3, 5)
                                        : "30"}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const currentTime =
                                          customer?.fechaRetiro?.split("T")[1]?.substring(0, 5) || "08:30"
                                        const [hours, minutes] = currentTime.split(":").map(Number)

                                        let allowedMinutes: number[] = []
                                        if (hours === 8) {
                                          allowedMinutes = [30, 45]
                                        } else if (hours === 13) {
                                          allowedMinutes = [0, 15, 30]
                                        } else if (hours === 17) {
                                          allowedMinutes = [0, 15, 30]
                                        } else if (hours === 21) {
                                          allowedMinutes = [0]
                                        } else {
                                          allowedMinutes = [0, 15, 30, 45]
                                        }

                                        const currentIndex = allowedMinutes.indexOf(minutes)
                                        const prevIndex =
                                          currentIndex === 0 ? allowedMinutes.length - 1 : currentIndex - 1
                                        const newMinutes = allowedMinutes[prevIndex]

                                        const timeValue = `${hours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`
                                        const dateValue = customer?.fechaRetiro
                                          ? customer.fechaRetiro.split("T")[0]
                                          : new Date().toISOString().split("T")[0]

                                        // Validar que la fecha/hora no sea pasada
                                        const selectedDateTime = new Date(`${dateValue}T${timeValue}:00`)
                                        const now = new Date()

                                        if (selectedDateTime >= now) {
                                          setCustomer({
                                            ...customer,
                                            fechaRetiro: `${dateValue}T${timeValue}`,
                                          })
                                        }
                                      }}
                                      className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                    >
                                      <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>

                            
                          </div>
                        )}
                        {customer?.tipoEntrega === "envio" && (
                          <>
                            <div className="grid grid-cols-12 gap-3">
                              <div className="col-span-6">
                                <Label htmlFor="calle" className="text-sm font-medium">
                                  Calle *
                                </Label>
                                <Input
                                  id="calle"
                                  value={customer?.calle || ""}
                                  onChange={(e) => {
                                    setCustomer({ ...customer, calle: e.target.value })
                                    if (validationErrors.calle) {
                                      setValidationErrors((prev) => ({ ...prev, calle: "" }))
                                    }
                                  }}
                                  placeholder="Nombre de la calle"
                                  className={`mt-1 h-10 text-sm border-primary ${validationErrors.calle ? "border-red-500 bg-red-50" : ""}`}
                                />
                                {validationErrors.calle && (
                                  <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                    <span>⚠️</span> {validationErrors.calle}
                                  </p>
                                )}
                              </div>
                              <div className="col-span-2">
                                <Label htmlFor="direccion" className="text-sm font-medium">
                                  Número *
                                </Label>
                                <Input
                                  id="direccion"
                                  value={customer?.numero_calle || ""} // Usar numero_calle
                                  onChange={(e) => {
                                    setCustomer({ ...customer, numero_calle: e.target.value })
                                    if (validationErrors.numero_calle) {
                                      setValidationErrors((prev) => ({ ...prev, numero_calle: "" }))
                                    }
                                  }}
                                  placeholder="Número"
                                  className={`mt-1 h-10 text-sm border-primary ${validationErrors.numero_calle ? "border-red-500 bg-red-50" : ""}`}
                                />
                                {validationErrors.numero_calle && (
                                  <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                    <span>⚠️</span> {validationErrors.numero_calle}
                                  </p>
                                )}
                              </div>
                              <div className="col-span-2">
                                <Label htmlFor="piso" className="text-sm font-medium">
                                  Piso
                                </Label>
                                <Input
                                  id="piso"
                                  type="text"
                                  inputMode="numeric"
                                  value={customer?.piso || ""}
                                  onChange={(e) => {
                                    const value = e.target.value.replace(/[^0-9]/g, "")
                                    setCustomer({ ...customer, piso: value })
                                  }}
                                  placeholder="Piso"
                                  className="mt-1 h-10 text-sm border-primary "
                                />
                              </div>
                              <div className="col-span-2">
                                <Label htmlFor="departamento" className="text-sm font-medium">
                                  Depto
                                </Label>
                                <Input
                                  id="departamento"
                                  value={customer?.departamento || ""}
                                  onChange={(e) => setCustomer({ ...customer, departamento: e.target.value })}
                                  placeholder="Depto"
                                  className="mt-1 h-10 text-sm border-primary "
                                />
                              </div>
                            </div>

                            <div>
                              <Label className="text-sm font-medium">Método de Pago *</Label>
                              <div
                                className={`flex gap-2 mt-2 ${validationErrors.metodoPago ? "ring-2 ring-red-500 rounded-lg p-1" : ""}`}
                              >
                                <Button
                                  type="button"
                                  variant={customer?.metodoPago === "efectivo" ? "default" : "outline"}
                                  onClick={() => {
                                    setCustomer({ ...customer, metodoPago: "efectivo" })
                                    if (validationErrors.metodoPago) {
                                      setValidationErrors((prev) => ({ ...prev, metodoPago: "" }))
                                    }
                                  }}
                                  className="flex-1 h-9 text-sm"
                                >
                                  💵 Efectivo
                                </Button>
                                <Button
                                  type="button"
                                  variant={customer?.metodoPago === "tarjeta" ? "default" : "outline"}
                                  onClick={() => {
                                    setCustomer({ ...customer, metodoPago: "tarjeta" })
                                    if (validationErrors.metodoPago) {
                                      setValidationErrors((prev) => ({ ...prev, metodoPago: "" }))
                                    }
                                  }}
                                  className="flex-1 h-9 text-sm"
                                >
                                  💳 Tarjeta
                                </Button>
                              </div>
                              {validationErrors.metodoPago && (
                                <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                  <span>⚠️</span> {validationErrors.metodoPago}
                                </p>
                              )}
                            </div>
                          </>
                        )}
                        <Button
                          onClick={handleCustomerSubmit}
                          size="lg"
                          className="w-full h-12 text-lg font-bold bg-primary hover:bg-primary/90 text-primary-foreground kiosk-button shadow-lg"
                        >
                          Continuar con el Pedido
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-6">
                    <div className="mb-8 space-y-6">
                      <div className="flex items-center justify-between">
                        <h2 className="text-3xl font-bold text-foreground">Seleccionar Productos</h2>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleManualRefresh}
                          disabled={isRefreshing}
                          className="flex items-center gap-2 bg-transparent"
                        >
                          <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
                          {isRefreshing ? "Actualizando..." : "Actualizar"}
                        </Button>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="flex flex-wrap gap-2 flex-1">
                          {categorias.map((categoria) => (
                            <button
                              key={categoria}
                              onClick={() => setSelectedCategory(categoria)}
                              className={`rounded-xl font-semibold whitespace-nowrap transition-all duration-200 py-[0] px-2 ${
                                selectedCategory === categoria
                                  ? "bg-primary text-primary-foreground shadow-lg scale-105"
                                  : "bg-card text-foreground border-2 border-border hover:border-primary/50 hover:bg-card/80"
                              }`}
                            >
                              {categoria}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="relative mb-6">
                        <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-muted-foreground h-6 w-6" />
                        <Input
                          type="text"
                          placeholder="Buscar por ID o nombre..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="w-full pl-12 pr-4 py-4 text-lg border-2 border-border rounded-xl focus:border-primary focus:outline-none bg-background"
                        />
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                        {filteredProducts.map((produto) => (
                          <Card
                            key={produto.id_produto}
                            className="cursor-pointer hover:shadow-xl transition-all duration-200 hover:-translate-y-1 bg-card border-2 border-border hover:border-primary/30 kiosk-button leading-4"
                            onClick={() => addToCart(produto)}
                          >
                            <CardContent className="p-6 flex h-full text-center flex-col px-[0] py-[0]">
                              <div className="w-full h-24 bg-gradient-to-br from-primary/10 to-secondary/10 rounded-xl mb-4 flex items-center justify-center">
                                <span className="text-4xl" role="img" aria-label={produto.nome}>
                                  {getProductEmoji(produto)}
                                </span>
                              </div>

                              <h3 className="font-bold text-lg mb-2 text-foreground text-balance leading-tight">
                                {produto.nome}
                              </h3>

                              <div className="mt-auto">
                                {produto.precio_unitario && Number(produto.precio_unitario) > 0 ? (
                                  <div className="text-2xl font-bold text-primary">
                                    ${formatPrice(produto.precio_unitario)}
                                  </div>
                                ) : (
                                  <div className="text-lg font-semibold text-muted-foreground">Precio a consultar</div>
                                )}
                                <div className="text-sm text-muted-foreground">
                                  por{" "}
                                  {produto.tipo_precio === "peso"
                                    ? "kg"
                                    : produto.tipo_precio === "unidad"
                                      ? "u"
                                      : "porción"}
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {!showCustomerForm && (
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
                                      ) : item.produto.tipo_precio === "peso" &&
                                        !item.scannedPrice &&
                                        !item.peso_real ? (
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
              )}
            </div>
          </div>
        </div>
        {scannerDialog}
      </>
    )
  }

  // Default to home view if none of the above match
  return (
    <div className="flex flex-col h-screen bg-background">
      <AppHeader
        employee={employee}
        currentView={currentView}
        onNavigate={setCurrentView}
        onLogout={onLogout}
        onBarcodeScanner={handleBarcodeScanner}
      />
      <div className="flex-1 overflow-hidden">
        <div className="flex h-full">
          <div className="flex-1 p-6 overflow-y-auto">
            {showCustomerForm ? (
              <Card className="w-full max-w-5xl mx-auto">
                <CardHeader>
                  <CardTitle>Datos del Cliente</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_180px] md:items-start">
                    <div className="min-w-0 space-y-4">
                      <div className="space-y-3">
                    <label className="text-sm font-medium text-foreground">Buscar Cliente (Teléfono o Nombre)</label>
                    <div className="relative">
                      <Input
                        type="text"
                        value={customerSearchTerm}
                        onChange={(e) => setCustomerSearchTerm(e.target.value)}
                        placeholder="Ingrese teléfono o nombre..."
                        className="w-full p-3 text-base border-2 rounded-xl focus:border-primary focus:outline-none bg-card border-primary"
                      />
                      {isSearchingCustomers && (
                        <div className="absolute right-4 top-1/2 transform -translate-y-1/2">
                          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary"></div>
                        </div>
                      )}
                    </div>

                    {showCustomerResults && customerSearchResults.length > 0 && (
                      <div className="bg-card border-2 border-border rounded-xl max-h-40 overflow-y-auto">
                        {customerSearchResults.map((customer) => {
                          // Format as "Apellido, Nombre"

                          const nombre = customer.nombre
                          const apellido = customer.apellido
                          const displayName = apellido ? `${apellido}, ${nombre}` : nombre

                          return (
                            <div
                              key={customer.id}
                              onClick={() => handleSelectCustomer(customer)}
                              className="p-3 hover:bg-muted cursor-pointer border-b border-border last:border-b-0 transition-colors"
                            >
                              <div className="font-semibold">{displayName}</div>
                              <div className="text-sm text-muted-foreground">{customer.telefono}</div>
                              {customer.direccion && (
                                <div className="text-sm text-muted-foreground">{customer.direccion}</div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-3">
                      {/* // Cambiando orden de campos: Apellido primero, luego Nombre */}
                      <div>
                        <Label htmlFor="apellido" className="text-sm font-medium">
                          Apellido *
                        </Label>
                        <Input
                          id="apellido"
                          value={customer?.apellido || ""}
                          onChange={(e) => {
                            const capitalizedSurname = capitalizeName(e.target.value)
                            setCustomer({ ...customer, apellido: capitalizedSurname })
                            if (validationErrors.apellido) {
                              setValidationErrors((prev) => ({ ...prev, apellido: "" }))
                            }
                          }}
                          placeholder="Apellido del cliente"
                          className={`mt-1 h-10 text-sm border-primary ${validationErrors.apellido ? "border-red-500 bg-red-50" : ""}`}
                        />
                        {validationErrors.apellido && (
                          <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                            <span>⚠️</span> {validationErrors.apellido}
                          </p>
                        )}
                      </div>

                      <div>
                        <Label htmlFor="nombre" className="text-sm font-medium">
                          Nombre *
                        </Label>
                        <Input
                          id="nombre"
                          value={customer?.nombre || ""}
                          onChange={(e) => {
                            const capitalizedName = capitalizeName(e.target.value)
                            setCustomer({ ...customer, nombre: capitalizedName })
                            if (validationErrors.nombre) {
                              setValidationErrors((prev) => ({ ...prev, nombre: "" }))
                            }
                          }}
                          placeholder="Nombre del cliente"
                          className={`mt-1 h-10 text-sm border-primary ${validationErrors.nombre ? "border-red-500 bg-red-50" : ""}`}
                        />
                        {validationErrors.nombre && (
                          <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                            <span>⚠️</span> {validationErrors.nombre}
                          </p>
                        )}
                      </div>

                      <div>
                        <Label htmlFor="telefono" className="text-sm font-medium">
                          Teléfono *
                        </Label>
                        <Input
                          id="telefono"
                          type="tel"
                          inputMode="numeric"
                          value={customer?.telefono || ""}
                          onChange={(e) => {
                            const value = e.target.value.replace(/[^0-9\s\-$$$$+]/g, "")
                            setCustomer({ ...customer, telefono: value })
                            if (validationErrors.telefono) {
                              setValidationErrors((prev) => ({ ...prev, telefono: "" }))
                            }
                          }}
                          placeholder="Número de teléfono"
                          className={`mt-1 h-10 text-sm border-primary ${validationErrors.telefono ? "border-red-500 bg-red-50" : ""}`}
                        />
                        {validationErrors.telefono && (
                          <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                            <span>⚠️</span> {validationErrors.telefono}
                          </p>
                        )}
                      </div>
                    </div>
                      </div>
                      </div>
                      <div className="w-fit max-w-full rounded-lg border border-red-200 bg-red-50 p-3">
                        <label htmlFor="seller-number" className="mb-1 block text-[10px] font-semibold text-red-900">
                          NÚMERO DE VENDEDOR <span aria-hidden="true">*</span>
                        </label>
                        <input
                          id="seller-number"
                          value={sellerNumber}
                          onChange={(event) => handleSellerNumberChange(event.target.value.replace(/\D/g, "").slice(0, 2))}
                          inputMode="numeric"
                          required
                          className="h-9 w-24 rounded-md border border-red-300 bg-white px-2 text-xs text-gray-900 outline-none focus:ring-2 focus:ring-red-500"
                          placeholder="N.º"
                        />
                      </div>
                    </div>
                    <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label className="text-sm font-medium">¿Pedido tomado por teléfono? *</Label>
                        <div
                          className={`flex gap-2 mt-2 ${validationErrors.tomadoPorTelefono ? "ring-2 ring-red-500 rounded-lg p-1" : ""}`}
                        >
                          <Button
                            type="button"
                            variant={customer?.tomadoPorTelefono === true ? "default" : "outline"}
                            onClick={() => {
                              setCustomer({ ...customer, tomadoPorTelefono: true })
                              if (validationErrors.tomadoPorTelefono) {
                                setValidationErrors((prev) => ({ ...prev, tomadoPorTelefono: "" }))
                              }
                            }}
                            className="w-24 h-9 text-sm"
                          >
                            📞 Sí
                          </Button>
                          <Button
                            type="button"
                            variant={customer?.tomadoPorTelefono === false ? "default" : "outline"}
                            onClick={() => {
                              setCustomer({ ...customer, tomadoPorTelefono: false })
                              if (validationErrors.tomadoPorTelefono) {
                                setValidationErrors((prev) => ({ ...prev, tomadoPorTelefono: "" }))
                              }
                            }}
                            className="w-24 h-9 text-sm"
                          >
                            ❌ No
                          </Button>
                        </div>
                        {validationErrors.tomadoPorTelefono && (
                          <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                            <span>⚠️</span> {validationErrors.tomadoPorTelefono}
                          </p>
                        )}
                      </div>

                      <div>
                        <Label className="text-sm font-medium">Tipo de Entrega</Label>
                        <div
                          className={`flex gap-2 mt-2 ${validationErrors.tipoEntrega ? "ring-2 ring-red-500 rounded-lg p-1" : ""}`}
                        >
                          <Button
                            type="button"
                            variant={customer?.tipoEntrega === "retiro" ? "default" : "outline"}
                            onClick={() => {
                              const defaultTime = calculateDefaultPickupTime()
                              setCustomer({ ...customer, tipoEntrega: "retiro", fechaRetiro: defaultTime })
                              if (validationErrors.tipoEntrega) {
                                setValidationErrors((prev) => ({ ...prev, tipoEntrega: "" }))
                              }
                            }}
                            className="flex-1 h-9 text-sm"
                          >
                            🏪 Retiro en Local
                          </Button>
                          <Button
                            type="button"
                            variant={customer?.tipoEntrega === "envio" ? "default" : "outline"}
                            onClick={() => {
                              setCustomer({ ...customer, tipoEntrega: "envio" })
                              if (validationErrors.tipoEntrega) {
                                setValidationErrors((prev) => ({ ...prev, tipoEntrega: "" }))
                              }
                            }}
                            className="flex-1 h-9 text-sm"
                          >
                            🚚 Envío a Domicilio
                          </Button>
                        </div>
                        {validationErrors.tipoEntrega && (
                          <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                            <span>⚠️</span> {validationErrors.tipoEntrega}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Selector de fecha y hora de envío */}
                    {customer?.tipoEntrega === "envio" && (
                      <div>
                        <Label className="text-sm font-medium">Fecha y Hora de Envío</Label>

                        <div className="flex gap-2">
                          <div className="flex-1 border-2 border-primary rounded-lg p-3 bg-background border-none px-0 py-0">
                            <div className="flex items-center justify-center gap-2">
                              {/* Day selector */}
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaEnvio
                                      ? createLocalDate(customer.fechaEnvio)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setDate(newDate.getDate() + 1)
                                    const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                    const timeValue = customer?.fechaEnvio
                                      ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                      : "11:00"
                                    setCustomer({
                                      ...customer,
                                      fechaEnvio: `${dateStr}T${timeValue}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaEnvio
                                    ? createLocalDate(customer.fechaEnvio).getDate().toString().padStart(2, "0")
                                    : new Date().getDate().toString().padStart(2, "0")}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaEnvio
                                      ? createLocalDate(customer.fechaEnvio)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setDate(newDate.getDate() - 1)
                                    const today = new Date()
                                    today.setHours(0, 0, 0, 0)
                                    if (newDate >= today) {
                                      const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                      const timeValue = customer?.fechaEnvio
                                        ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                        : "11:00"
                                      setCustomer({
                                        ...customer,
                                        fechaEnvio: `${dateStr}T${timeValue}`,
                                      })
                                    }
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>

                              <span className="text-2xl font-bold text-muted-foreground self-center">/</span>

                              {/* Month selector */}
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaEnvio
                                      ? createLocalDate(customer.fechaEnvio)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setMonth(newDate.getMonth() + 1)
                                    const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                    const timeValue = customer?.fechaEnvio
                                      ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                      : "11:00"
                                    setCustomer({
                                      ...customer,
                                      fechaEnvio: `${dateStr}T${timeValue}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaEnvio
                                    ? (createLocalDate(customer.fechaEnvio).getMonth() + 1).toString().padStart(2, "0")
                                    : (new Date().getMonth() + 1).toString().padStart(2, "0")}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaEnvio
                                      ? createLocalDate(customer.fechaEnvio)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setMonth(newDate.getMonth() - 1)
                                    const today = new Date()
                                    today.setHours(0, 0, 0, 0)
                                    if (newDate >= today) {
                                      const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                      const timeValue = customer?.fechaEnvio
                                        ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                        : "11:00"
                                      setCustomer({
                                        ...customer,
                                        fechaEnvio: `${dateStr}T${timeValue}`,
                                      })
                                    }
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>

                              <span className="text-2xl font-bold text-muted-foreground self-center">/</span>

                              {/* Year selector */}
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaEnvio
                                      ? createLocalDate(customer.fechaEnvio)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setFullYear(newDate.getFullYear() + 1)
                                    const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                    const timeValue = customer?.fechaEnvio
                                      ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                      : "11:00"
                                    setCustomer({
                                      ...customer,
                                      fechaEnvio: `${dateStr}T${timeValue}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaEnvio
                                    ? createLocalDate(customer.fechaEnvio).getFullYear()
                                    : new Date().getFullYear()}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaEnvio
                                      ? createLocalDate(customer.fechaEnvio)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setFullYear(newDate.getFullYear() - 1)
                                    const today = new Date()
                                    today.setHours(0, 0, 0, 0)
                                    if (newDate >= today) {
                                      const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                      const timeValue = customer?.fechaEnvio
                                        ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                        : "11:00"
                                      setCustomer({
                                        ...customer,
                                        fechaEnvio: `${dateStr}T${timeValue}`,
                                      })
                                    }
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>
                            </div>
                          </div>

                          <span className="text-2xl font-bold text-muted-foreground self-center">:</span>

                          {/* Time selector */}
                          <div className="flex-1 border-2 border-primary rounded-lg p-3 bg-background border-none px-0 py-0">
                            <div className="flex items-center justify-center gap-2">
                              {/* Hour selector (11-13) */}
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentTime = customer?.fechaEnvio?.split("T")[1]?.substring(0, 5) || "11:00"
                                    const [hours, minutes] = currentTime.split(":").map(Number)

                                    let newHours = hours + 1
                                    if (newHours > 13) newHours = 11

                                    const dateStr = customer?.fechaEnvio
                                      ? customer.fechaEnvio.split("T")[0]
                                      : formatLocalDate(getAllowedDecemberDate(new Date(), 1)).split("T")[0]
                                    setCustomer({
                                      ...customer,
                                      fechaEnvio: `${dateStr}T${newHours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaEnvio
                                    ? customer.fechaEnvio.split("T")[1]?.substring(0, 2) || "11"
                                    : "11"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentTime = customer?.fechaEnvio?.split("T")[1]?.substring(0, 5) || "11:00"
                                    const [hours, minutes] = currentTime.split(":").map(Number)

                                    let newHours = hours - 1
                                    if (newHours < 11) newHours = 13

                                    const dateStr = customer?.fechaEnvio
                                      ? customer.fechaEnvio.split("T")[0]
                                      : formatLocalDate(getAllowedDecemberDate(new Date(), 1)).split("T")[0]
                                    setCustomer({
                                      ...customer,
                                      fechaEnvio: `${dateStr}T${newHours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>

                              <span className="text-2xl font-bold text-muted-foreground self-center">:</span>

                              {/* Minute selector (00, 15, 30, 45) - pero solo 00 y 30 para las 13hs */}
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentTime = customer?.fechaEnvio?.split("T")[1]?.substring(0, 5) || "11:00"
                                    const [hours, minutes] = currentTime.split(":").map(Number)

                                    let newMinutes = minutes + 15

                                    // Para las 13hs, solo permitir 00 y 30
                                    if (hours === 13) {
                                      if (minutes === 0) newMinutes = 30
                                      else newMinutes = 0
                                    } else {
                                      // Para 11hs y 12hs, permitir 00, 15, 30, 45
                                      if (newMinutes > 45) newMinutes = 0
                                    }

                                    const dateStr = customer?.fechaEnvio
                                      ? customer.fechaEnvio.split("T")[0]
                                      : formatLocalDate(getAllowedDecemberDate(new Date(), 1)).split("T")[0]
                                    setCustomer({
                                      ...customer,
                                      fechaEnvio: `${dateStr}T${hours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaEnvio
                                    ? customer.fechaEnvio.split("T")[1]?.substring(3, 5) || "00"
                                    : "00"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentTime = customer?.fechaEnvio?.split("T")[1]?.substring(0, 5) || "11:00"
                                    const [hours, minutes] = currentTime.split(":").map(Number)

                                    let newMinutes = minutes - 15

                                    // Para las 13hs, solo permitir 00 y 30
                                    if (hours === 13) {
                                      if (minutes === 30) newMinutes = 0
                                      else newMinutes = 30
                                    } else {
                                      // Para 11hs y 12hs, permitir 00, 15, 30, 45
                                      if (newMinutes < 0) newMinutes = 45
                                    }

                                    const dateStr = customer?.fechaEnvio
                                      ? customer.fechaEnvio.split("T")[0]
                                      : formatLocalDate(getAllowedDecemberDate(new Date(), 1)).split("T")[0]
                                    setCustomer({
                                      ...customer,
                                      fechaEnvio: `${dateStr}T${hours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>

                        <p className="text-xs text-muted-foreground">Horarios disponibles: 11:00-13:00hs (mediodía)</p>
                      </div>
                    )}
                    {customer?.tipoEntrega === "retiro" && (
                      <div>
                        <Label className="text-sm font-medium">Fecha y Hora de Retiro (Obligatorio)</Label>

                        <div className="flex gap-2">
                          <div className="flex-1 border-2 border-primary rounded-lg p-3 bg-background border-none px-0 py-0">
                            <div className="flex items-center justify-center gap-2">
                              {/* Day selector */}
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaRetiro
                                      ? createLocalDate(customer.fechaRetiro)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setDate(newDate.getDate() + 1)
                                    const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                    const timeValue = customer?.fechaRetiro
                                      ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                      : "08:30"
                                    setCustomer({
                                      ...customer,
                                      fechaRetiro: `${dateStr}T${timeValue}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaRetiro
                                    ? createLocalDate(customer.fechaRetiro).getDate().toString().padStart(2, "0")
                                    : new Date().getDate().toString().padStart(2, "0")}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaRetiro
                                      ? createLocalDate(customer.fechaRetiro)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setDate(newDate.getDate() - 1)
                                    const today = new Date()
                                    today.setHours(0, 0, 0, 0)
                                    if (newDate >= today) {
                                      const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                      const timeValue = customer?.fechaRetiro
                                        ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                        : "08:30"
                                      setCustomer({
                                        ...customer,
                                        fechaRetiro: `${dateStr}T${timeValue}`,
                                      })
                                    }
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>

                              <span className="text-2xl font-bold text-muted-foreground self-center">/</span>

                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaRetiro
                                      ? createLocalDate(customer.fechaRetiro)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setMonth(newDate.getMonth() + 1)
                                    const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                    const timeValue = customer?.fechaRetiro
                                      ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                      : "08:30"
                                    setCustomer({
                                      ...customer,
                                      fechaRetiro: `${dateStr}T${timeValue}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaRetiro
                                    ? (createLocalDate(customer.fechaRetiro).getMonth() + 1).toString().padStart(2, "0")
                                    : (new Date().getMonth() + 1).toString().padStart(2, "0")}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaRetiro
                                      ? createLocalDate(customer.fechaRetiro)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setMonth(newDate.getMonth() - 1)
                                    const today = new Date()
                                    today.setHours(0, 0, 0, 0)
                                    if (newDate >= today) {
                                      const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                      const timeValue = customer?.fechaRetiro
                                        ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                        : "08:30"
                                      setCustomer({
                                        ...customer,
                                        fechaRetiro: `${dateStr}T${timeValue}`,
                                      })
                                    }
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>

                              <span className="text-2xl font-bold text-muted-foreground self-center">/</span>

                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaRetiro
                                      ? createLocalDate(customer.fechaRetiro)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setFullYear(newDate.getFullYear() + 1)
                                    const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                    const timeValue = customer?.fechaRetiro
                                      ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                      : "08:30"
                                    setCustomer({
                                      ...customer,
                                      fechaRetiro: `${dateStr}T${timeValue}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaRetiro
                                    ? createLocalDate(customer.fechaRetiro).getFullYear()
                                    : new Date().getFullYear()}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaRetiro
                                      ? createLocalDate(customer.fechaRetiro)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setFullYear(newDate.getFullYear() - 1)
                                    const today = new Date()
                                    today.setHours(0, 0, 0, 0)
                                    if (newDate >= today) {
                                      const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                      const timeValue = customer?.fechaRetiro
                                        ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                        : "08:30"
                                      setCustomer({
                                        ...customer,
                                        fechaRetiro: `${dateStr}T${timeValue}`,
                                      })
                                    }
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>
                            </div>
                          </div>

                          <span className="text-2xl font-bold text-muted-foreground self-center">/</span>

                          <div className="flex-1 border-2 border-primary rounded-lg p-3 bg-background border-none px-0 py-0">
                            <div className="flex items-center justify-center gap-2">
                              {/* Hour selector */}
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentTime = customer?.fechaRetiro?.split("T")[1]?.substring(0, 5) || "08:30"
                                    const [hours, minutes] = currentTime.split(":").map(Number)

                                    let newHours = hours + 1
                                    if (newHours > 21) newHours = 8
                                    else if (newHours === 14) newHours = 17

                                    let newMinutes = minutes
                                    if (newHours === 8) {
                                      newMinutes = 30
                                    } else if (newHours === 13) {
                                      if (minutes > 30) newMinutes = 0
                                    } else if (newHours === 17) {
                                      if (minutes > 30) newMinutes = 0
                                    } else if (newHours === 21) {
                                      newMinutes = 0
                                    }

                                    const timeValue = `${newHours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`
                                    const dateValue = customer?.fechaRetiro
                                      ? customer.fechaRetiro.split("T")[0]
                                      : new Date().toISOString().split("T")[0]

                                    // Validar que la fecha/hora no sea pasada
                                    const selectedDateTime = new Date(`${dateValue}T${timeValue}:00`)
                                    const now = new Date()

                                    if (selectedDateTime >= now) {
                                      setCustomer({
                                        ...customer,
                                        fechaRetiro: `${dateValue}T${timeValue}`,
                                      })
                                    }
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaRetiro ? customer.fechaRetiro.split("T")[1]?.substring(0, 2) : "08"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentTime = customer?.fechaRetiro?.split("T")[1]?.substring(0, 5) || "08:30"
                                    const [hours, minutes] = currentTime.split(":").map(Number)

                                    let newHours = hours - 1
                                    if (newHours < 8) newHours = 21
                                    else if (newHours === 16) newHours = 13

                                    let newMinutes = minutes
                                    if (newHours === 8) {
                                      newMinutes = 45
                                    } else if (newHours === 13) {
                                      if (minutes > 30) newMinutes = 30
                                    } else if (newHours === 17) {
                                      if (minutes > 30) newMinutes = 30
                                    } else if (newHours === 21) {
                                      newMinutes = 0
                                    }

                                    const timeValue = `${newHours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`
                                    const dateValue = customer?.fechaRetiro
                                      ? customer.fechaRetiro.split("T")[0]
                                      : new Date().toISOString().split("T")[0]

                                    // Validar que la fecha/hora no sea pasada
                                    const selectedDateTime = new Date(`${dateValue}T${timeValue}:00`)
                                    const now = new Date()

                                    if (selectedDateTime >= now) {
                                      setCustomer({
                                        ...customer,
                                        fechaRetiro: `${dateValue}T${timeValue}`,
                                      })
                                    }
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>

                              <span className="text-2xl font-bold text-muted-foreground self-center">:</span>

                              {/* Minute selector */}
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentTime = customer?.fechaRetiro?.split("T")[1]?.substring(0, 5) || "08:30"
                                    const [hours, minutes] = currentTime.split(":").map(Number)

                                    let allowedMinutes: number[] = []
                                    if (hours === 8) {
                                      allowedMinutes = [30, 45]
                                    } else if (hours === 13) {
                                      allowedMinutes = [0, 15, 30]
                                    } else if (hours === 17) {
                                      allowedMinutes = [0, 15, 30]
                                    } else if (hours === 21) {
                                      allowedMinutes = [0]
                                    } else {
                                      allowedMinutes = [0, 15, 30, 45]
                                    }

                                    const currentIndex = allowedMinutes.indexOf(minutes)
                                    const nextIndex = (currentIndex + 1) % allowedMinutes.length
                                    const newMinutes = allowedMinutes[nextIndex]

                                    const timeValue = `${hours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`
                                    const dateValue = customer?.fechaRetiro
                                      ? customer.fechaRetiro.split("T")[0]
                                      : new Date().toISOString().split("T")[0]

                                    // Validar que la fecha/hora no sea pasada
                                    const selectedDateTime = new Date(`${dateValue}T${timeValue}:00`)
                                    const now = new Date()

                                    if (selectedDateTime >= now) {
                                      setCustomer({
                                        ...customer,
                                        fechaRetiro: `${dateValue}T${timeValue}`,
                                      })
                                    }
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaRetiro ? customer.fechaRetiro.split("T")[1]?.substring(3, 5) : "30"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentTime = customer?.fechaRetiro?.split("T")[1]?.substring(0, 5) || "08:30"
                                    const [hours, minutes] = currentTime.split(":").map(Number)

                                    let allowedMinutes: number[] = []
                                    if (hours === 8) {
                                      allowedMinutes = [30, 45]
                                    } else if (hours === 13) {
                                      allowedMinutes = [0, 15, 30]
                                    } else if (hours === 17) {
                                      allowedMinutes = [0, 15, 30]
                                    } else if (hours === 21) {
                                      allowedMinutes = [0]
                                    } else {
                                      allowedMinutes = [0, 15, 30, 45]
                                    }

                                    const currentIndex = allowedMinutes.indexOf(minutes)
                                    const prevIndex = currentIndex === 0 ? allowedMinutes.length - 1 : currentIndex - 1
                                    const newMinutes = allowedMinutes[prevIndex]

                                    const timeValue = `${hours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`
                                    const dateValue = customer?.fechaRetiro
                                      ? customer.fechaRetiro.split("T")[0]
                                      : new Date().toISOString().split("T")[0]

                                    // Validar que la fecha/hora no sea pasada
                                    const selectedDateTime = new Date(`${dateValue}T${timeValue}:00`)
                                    const now = new Date()

                                    if (selectedDateTime >= now) {
                                      setCustomer({
                                        ...customer,
                                        fechaRetiro: `${dateValue}T${timeValue}`,
                                      })
                                    }
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>

                        
                      </div>
                    )}
                    {customer?.tipoEntrega === "envio" && (
                      <>
                        <div className="grid grid-cols-12 gap-3">
                          <div className="col-span-6">
                            <Label htmlFor="calle" className="text-sm font-medium">
                              Calle *
                            </Label>
                            <Input
                              id="calle"
                              value={customer?.calle || ""}
                              onChange={(e) => {
                                setCustomer({ ...customer, calle: e.target.value })
                                if (validationErrors.calle) {
                                  setValidationErrors((prev) => ({ ...prev, calle: "" }))
                                }
                              }}
                              placeholder="Nombre de la calle"
                              className={`mt-1 h-10 text-sm border-primary ${validationErrors.calle ? "border-red-500 bg-red-50" : ""}`}
                            />
                            {validationErrors.calle && (
                              <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                <span>⚠️</span> {validationErrors.calle}
                              </p>
                            )}
                          </div>
                          <div className="col-span-2">
                            <Label htmlFor="direccion" className="text-sm font-medium">
                              Número *
                            </Label>
                            <Input
                              id="direccion"
                              value={customer?.numero_calle || ""} // Usar numero_calle
                              onChange={(e) => {
                                setCustomer({ ...customer, numero_calle: e.target.value })
                                if (validationErrors.numero_calle) {
                                  setValidationErrors((prev) => ({ ...prev, numero_calle: "" }))
                                }
                              }}
                              placeholder="Número"
                              className={`mt-1 h-10 text-sm border-primary ${validationErrors.numero_calle ? "border-red-500 bg-red-50" : ""}`}
                            />
                            {validationErrors.numero_calle && (
                              <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                <span>⚠️</span> {validationErrors.numero_calle}
                              </p>
                            )}
                          </div>
                          <div className="col-span-2">
                            <Label htmlFor="piso" className="text-sm font-medium">
                              Piso
                            </Label>
                            <Input
                              id="piso"
                              type="text"
                              inputMode="numeric"
                              value={customer?.piso || ""}
                              onChange={(e) => {
                                const value = e.target.value.replace(/[^0-9]/g, "")
                                setCustomer({ ...customer, piso: value })
                              }}
                              placeholder="Piso"
                              className="mt-1 h-10 text-sm border-primary "
                            />
                          </div>
                          <div className="col-span-2">
                            <Label htmlFor="departamento" className="text-sm font-medium">
                              Depto
                            </Label>
                            <Input
                              id="departamento"
                              value={customer?.departamento || ""}
                              onChange={(e) => setCustomer({ ...customer, departamento: e.target.value })}
                              placeholder="Depto"
                              className="mt-1 h-10 text-sm border-primary "
                            />
                          </div>
                        </div>

                        <div>
                          <Label className="text-sm font-medium">Método de Pago *</Label>
                          <div
                            className={`flex gap-2 mt-2 ${validationErrors.metodoPago ? "ring-2 ring-red-500 rounded-lg p-1" : ""}`}
                          >
                            <Button
                              type="button"
                              variant={customer?.metodoPago === "efectivo" ? "default" : "outline"}
                              onClick={() => {
                                setCustomer({ ...customer, metodoPago: "efectivo" })
                                if (validationErrors.metodoPago) {
                                  setValidationErrors((prev) => ({ ...prev, metodoPago: "" }))
                                }
                              }}
                              className="flex-1 h-9 text-sm"
                            >
                              💵 Efectivo
                            </Button>
                            <Button
                              type="button"
                              variant={customer?.metodoPago === "tarjeta" ? "default" : "outline"}
                              onClick={() => {
                                setCustomer({ ...customer, metodoPago: "tarjeta" })
                                if (validationErrors.metodoPago) {
                                  setValidationErrors((prev) => ({ ...prev, metodoPago: "" }))
                                }
                              }}
                              className="flex-1 h-9 text-sm"
                            >
                              💳 Tarjeta
                            </Button>
                          </div>
                          {validationErrors.metodoPago && (
                            <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                              <span>⚠️</span> {validationErrors.metodoPago}
                            </p>
                          )}
                        </div>
                      </>
                    )}
                    <Button
                      onClick={handleCustomerSubmit}
                      size="lg"
                      className="w-full h-12 text-lg font-bold bg-primary hover:bg-primary/90 text-primary-foreground kiosk-button shadow-lg"
                    >
                      Continuar con el Pedido
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-6">
                <div className="mb-8 space-y-6">
                  <div className="flex items-center justify-between">
                    <h2 className="text-3xl font-bold text-foreground">Seleccionar Productos</h2>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleManualRefresh}
                      disabled={isRefreshing}
                      className="flex items-center gap-2 bg-transparent"
                    >
                      <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
                      {isRefreshing ? "Actualizando..." : "Actualizar"}
                    </Button>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="flex flex-wrap gap-2 flex-1">
                      {categorias.map((categoria) => (
                        <button
                          key={categoria}
                          onClick={() => setSelectedCategory(categoria)}
                          className={`rounded-xl font-semibold whitespace-nowrap transition-all duration-200 py-[0] px-2 ${
                            selectedCategory === categoria
                              ? "bg-primary text-primary-foreground shadow-lg scale-105"
                              : "bg-card text-foreground border-2 border-border hover:border-primary/50 hover:bg-card/80"
                          }`}
                        >
                          {categoria}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="relative mb-6">
                    <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-muted-foreground h-6 w-6" />
                    <Input
                      type="text"
                      placeholder="Buscar por ID o nombre..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-12 pr-4 py-4 text-lg border-2 border-border rounded-xl focus:border-primary focus:outline-none bg-background"
                    />
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {filteredProducts.map((produto) => (
                      <Card
                        key={produto.id_produto}
                        className="cursor-pointer hover:shadow-xl transition-all duration-200 hover:-translate-y-1 bg-card border-2 border-border hover:border-primary/30 kiosk-button leading-4"
                        onClick={() => addToCart(produto)}
                      >
                        <CardContent className="p-6 flex h-full text-center flex-col px-[0] py-[0]">
                          <div className="w-full h-24 bg-gradient-to-br from-primary/10 to-secondary/10 rounded-xl mb-4 flex items-center justify-center">
                            <span className="text-4xl" role="img" aria-label={produto.nome}>
                              {getProductEmoji(produto)}
                            </span>
                          </div>

                          <h3 className="font-bold text-lg mb-2 text-foreground text-balance leading-tight">
                            {produto.nome}
                          </h3>

                          <div className="mt-auto">
                            {produto.precio_unitario && Number(produto.precio_unitario) > 0 ? (
                              <div className="text-2xl font-bold text-primary">
                                ${formatPrice(produto.precio_unitario)}
                              </div>
                            ) : (
                              <div className="text-lg font-semibold text-muted-foreground">Precio a consultar</div>
                            )}
                            <div className="text-sm text-muted-foreground">
                              por{" "}
                              {produto.tipo_precio === "peso"
                                ? "kg"
                                : produto.tipo_precio === "unidad"
                                  ? "u"
                                  : "porción"}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {!showCustomerForm && (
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
          )}
        </div>
      </div>
      {/* </CHANGE> Agregando el Dialog component que faltaba para mostrar el diálogo de producto */}
      <ProductDialog
        isOpen={showProductDialog}
        onClose={() => setShowProductDialog(false)}
        product={
          selectedProduct
            ? {
                id: selectedProduct.id_produto,
                name: selectedProduct.nome,
                price: Number(selectedProduct.precio_unitario || 0),
                unit:
                  selectedProduct.tipo_precio === "peso"
                    ? "kg"
                    : selectedProduct.tipo_precio === "unidad"
                      ? "u"
                      : "porción",
                type:
                  selectedProduct.tipo_precio === "peso"
                    ? "weight"
                    : selectedProduct.tipo_precio === "unidad"
                      ? "unit"
                      : "portion",
                permite_venta_por_unidad: selectedProduct.permite_venta_por_unidad,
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
          editingCartItemIndex !== null && cart[editingCartItemIndex]
            ? cart[editingCartItemIndex].quantidade || cart[editingCartItemIndex].cantidad || 1
            : 1
        }
        initialObservations={
          editingCartItemIndex !== null && cart[editingCartItemIndex]
            ? cart[editingCartItemIndex].observaciones || ""
            : ""
        }
        initialSaleUnit={
          editingCartItemIndex !== null && cart[editingCartItemIndex] ? cart[editingCartItemIndex].saleUnit : "kg"
        }
        onConfirm={handleProductDialogConfirm}
      />

      <OrderSuccessDialog
        open={showSuccessDialog && lastOrderId !== null}
        onOpenChange={setShowSuccessDialog}
        orderId={lastOrderId || 0}
        onNewOrder={handleNewOrder}
        onPrintTicket={handlePrintTicket}
        onLogout={onLogout}
      />

      {scannerDialog}
      {/* </CHANGE> */}
    </div>
  )
}
