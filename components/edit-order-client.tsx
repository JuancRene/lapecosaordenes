"use client"

import { useEffect, useRef, useState } from "react"
import { isPlaceholderPhone, phoneLabel, serviceDateError } from "@/lib/order-ids"
import { MissingPhoneDialog } from "@/components/missing-phone-dialog"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ProductDialog } from "@/components/ui/product-dialog"
import { CustomerSearch, type CustomerSearchResult } from "@/components/customer-search"
import { asClientTextTrimmed, formatClientFullName, formatClientLabel } from "@/lib/client-fields"
import { ArrowLeft, Trash2, Search, ShoppingCart, Edit2, ChevronUp, ChevronDown } from "lucide-react"
import { OrderHistoryButton } from "@/components/order-history-button"
import type { Produto } from "@/lib/database"
import { formatPrice } from "@/lib/utils"
import { displayKg, isUnweighedKg } from "@/lib/kg-weight"

interface OrderItem {
  id_detalle?: number
  produto: Produto
  cantidad?: number // Used for unit-based sales or as weight in kg
  quantidade?: number // Alias for cantidad
  observaciones?: string
  peso?: number // Weight in kg
  unit?: string // Display unit (kg or u)
  saleUnit?: "kg" | "unidad" | "porcion"
  scannedPrice?: number
  precio?: number | null
  peso_real?: number // Real weight in kg
  unidad_venta?: string
  subtotal?: number | null
  isPricePending?: boolean // Flag for prices to be determined when weighed
  vendido_por_unidad?: boolean // true = sold by unit, false = sold by kg
}

interface OrderData {
  id_pedido: number
  id_cliente?: number
  nome_cliente: string
  apellido_cliente?: string // Added
  telefone_cliente: string
  calle?: string
  numero_calle?: string
  piso_cliente?: string
  departamento_cliente?: string
  tipo_pedido: "retiro" | "envio"
  data_retirada?: string
  metodo_pagamento?: string
  observacoes?: string
  tomado_por_telefono?: boolean
  // </CHANGE>
  estado: string
  version?: string
  total: number
  vendedor_numero: string
  custo_envio?: number
  id_empregado: number | null
  id_empregado_editor?: number | null
}

interface EditOrderClientProps {
  orderId: number
  employeeId?: string | null
  employeeName?: string | null
}

const createLocalDate = (dateString: string): Date => {
  const [datePart, timePart] = dateString.split("T")
  const [year, month, day] = datePart.split("-").map(Number)
  const [hours, minutes] = (timePart || "00:00").split(":").map(Number)
  return new Date(year, month - 1, day, hours, minutes)
}

const formatLocalDate = (date: Date): string => {
  const year = date.getFullYear()
  const month = (date.getMonth() + 1).toString().padStart(2, "0")
  const day = date.getDate().toString().padStart(2, "0")
  const hours = date.getHours().toString().padStart(2, "0")
  const minutes = date.getMinutes().toString().padStart(2, "0")
  return `${year}-${month}-${day}T${hours}:${minutes}`
}

function addressFromCustomer(customer: CustomerSearchResult) {
  const calle = asClientTextTrimmed(customer.calle)
  const numero = asClientTextTrimmed(customer.numero_calle)
  const piso = asClientTextTrimmed(customer.piso)
  const departamento = asClientTextTrimmed(customer.departamento)
  if (calle) return { calle, numero_calle: numero, piso, departamento }

  const direccion = asClientTextTrimmed(customer.direccion)
  const match = direccion.match(/^(.*\D)\s+(\d+)\s*$/)
  if (match) {
    return { calle: match[1].trim(), numero_calle: numero || match[2], piso, departamento }
  }
  return { calle: direccion, numero_calle: numero, piso, departamento }
}

function SelectedCustomerNotice({ orderData }: { orderData: OrderData }) {
  const displayName = formatClientLabel(orderData.nome_cliente, orderData.apellido_cliente)
  const address = [orderData.calle, orderData.numero_calle, orderData.piso_cliente, orderData.departamento_cliente]
    .filter(Boolean)
    .join(" ")

  return (
    <div className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm" role="status">
      <p className="font-semibold">Cliente seleccionado: {displayName}</p>
      <p className="text-muted-foreground">{phoneLabel(orderData.telefone_cliente)}</p>
      {address ? <p className="text-muted-foreground">{address}</p> : null}
      <p className="mt-1">
        Al guardar, el pedido queda asociado a este cliente. Los datos del cliente anterior no se modifican.
      </p>
    </div>
  )
}

export function EditOrderClient({
  orderId,
  employeeId: initialEmployeeId,
  employeeName: initialEmployeeName,
}: EditOrderClientProps) {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [orderData, setOrderData] = useState<OrderData | null>(null)
  const [items, setItems] = useState<OrderItem[]>([])
  const [products, setProducts] = useState<Produto[]>([])
  const [employeeId, setEmployeeId] = useState<number | null>(
    initialEmployeeId ? Number.parseInt(initialEmployeeId) : null,
  )
  const [employeeName, setEmployeeName] = useState(initialEmployeeName || "")
  const [productSearch, setProductSearch] = useState("")
  const [deliveryCost, setDeliveryCost] = useState(0)
  const [selectedCategory, setSelectedCategory] = useState("Todos")
  const [selectedProduct, setSelectedProduct] = useState<Produto | null>(null)
  const [showProductDialog, setShowProductDialog] = useState(false)
  const [editingItemIndex, setEditingItemIndex] = useState<number | null>(null)
  const [activeTab, setActiveTab] = useState("cliente")
  const [showMissingPhoneDialog, setShowMissingPhoneDialog] = useState(false)
  const allowMissingPhoneRef = useRef(false)
  const [initialCustomerId, setInitialCustomerId] = useState<number | null>(null)

  console.log(
    "[v0] EditOrderClient props received: initialEmployeeId=",
    initialEmployeeId,
    "initialEmployeeName=",
    initialEmployeeName,
  )

  useEffect(() => {
    const loadData = async () => {
      try {
        console.log("[v0] Loading order data for orderId:", orderId)

        let empId = initialEmployeeId ? Number.parseInt(initialEmployeeId) : null
        let empName = initialEmployeeName || ""

        // If not provided in URL, fall back to sessionStorage
        if (!empId) {
          const storedEmpId = sessionStorage.getItem("employeeId")
          if (storedEmpId) {
            empId = Number.parseInt(storedEmpId)
            setEmployeeId(empId)
            console.log("[v0] Set employeeId from sessionStorage to:", empId)
          }
        } else {
          setEmployeeId(empId)
          console.log("[v0] Set employeeId from URL to:", empId)
        }

        if (!empName) {
          const storedEmpName = sessionStorage.getItem("employeeName")
          if (storedEmpName) {
            empName = storedEmpName
            setEmployeeName(empName)
            console.log("[v0] Set employeeName from sessionStorage to:", empName)
          }
        } else {
          setEmployeeName(empName)
          console.log("[v0] Set employeeName from URL to:", empName)
        }

        if (!empId) {
          console.error("[v0] No employeeId found in URL parameters or sessionStorage!")
        }
        if (!empName) {
          console.error("[v0] No employeeName found in URL parameters or sessionStorage!")
        }

        // Load order
        const orderRes = await fetch(`/api/orders/${orderId}`)
        const orderJson = await orderRes.json()

        if (orderJson.order && orderJson.details) {
          const order = orderJson.order

          const parsedCost =
            order.costo_envio == null || order.costo_envio === "" ? null : Number(order.costo_envio)
          let costoEnvio = Number.isFinite(parsedCost) ? Number(parsedCost) : 0
          if (order.tipo_pedido === "envio" && parsedCost == null) {
            try {
              const settingsRes = await fetch("/api/admin/settings")
              const settings = await settingsRes.json()
              const deliverySetting = Array.isArray(settings)
                ? settings.find((setting: { clave?: string; valor?: string }) => setting.clave === "costo_envio")
                : null
              if (deliverySetting?.valor != null) costoEnvio = Number(deliverySetting.valor) || 0
            } catch (err) {
              console.error("[v0] Error loading delivery cost:", err)
            }
          }

          console.log("[v0] Final delivery cost:", costoEnvio)
          setDeliveryCost(costoEnvio)

          let calleValue = ""
          let numeroCalleValue = ""
          let pisoCliente = order.piso_cliente || order.piso || ""
          let departamentoCliente = order.departamento_cliente || order.departamento || ""

          if (order.calle || order.cliente_calle) {
            calleValue = order.calle || order.cliente_calle
          }
          if (order.numero_calle || order.cliente_numero_calle) {
            numeroCalleValue = order.numero_calle || order.cliente_numero_calle
          }

          if (!calleValue || !numeroCalleValue) {
            try {
              let customerJson = []

              console.log("[v0] Attempting to load customer...")
              console.log("[v0] Order telefono_cliente:", order.telefono_cliente)
              console.log("[v0] Order nombre_cliente:", order.nombre_cliente)
              console.log("[v0] Order apellido_cliente:", order.apellido_cliente)

              // Sin teléfono (vacío o solo ceros): buscar por nombre + apellido, no por la ficha compartida.
              if (isPlaceholderPhone(order.telefono_cliente || "")) {
                const fullName = formatClientFullName(order.nombre_cliente, order.apellido_cliente)
                if (fullName) {
                  const customerRes = await fetch(`/api/customers/search?q=${encodeURIComponent(fullName)}&type=name`)
                  customerJson = await customerRes.json()
                }
              } else {
                const customerRes = await fetch(
                  `/api/customers/search?q=${encodeURIComponent(order.telefono_cliente)}&type=phone&exact=1`,
                )
                customerJson = await customerRes.json()
              }

              if (Array.isArray(customerJson) && customerJson.length === 1) {
                const customer = customerJson[0]
                console.log("[v0] Selected customer:", customer)

                // Use customer's address fields only if order doesn't have them
                if (!calleValue && customer.calle) {
                  calleValue = customer.calle
                }
                if (!numeroCalleValue && customer.numero_calle) {
                  numeroCalleValue = customer.numero_calle
                }

                console.log("[v0] Loaded customer data:", customer)

                // Use customer's piso/departamento if order doesn't have them
                if (!pisoCliente && customer.piso) {
                  pisoCliente = customer.piso
                }
                if (!departamentoCliente && customer.departamento) {
                  departamentoCliente = customer.departamento
                }
              } else {
                console.log("[v0] No customer found in search results")
              }
            } catch (err) {
              console.error("[v0] Error loading customer data:", err)
            }
          }

          console.log("[v0] Final calleValue:", calleValue)
          console.log("[v0] Final numeroCalleValue:", numeroCalleValue)

          const loadedCustomerId = Number(order.id_cliente)
          const normalizedCustomerId =
            order.id_cliente == null ||
            order.id_cliente === "" ||
            !Number.isSafeInteger(loadedCustomerId) ||
            loadedCustomerId <= 0
              ? undefined
              : loadedCustomerId

          const orderData = {
            id_pedido: order.id_pedido,
            id_cliente: normalizedCustomerId,
            nome_cliente: order.nombre_cliente || "",
            apellido_cliente: order.apellido_cliente || "", // Added
            telefone_cliente: order.telefono_cliente || "",
            calle: calleValue,
            numero_calle: numeroCalleValue,
            piso_cliente: pisoCliente,
            departamento_cliente: departamentoCliente,
            tipo_pedido: order.tipo_pedido || "retiro",
            data_retirada: order.fecha_retiro || order.fecha_envio || "",
            metodo_pagamento: order.metodo_pago || "efectivo",
            observacoes: order.observacoes || "",
            tomado_por_telefono: order.tomado_por_telefono || false,
            // </CHANGE>
            estado: order.estado,
            version: order.version == null ? "" : String(order.version),
            total: Number.parseFloat(order.total) || 0,
            vendedor_numero: String(order.vendedor_numero ?? ""),
            custo_envio: costoEnvio,
            id_empregado: order.id_empleado == null ? null : Number(order.id_empleado),
            id_empregado_editor: order.id_empleado_editor == null ? null : Number(order.id_empleado_editor),
          }

          console.log("[v0] Loaded order data:", orderData)
          setInitialCustomerId(normalizedCustomerId ?? null)
          setOrderData(orderData)

          // Load products
          const productsRes = await fetch("/api/products")
          const productsJson = await productsRes.json()
          setProducts(productsJson)
          const productsMap = new Map<number, Produto>(
            productsJson.map((p: Produto): [number, Produto] => [p.id_produto, p]),
          )

          const loadedItems: OrderItem[] = orderJson.details
            .filter((d: any) => d.id_producto !== 999) // Exclude delivery cost item
            .map((d: any) => {
              const product = productsMap.get(d.id_producto) ?? {
                id_produto: d.id_producto,
                nome: d.producto_nombre || `Producto ${d.id_producto}`,
                precio_unitario: String(d.precio ?? d.precio_unitario ?? 0),
                tipo_precio: d.tipo_precio || d.producto_tipo_precio || "unidad",
                categoria: d.categoria || "",
                activo: false,
                fecha_creacion: d.fecha_creacion || "",
                permite_venta_por_unidad: d.permite_venta_por_unidad,
              }
              console.log("[v0] Processing detail:", d, "Product:", product)

              const cantidad = d.cantidad != null ? Number.parseFloat(d.cantidad) : undefined
              const precio =
                d.precio != null && d.precio !== "" && d.precio !== "pendiente" && d.precio !== "Pendiente"
                  ? Number.parseFloat(d.precio)
                  : undefined

              const vendidoPorUnidad = d.vendido_por_unidad === true || d.unidad_venta === "unidad"
              const pesoReal = d.peso_real != null && d.peso_real !== "" ? Number.parseFloat(d.peso_real) : undefined
              const tipoPrecio = product.tipo_precio || "unidad"
              const unweighedKg = isUnweighedKg({
                unidad_venta: d.unidad_venta,
                vendido_por_unidad: vendidoPorUnidad,
                peso_real: d.peso_real,
                cantidad: d.cantidad,
              })

              // SIMPLE RULE: If `unidad_venta` is "unidad", NEVER show as pending.
              // Also, if price is explicitly null or the product is sold by weight and not yet weighed.
              const isPricePending =
                d.unidad_venta === "unidad"
                  ? false // If sold by unit, it's never pending
                  : d.precio === "pendiente" ||
                    d.precio === "Pendiente" ||
                    d.precio === null || // Explicitly treat null price as pending if not unit sale
                    unweighedKg ||
                    (tipoPrecio === "peso" && vendidoPorUnidad && !pesoReal) // Original condition for sold by unit and not weighed

              // Determine saleUnit
              let saleUnit: "kg" | "unidad" | "porcion" = "unidad"

              if (tipoPrecio === "porcion") {
                saleUnit = "porcion"
              } else if (tipoPrecio === "peso" || tipoPrecio === "kilo") {
                if (vendidoPorUnidad) {
                  saleUnit = "unidad"
                } else {
                  saleUnit = "kg"
                }
              } else {
                saleUnit = "unidad"
              }

              const storedSubtotal = d.subtotal != null && d.subtotal !== "" ? Number(d.subtotal) : null
              const isWeight = tipoPrecio === "peso" || tipoPrecio === "kilo"
              let subtotal: number | null = null
              if (unweighedKg || (vendidoPorUnidad && isWeight && pesoReal == null)) {
                subtotal = null
              } else if (storedSubtotal != null && Number.isFinite(storedSubtotal)) {
                subtotal = storedSubtotal
              } else if (vendidoPorUnidad && isWeight && pesoReal != null && precio != null) {
                subtotal = pesoReal * precio
              } else if (precio != null && cantidad != null && !Number.isNaN(cantidad) && !Number.isNaN(precio)) {
                subtotal = cantidad * precio
              }

              const item: OrderItem = {
                id_detalle: d.id_detalle,
                produto: product,
                cantidad: saleUnit === "kg" ? cantidad : undefined,
                quantidade: saleUnit === "unidad" || saleUnit === "porcion" ? cantidad : undefined,
                observaciones: d.observaciones || "",
                peso: saleUnit === "kg" ? cantidad : undefined,
                peso_real: pesoReal,
                unit: saleUnit === "kg" ? "kg" : "u",
                saleUnit: saleUnit,
                precio: precio,
                unidad_venta: d.unidad_venta,
                subtotal: subtotal,
                isPricePending: isPricePending,
                vendido_por_unidad: vendidoPorUnidad,
              }

              console.log("[v0] Created item:", item)
              return item
            })
            .filter((item: OrderItem | null) => item !== null)

          setItems(loadedItems)
        }
      } catch (error) {
        console.error("[v0] Error loading data:", error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [orderId])

  const updateOrderField = (field: keyof OrderData, value: any) => {
    if (!orderData) return
    setOrderData({ ...orderData, [field]: value })
  }

  const handleSelectCustomer = (customer: CustomerSearchResult) => {
    const address = addressFromCustomer(customer)
    setOrderData((current) =>
      current
        ? {
            ...current,
            id_cliente: customer.id,
            nome_cliente: customer.nombre || "",
            apellido_cliente: customer.apellido || "",
            telefone_cliente: customer.telefono || "",
            calle: address.calle,
            numero_calle: address.numero_calle,
            piso_cliente: address.piso,
            departamento_cliente: address.departamento,
          }
        : current,
    )
  }

  const adjustPickupDate = (part: "day" | "month" | "year", amount: number) => {
    const currentDate = orderData?.data_retirada ? createLocalDate(orderData.data_retirada) : new Date()
    const nextDate = new Date(currentDate)

    if (part === "day") nextDate.setDate(nextDate.getDate() + amount)
    if (part === "month") nextDate.setMonth(nextDate.getMonth() + amount)
    if (part === "year") nextDate.setFullYear(nextDate.getFullYear() + amount)

    const today = new Date()
    today.setHours(0, 0, 0, 0)
    if (nextDate < today) return

    const dateValue = formatLocalDate(nextDate).split("T")[0]
    const timeValue = orderData?.data_retirada?.split("T")[1]?.substring(0, 5) || "08:30"
    updateOrderField("data_retirada", `${dateValue}T${timeValue}`)
  }

  const handleTipoPedidoChange = (newTipo: "retiro" | "envio") => {
    if (!orderData) return

    const updates: Partial<OrderData> = {
      tipo_pedido: newTipo,
    }

    // Reset fields based on type
    if (newTipo === "retiro") {
      updates.custo_envio = 0
      setDeliveryCost(0)
      // Clear address fields for retiro
      updates.calle = ""
      updates.numero_calle = ""
      updates.piso_cliente = ""
      updates.departamento_cliente = ""
      updates.metodo_pagamento = undefined
    } else if (deliveryCost === 0 && (orderData.custo_envio == null || orderData.custo_envio === 0) && orderData.tipo_pedido !== "envio") {
      void fetch("/api/admin/settings")
        .then((response) => response.json())
        .then((settings) => {
          const deliverySetting = Array.isArray(settings)
            ? settings.find((setting: { clave?: string; valor?: string }) => setting.clave === "costo_envio")
            : null
          const nextCost = deliverySetting?.valor != null ? Number(deliverySetting.valor) || 0 : deliveryCost
          setDeliveryCost(nextCost)
          setOrderData((current) => (current ? { ...current, custo_envio: nextCost } : current))
        })
        .catch((error) => console.error("[v0] Error loading default delivery cost:", error))
    }

    setOrderData({ ...orderData, ...updates })
  }

  const openProductDialog = (productId: number) => {
    const product = products.find((p) => p.id_produto === productId)
    if (!product) return

    console.log("[v0] Opening dialog for product:", product.nome)
    setSelectedProduct(product)
    setEditingItemIndex(null)
    setShowProductDialog(true)
  }

  const handleProductDialogConfirm = (
    quantity: number,
    observations: string,
    customPrice?: number,
    saleUnit?: "kg" | "unidad",
  ) => {
    if (!selectedProduct) return

    const effectivePrice = customPrice !== undefined ? customPrice : Number(selectedProduct.precio_unitario) || 0
    const isWeightProduct = selectedProduct.tipo_precio === "peso" || selectedProduct.tipo_precio === "kilo"
    const isPortionProduct = selectedProduct.tipo_precio === "porcion"

    let finalSaleUnit: "kg" | "unidad" | "porcion" = "unidad"

    if (isPortionProduct) {
      finalSaleUnit = "porcion"
    } else if (isWeightProduct) {
      // Use the provided saleUnit, whether editing or adding new
      finalSaleUnit = saleUnit || "kg"
    } else {
      finalSaleUnit = "unidad"
    }

    console.log("[v0] finalSaleUnit determined:", finalSaleUnit, "isEditing:", editingItemIndex !== null)

    if (editingItemIndex !== null) {
      // Update existing item
      const newItems = [...items]
      const existingItem = newItems[editingItemIndex]

      const updatedItem: OrderItem = {
        ...existingItem,
        observaciones: observations,
        produto: {
          ...existingItem.produto,
          precio_unitario: effectivePrice.toString(),
        },
        precio: effectivePrice,
        saleUnit: finalSaleUnit,
        vendido_por_unidad: finalSaleUnit === "unidad",
      }

      if (finalSaleUnit === "kg") {
        updatedItem.peso_real = quantity
        updatedItem.peso = quantity
        updatedItem.cantidad = quantity
        updatedItem.unit = "kg"
        updatedItem.unidad_venta = "kg"
        updatedItem.quantidade = undefined
        updatedItem.isPricePending = false
        updatedItem.subtotal = quantity * effectivePrice
      } else if (finalSaleUnit === "unidad") {
        updatedItem.quantidade = quantity
        updatedItem.cantidad = quantity
        updatedItem.unit = "u"
        updatedItem.unidad_venta = "unidad"
        updatedItem.peso = undefined
        updatedItem.peso_real = undefined

        if (isWeightProduct && !updatedItem.peso_real) {
          updatedItem.isPricePending = true
          updatedItem.subtotal = null
        } else {
          updatedItem.isPricePending = false
          updatedItem.subtotal = quantity * effectivePrice
        }
      } else if (finalSaleUnit === "porcion") {
        updatedItem.quantidade = quantity
        updatedItem.cantidad = quantity
        updatedItem.unit = "u"
        updatedItem.saleUnit = "porcion"
        updatedItem.unidad_venta = "porcion"
        updatedItem.peso_real = undefined
        updatedItem.peso = undefined
        updatedItem.isPricePending = false
        updatedItem.subtotal = quantity * effectivePrice
      }

      console.log("[v0] Updated item:", updatedItem)
      newItems[editingItemIndex] = updatedItem
      setItems(newItems)
    } else {
      // Add new item
      const newItem: OrderItem = {
        produto: {
          ...selectedProduct,
          precio_unitario: effectivePrice.toString(),
        },
        observaciones: observations,
        precio: effectivePrice,
        vendido_por_unidad: finalSaleUnit === "unidad",
      }

      if (isWeightProduct) {
        if (finalSaleUnit === "unidad") {
          newItem.quantidade = quantity
          newItem.cantidad = quantity
          newItem.unit = "u"
          newItem.saleUnit = "unidad"
          newItem.unidad_venta = "unidad"
          newItem.peso_real = undefined
          newItem.peso = undefined
          newItem.isPricePending = true
          newItem.subtotal = null
        } else {
          newItem.peso_real = quantity
          newItem.peso = quantity
          newItem.cantidad = quantity
          newItem.unit = "kg"
          newItem.saleUnit = "kg"
          newItem.unidad_venta = "kg"
          newItem.quantidade = undefined
          newItem.isPricePending = false // Price is determined by kg * rate
          newItem.subtotal = quantity * effectivePrice
        }
      } else if (isPortionProduct) {
        newItem.quantidade = quantity
        newItem.cantidad = quantity
        newItem.saleUnit = "porcion"
        newItem.unidad_venta = "porcion"
        newItem.peso_real = undefined
        newItem.peso = undefined
        newItem.unit = "u"
        newItem.isPricePending = false
        newItem.subtotal = quantity * effectivePrice
      } else {
        newItem.quantidade = quantity
        newItem.cantidad = quantity
        newItem.saleUnit = "unidad"
        newItem.unidad_venta = "unidad"
        newItem.peso_real = undefined
        newItem.peso = undefined
        newItem.unit = "u"
        newItem.isPricePending = false
        newItem.subtotal = quantity * effectivePrice
      }

      setItems((prevItems) => [...prevItems, newItem])
    }

    setShowProductDialog(false)
    setEditingItemIndex(null)
  }

  const editItemFromCart = (index: number) => {
    const item = items[index]
    console.log("[v0] Editing item from cart:", item)
    setSelectedProduct({
      ...item.produto,
      precio_unitario: item.precio != null ? String(item.precio) : item.produto.precio_unitario,
    })
    setEditingItemIndex(index)
    setShowProductDialog(true)
  }

  const updateItem = (index: number, field: keyof OrderItem, value: any) => {
    const newItems = [...items]
    const item = newItems[index]

    // Update the field
    newItems[index] = { ...item, [field]: value }

    // Special handling for saleUnit change
    if (field === "saleUnit") {
      const newSaleUnit = value as "kg" | "unidad" | "porcion"
      const isWeightProduct = item.produto.tipo_precio === "peso" || item.produto.tipo_precio === "kilo"

      if (newSaleUnit === "kg") {
        newItems[index].unit = "kg"
        newItems[index].quantidade = undefined
        newItems[index].cantidad = item.peso_real || item.cantidad || item.quantidade || 1 // Default to 1 if no value
        newItems[index].peso = item.peso_real || item.cantidad || item.quantidade || 1
        newItems[index].peso_real = item.peso_real || item.cantidad || item.quantidade || 1
        newItems[index].unidad_venta = "kg"
        newItems[index].vendido_por_unidad = false // If selling by kg, it's not sold by unit
        newItems[index].isPricePending = false // kg sales with a price should not be pending
      } else {
        newItems[index].unit = "u"
        newItems[index].quantidade = item.quantidade || item.cantidad || 1 // Default to 1 if no value
        newItems[index].cantidad = item.quantidade || item.cantidad || 1
        newItems[index].peso = undefined
        newItems[index].peso_real = undefined
        newItems[index].unidad_venta = newSaleUnit
        newItems[index].vendido_por_unidad = newSaleUnit === "unidad" || newSaleUnit === "porcion" // If selling by unit or portion, it is sold by unit

        if (isWeightProduct && newSaleUnit === "unidad" && !item.peso_real) {
          newItems[index].isPricePending = true
          newItems[index].subtotal = null
        } else {
          newItems[index].isPricePending = false // Ensure this is false if not pending
        }
      }
    }

    // Recalculate subtotal based on saleUnit
    const updatedItem = newItems[index]

    if (updatedItem.isPricePending) {
      updatedItem.subtotal = null
    } else if (updatedItem.saleUnit === "kg") {
      // For kg sales, use peso_real or cantidad
      const weight = updatedItem.peso_real || updatedItem.cantidad || updatedItem.peso
      const price = updatedItem.precio
      if (weight != null && price != null && !isNaN(weight) && !isNaN(price)) {
        updatedItem.subtotal = weight * price
      } else {
        updatedItem.subtotal = null
      }
    } else {
      // For unit/porcion sales, use quantidade
      const quantity = updatedItem.quantidade || updatedItem.cantidad
      const price = updatedItem.precio
      if (quantity != null && price != null && !isNaN(quantity) && !isNaN(price)) {
        updatedItem.subtotal = quantity * price
      } else {
        updatedItem.subtotal = null
      }
    }

    setItems(newItems)
  }

  const updateItemQuantity = (index: number, value: string) => {
    const newItems = [...items]
    const item = newItems[index]
    const numValue = value === "" ? 0 : Number.parseFloat(value) // Allow setting to 0

    if (isNaN(numValue)) return // Prevent NaN

    if (item.saleUnit === "kg") {
      newItems[index] = {
        ...item,
        cantidad: numValue,
        peso: numValue,
        peso_real: numValue,
      }
    } else {
      newItems[index] = {
        ...item,
        quantidade: numValue,
        cantidad: numValue,
      }
    }

    // Recalculate subtotal
    const updatedItem = newItems[index]
    if (!updatedItem.isPricePending && updatedItem.precio != null && numValue != null) {
      updatedItem.subtotal = numValue * updatedItem.precio
    } else {
      updatedItem.subtotal = null
    }

    setItems(newItems)
  }

  const updateItemPrice = (index: number, value: string) => {
    const newItems = [...items]
    const item = newItems[index]

    const lowerValue = value.toLowerCase().trim()

    // Check if user is typing "pend" or "pendiente"
    if (lowerValue === "pend" || lowerValue === "pendiente" || lowerValue === "p") {
      newItems[index] = {
        ...item,
        precio: undefined,
        isPricePending: true,
        subtotal: null,
      }
    } else if (value === "") {
      // Empty field - clear price but don't mark as pending
      newItems[index] = {
        ...item,
        precio: undefined,
        isPricePending: false,
        subtotal: null,
      }
    } else {
      // Try to parse as number
      const numValue = Number.parseFloat(value)
      if (!isNaN(numValue)) {
        newItems[index] = {
          ...item,
          precio: numValue,
          isPricePending: false, // Explicitly set to false when price is set
        }

        // Recalculate subtotal
        const quantity =
          item.saleUnit === "kg" ? item.peso_real || item.cantidad || item.peso : item.quantidade || item.cantidad

        if (quantity != null && !isNaN(quantity)) {
          newItems[index].subtotal = quantity * numValue
        } else {
          newItems[index].subtotal = null // If quantity is not available, subtotal should be null
        }
      }
    }

    setItems(newItems)
  }

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index))
  }

  const calculateTotal = () => {
    // Check if any item has a pending price or is a kg product without final weight
    const hasPendingPrice = items.some((item) => {
      // If explicitly marked as pending
      if (item.isPricePending) return true

      // If price is null
      if (item.precio == null) return true

      // If subtotal is null
      if (item.subtotal == null) return true

      // If it's a kg product without a real weight yet (null, empty or <= 0)
      if (item.saleUnit === "kg" && isUnweighedKg({ ...item, unidad_venta: item.unidad_venta || "kg" })) return true

      if (item.saleUnit === "unidad" && item.produto.tipo_precio === "peso" && item.peso_real == null) return true

      return false
    })

    if (hasPendingPrice) {
      console.log("[v0] calculateTotal: Has pending prices, returning null")
      return null // Return null to display "Pendiente"
    }

    const itemsTotal = items.reduce((sum, item) => {
      // For kg sales
      if (item.saleUnit === "kg") {
        const weight = item.peso_real || item.cantidad || item.peso || 0
        const price = item.precio || 0
        return sum + weight * price
      }

      if (item.saleUnit === "unidad" && (item.produto.tipo_precio === "peso" || item.produto.tipo_precio === "kilo")) {
        if (item.peso_real == null) return sum
        return sum + item.peso_real * (item.precio || 0)
      }
      const quantity = item.quantidade || item.cantidad || 0
      const price = item.precio || 0
      return sum + quantity * price
    }, 0)

    // Add delivery cost if it's an envio order
    const envio = orderData?.tipo_pedido === "envio" ? deliveryCost : 0

    return itemsTotal + envio
  }

  const focusPhoneInput = () => {
    setActiveTab("cliente")
    window.setTimeout(() => {
      const field = document.getElementById("telefono")
      if (field instanceof HTMLInputElement) {
        field.focus()
        field.select()
      }
    }, 120)
  }

  const handleSave = async () => {
    const allowMissingPhone = allowMissingPhoneRef.current
    allowMissingPhoneRef.current = false
    if (savingRef.current) return
    savingRef.current = true
    setSaving(true)
    const currentEmployeeId =
      typeof employeeId === "string"
        ? Number.parseInt(employeeId)
        : employeeId ?? Number.parseInt(sessionStorage.getItem("employeeId") || "NaN")
    const currentEmployeeName = employeeName || sessionStorage.getItem("employeeName") || ""

    console.log(
      "[v0] handleSave called - orderData:",
      !!orderData,
      "employeeId type:",
      typeof currentEmployeeId,
      "employeeId value:",
      currentEmployeeId,
      "employeeName:",
      currentEmployeeName,
    )
    console.log("[v0] Items count:", items.length)
    console.log("[v0] State employeeId:", employeeId, "State employeeName:", employeeName)

    if (!orderData || !Number.isSafeInteger(currentEmployeeId) || currentEmployeeId < 0) {
      savingRef.current = false
      setSaving(false)
      console.error("[v0] Save failed: Missing orderData or valid employeeId")
      console.error("[v0] orderData exists:", !!orderData)
      console.error("[v0] currentEmployeeId:", currentEmployeeId)
      console.error("[v0] sessionStorage employeeId:", sessionStorage.getItem("employeeId"))
      alert("No se pudo identificar al empleado desde el PIN. Volvé a abrir el pedido e ingresá el PIN nuevamente.")
      return
    }

    if (items.length === 0) {
      console.log("[v0] Save failed: No items")
      alert("Debe agregar al menos un producto")
      savingRef.current = false
      setSaving(false)
      return
    }

    if (!orderData.apellido_cliente?.trim()) {
      console.log("[v0] Save failed: Missing customer surname")
      alert("Debe completar el apellido del cliente")
      savingRef.current = false
      setSaving(false)
      return
    }

    const sinTelefono = isPlaceholderPhone(orderData.telefone_cliente || "")
    if (sinTelefono && !allowMissingPhone) {
      savingRef.current = false
      setSaving(false)
      setShowMissingPhoneDialog(true)
      return
    }
    const telefonoPedido = sinTelefono ? "" : asClientTextTrimmed(orderData.telefone_cliente)

    const sellerNumber = String(orderData.vendedor_numero ?? "").trim()
    if (!/^\d+$/.test(sellerNumber) || !Number.isSafeInteger(Number(sellerNumber))) {
      alert("El número de vendedor debe ser un entero igual o mayor a 0.")
      savingRef.current = false
      setSaving(false)
      return
    }
    const dateError = serviceDateError(orderData.data_retirada, orderData.tipo_pedido === "envio" ? "envio" : "retiro")
    if (dateError) {
      alert(dateError)
      savingRef.current = false
      setSaving(false)
      return
    }

    // Check for address fields based on order type
    if (orderData.tipo_pedido === "envio" && (!orderData.calle || !orderData.numero_calle)) {
      console.log("[v0] Save failed: Missing address for delivery")
      alert("Debe completar la calle y número para envío")
      savingRef.current = false
      setSaving(false)
      return
    }

    try {
      const total = calculateTotal()
      console.log("[v0] Calculated total:", total)

      const detalles = items.map((item) => {
        const cantidad =
          item.saleUnit === "kg" ? item.peso_real || item.cantidad || item.peso : item.quantidade || item.cantidad

        const detalle = {
          id_produto: item.produto.id_produto,
          quantidade: cantidad,
          preco: item.isPricePending || item.precio == null ? null : item.precio,
          subtotal: item.subtotal,
          unidade_venda: item.saleUnit,
          observacoes: item.observaciones || "",
          peso_real: item.peso_real == null ? null : item.peso_real,
          vendido_por_unidad: item.vendido_por_unidad || false,
        }

        console.log("[v0] Created detalle for product:", item.produto.nome, detalle)
        return detalle
      })

      const updateData = {
        id_cliente: orderData.id_cliente ?? null,
        nombre_cliente: orderData.nome_cliente,
        apellido_cliente: orderData.apellido_cliente || null, // Added
        telefono_cliente: telefonoPedido,
        // Use separate calle and numero_calle for address
        direccion_cliente:
          orderData.tipo_pedido === "envio" ? `${orderData.calle} ${orderData.numero_calle}`.trim() : null,
        calle: orderData.tipo_pedido === "envio" ? orderData.calle : null,
        numero_calle: orderData.tipo_pedido === "envio" ? orderData.numero_calle : null,
        piso: orderData.piso_cliente || null,
        departamento: orderData.departamento_cliente || null,
        tipo_pedido: orderData.tipo_pedido,
        fecha_retiro: orderData.tipo_pedido === "retiro" ? orderData.data_retirada : null,
        fecha_envio: orderData.tipo_pedido === "envio" ? orderData.data_retirada : null,
        metodo_pago: orderData.tipo_pedido === "envio" ? orderData.metodo_pagamento || "efectivo" : null,
        observacoes: orderData.observacoes,
        tomado_por_telefono: orderData.tomado_por_telefono || false,
        version: orderData.version || null,
        vendedor_numero: String(orderData.vendedor_numero ?? ""),
        total: total === null ? orderData.total : total,
        costo_envio: orderData.tipo_pedido === "envio" ? deliveryCost : 0,
        detalles,
        id_empleado_editor: currentEmployeeId,
        nombre_empleado_editor: currentEmployeeName,
      }

      console.log("[v0] Saving order with data:", updateData)

      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updateData),
      })

      if (!res.ok) {
        const errorData = await res.json()
        console.log("[v0] Save failed with error:", errorData)
        throw new Error(errorData.error || "Error al guardar")
      }

      const result = await res.json()
      console.log("[v0] Save successful:", result)

      window.dispatchEvent(new CustomEvent("ordersUpdated"))
      localStorage.setItem("orders_updated", Date.now().toString())

      sessionStorage.removeItem("employeeId")
      sessionStorage.removeItem("employeeName")

      alert(
        result?.cliente_cambiado
          ? "Pedido actualizado. Quedó asociado al cliente elegido. Los datos del cliente anterior no se modificaron."
          : result?.cliente_reasignado
            ? "Pedido actualizado exitosamente. Ese teléfono ya estaba cargado en otro cliente, así que el pedido quedó asociado a ese cliente (sus datos no se modificaron)."
            : "Pedido actualizado exitosamente",
      )
      router.back()
    } catch (error) {
      console.error("[v0] Error guardando pedido:", error)
      alert(`Error al guardar el pedido: ${error instanceof Error ? error.message : "Error desconocido"}`)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const categorias = ["Todos", ...new Set(products.map((p) => p.categoria).filter(Boolean))]

  const filteredProducts = products.filter((p) => {
    const searchLower = productSearch.toLowerCase()
    const matchesSearch = p.nome.toLowerCase().includes(searchLower) || p.id_produto.toString().includes(searchLower)
    const matchesCategory = selectedCategory === "Todos" || p.categoria === selectedCategory
    return matchesSearch && matchesCategory
  })

  const getProductEmoji = (produto: Produto) => {
    const categoria = produto.categoria?.toLowerCase() || ""
    if (categoria.includes("ave") || categoria.includes("pollo")) return "🍗"
    if (categoria.includes("cerdo") || categoria.includes("chancho")) return "🥓"
    if (categoria.includes("vacuno") || categoria.includes("carne")) return "🥩"
    if (categoria.includes("pasta")) return "🍝"
    if (categoria.includes("empanada")) return "🥟"
    if (categoria.includes("pizza")) return "🍕"
    if (categoria.includes("verdura")) return "🥗"
    return "🍽️"
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-xl">Cargando pedido...</p>
      </div>
    )
  }

  if (!orderData) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-xl">Pedido no encontrado</p>
      </div>
    )
  }

  const storedEmployeeId = Number(sessionStorage.getItem("employeeId"))
  const hasStoredEmployeeId =
    sessionStorage.getItem("employeeId") !== null && Number.isSafeInteger(storedEmployeeId) && storedEmployeeId >= 0

  if (
    (employeeId === null || !Number.isSafeInteger(employeeId) || employeeId < 0) &&
    !hasStoredEmployeeId
  ) {
    return (
      <div className="flex min-h-screen items-center justify-center flex-col gap-4">
        <p className="text-xl text-red-600">Error: No se pudo identificar al empleado</p>
        <Button onClick={() => router.back()}>Volver</Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-screen bg-background">
      <div className="border-b bg-card px-4 py-3 flex-shrink-0">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-3">
          <Button variant="outline" size="icon" onClick={() => router.back()} aria-label="Volver">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-xl font-bold">Editar Pedido #{orderId}</h1>
            <p className="text-sm text-muted-foreground">
              Editor: {employeeName || sessionStorage.getItem("employeeName") || "No identificado"}
            </p>
          </div>
          <div className="ml-auto">
            <OrderHistoryButton orderId={orderId} showLabel />
          </div>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        <TabsList className="sr-only">
          <TabsTrigger value="cliente">Datos del Cliente</TabsTrigger>
          <TabsTrigger value="productos">Productos ({items.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="cliente" className="flex-1 overflow-y-auto p-4 mt-0">
          <Card className="mx-auto w-full max-w-5xl rounded-xl border-primary/20 shadow-sm">
            <CardHeader className="flex flex-col gap-3 px-5 pb-3 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="text-base font-semibold">Datos del Cliente</CardTitle>
              <div className="flex flex-wrap gap-3">
                <div className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2">
                  <Label htmlFor="numero-vendedor" className="text-[10px] font-semibold uppercase text-primary">
                    Número de vendedor *
                  </Label>
                  <Input
                    id="numero-vendedor"
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={orderData?.vendedor_numero ?? ""}
                    onChange={(event) => updateOrderField("vendedor_numero", event.target.value)}
                    placeholder="N.º"
                    className="mt-1 h-9 w-24 border-primary bg-background text-sm"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-5 px-5 pb-6">
              <CustomerSearch onSelect={handleSelectCustomer} />
              {orderData.id_cliente != null && orderData.id_cliente !== initialCustomerId && (
                <SelectedCustomerNotice orderData={orderData} />
              )}
              {/* Cambiando orden de campos en edición: Apellido primero, luego Nombre */}
              <div className="grid gap-3 md:grid-cols-3">
                <div>
                  <Label htmlFor="apellido" className="text-sm font-medium">
                    Apellido*
                  </Label>
                  <Input
                    id="apellido"
                    value={orderData?.apellido_cliente || ""}
                    onChange={(e) => updateOrderField("apellido_cliente", e.target.value)}
                    placeholder="Apellido del cliente"
                    className="mt-1 h-10 text-sm border-primary"
                  />
                </div>
                <div>
                  <Label htmlFor="nombre" className="text-sm font-medium">
                    Nombre
                  </Label>
                  <Input
                    id="nombre"
                    value={orderData?.nome_cliente || ""}
                    onChange={(e) => updateOrderField("nome_cliente", e.target.value)}
                    placeholder="Nombre del cliente"
                    className="mt-1 h-10 text-sm border-primary"
                  />
                </div>
                <div>
                  <Label htmlFor="telefono" className="text-sm font-medium">
                    Teléfono
                  </Label>
                  <Input
                    id="telefono"
                    value={orderData?.telefone_cliente || ""}
                    onChange={(e) => updateOrderField("telefone_cliente", e.target.value)}
                    placeholder="Número de teléfono"
                    className="mt-1 h-10 text-sm border-primary"
                  />
                </div>
              </div>


              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <Label className="text-sm font-medium">¿Pedido tomado por teléfono? *</Label>
                  <div className="mt-2 flex gap-2" role="group" aria-label="¿Pedido tomado por teléfono?">
                    <Button
                      type="button"
                      variant={orderData?.tomado_por_telefono ? "default" : "outline"}
                      aria-pressed={orderData?.tomado_por_telefono === true}
                      onClick={() => updateOrderField("tomado_por_telefono", true)}
                      className="h-14 w-24 text-sm"
                    >
                      Sí
                    </Button>
                    <Button
                      type="button"
                      variant={!orderData?.tomado_por_telefono ? "default" : "outline"}
                      aria-pressed={orderData?.tomado_por_telefono === false}
                      onClick={() => updateOrderField("tomado_por_telefono", false)}
                      className="h-14 w-24 text-sm"
                    >
                      No
                    </Button>
                  </div>
                </div>
                <div>
                  <Label className="text-sm font-medium">Tipo de Entrega *</Label>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant={orderData?.tipo_pedido === "retiro" ? "default" : "outline"}
                      aria-pressed={orderData?.tipo_pedido === "retiro"}
                      onClick={() => handleTipoPedidoChange("retiro")}
                      className="h-14 text-sm"
                    >
                      Retiro
                    </Button>
                    <Button
                      type="button"
                      variant={orderData?.tipo_pedido === "envio" ? "default" : "outline"}
                      aria-pressed={orderData?.tipo_pedido === "envio"}
                      onClick={() => handleTipoPedidoChange("envio")}
                      className="h-14 text-sm"
                    >
                      Envío
                    </Button>
                  </div>
                </div>
              </div>
              {/* </CHANGE> */}

              {orderData?.tipo_pedido === "retiro" && (
                <div>
                  <Label className="text-sm font-medium">Fecha y Turno de Retiro (Obligatorio)</Label>
                  <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex items-center justify-center gap-2">
                      {(["day", "month", "year"] as const).map((part, index) => {
                        const selectedDate = orderData.data_retirada
                          ? createLocalDate(orderData.data_retirada)
                          : new Date()
                        const value =
                          part === "day"
                            ? selectedDate.getDate().toString().padStart(2, "0")
                            : part === "month"
                              ? (selectedDate.getMonth() + 1).toString().padStart(2, "0")
                              : selectedDate.getFullYear().toString()
                        const label = part === "day" ? "día" : part === "month" ? "mes" : "año"

                        return (
                          <div className="flex items-center gap-2" key={part}>
                            <div className="flex flex-col items-center gap-1">
                              <button
                                type="button"
                                aria-label={`Aumentar ${label}`}
                                onClick={() => adjustPickupDate(part, 1)}
                                className="size-12 rounded-full bg-primary text-primary-foreground transition-transform hover:scale-105"
                              >
                                <ChevronUp className="mx-auto size-4" strokeWidth={3} />
                              </button>
                              <span className="min-w-10 text-center text-2xl font-bold tabular-nums text-foreground">
                                {value}
                              </span>
                              <button
                                type="button"
                                aria-label={`Disminuir ${label}`}
                                onClick={() => adjustPickupDate(part, -1)}
                                className="size-12 rounded-full bg-primary text-primary-foreground transition-transform hover:scale-105"
                              >
                                <ChevronDown className="mx-auto size-4" strokeWidth={3} />
                              </button>
                            </div>
                            {index < 2 && <span className="text-xl font-bold text-muted-foreground">/</span>}
                          </div>
                        )
                      })}
                    </div>
                    <div className="grid grid-cols-2 gap-2" role="group" aria-label="Turno de retiro">
                      <Button
                        type="button"
                        variant={Number(orderData.data_retirada?.split("T")[1]?.slice(0, 2) || "8") < 14 ? "default" : "outline"}
                        aria-pressed={Number(orderData.data_retirada?.split("T")[1]?.slice(0, 2) || "8") < 14}
                        onClick={() => {
                          const dateValue = orderData.data_retirada?.split("T")[0] || formatLocalDate(new Date()).split("T")[0]
                          updateOrderField("data_retirada", `${dateValue}T08:30`)
                        }}
                        className="h-14 w-full text-sm"
                      >
                        Turno mañana
                      </Button>
                      <Button
                        type="button"
                        variant={Number(orderData.data_retirada?.split("T")[1]?.slice(0, 2) || "8") >= 14 ? "default" : "outline"}
                        aria-pressed={Number(orderData.data_retirada?.split("T")[1]?.slice(0, 2) || "8") >= 14}
                        onClick={() => {
                          const dateValue = orderData.data_retirada?.split("T")[0] || formatLocalDate(new Date()).split("T")[0]
                          updateOrderField("data_retirada", `${dateValue}T17:30`)
                        }}
                        className="h-14 w-full text-sm"
                      >
                        Turno tarde
                      </Button>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Horarios disponibles: 8:30–13:30 (mañana) o 17:30–21:00 (tarde)
                  </p>
                  <div className="hidden">
                    <div className="flex-1 border-2 border-primary rounded-lg p-3 bg-background border-none px-0 py-0">
                      <div className="flex items-center justify-center gap-2">
                        {/* Day selector */}
                        <div className="flex flex-col items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              const currentDate = orderData.data_retirada
                                ? createLocalDate(orderData.data_retirada)
                                : new Date()
                              const newDate = new Date(currentDate)
                              newDate.setDate(newDate.getDate() + 1)
                              updateOrderField("data_retirada", formatLocalDate(newDate))
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
                          >
                            <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                          </button>
                          <span className="text-3xl font-bold text-foreground tabular-nums">
                            {orderData.data_retirada
                              ? createLocalDate(orderData.data_retirada).getDate().toString().padStart(2, "0")
                              : new Date().getDate().toString().padStart(2, "0")}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const currentDate = orderData.data_retirada
                                ? createLocalDate(orderData.data_retirada)
                                : new Date()
                              const newDate = new Date(currentDate)
                              newDate.setDate(newDate.getDate() - 1)
                              const today = new Date()
                              today.setHours(0, 0, 0, 0)
                              if (newDate >= today) {
                                updateOrderField("data_retirada", formatLocalDate(newDate))
                              }
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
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
                              const currentDate = orderData.data_retirada
                                ? createLocalDate(orderData.data_retirada)
                                : new Date()
                              const newDate = new Date(currentDate)
                              newDate.setMonth(newDate.getMonth() + 1)
                              updateOrderField("data_retirada", formatLocalDate(newDate))
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
                          >
                            <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                          </button>
                          <span className="text-3xl font-bold text-foreground tabular-nums">
                            {orderData.data_retirada
                              ? (createLocalDate(orderData.data_retirada).getMonth() + 1).toString().padStart(2, "0")
                              : (new Date().getMonth() + 1).toString().padStart(2, "0")}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const currentDate = orderData.data_retirada
                                ? createLocalDate(orderData.data_retirada)
                                : new Date()
                              const newDate = new Date(currentDate)
                              newDate.setMonth(newDate.getMonth() - 1)
                              const today = new Date()
                              today.setHours(0, 0, 0, 0)
                              if (newDate >= today) {
                                updateOrderField("data_retirada", formatLocalDate(newDate))
                              }
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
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
                              const currentDate = orderData.data_retirada
                                ? createLocalDate(orderData.data_retirada)
                                : new Date()
                              const newDate = new Date(currentDate)
                              newDate.setFullYear(newDate.getFullYear() + 1)
                              updateOrderField("data_retirada", formatLocalDate(newDate))
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
                          >
                            <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                          </button>
                          <span className="text-3xl font-bold text-foreground tabular-nums">
                            {orderData.data_retirada
                              ? createLocalDate(orderData.data_retirada).getFullYear()
                              : new Date().getFullYear()}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const currentDate = orderData.data_retirada
                                ? createLocalDate(orderData.data_retirada)
                                : new Date()
                              const newDate = new Date(currentDate)
                              newDate.setFullYear(newDate.getFullYear() - 1)
                              const today = new Date()
                              today.setHours(0, 0, 0, 0)
                              if (newDate >= today) {
                                updateOrderField("data_retirada", formatLocalDate(newDate))
                              }
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
                          >
                            <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                          </button>
                        </div>
                      </div>
                    </div>

                    <span className="text-2xl font-bold text-muted-foreground self-center">/</span>

                    {/* Time selectors with business hours logic */}
                    <div className="flex-1 border-2 border-primary rounded-lg p-3 bg-background border-none px-0 py-0">
                      <div className="flex items-center justify-center gap-2">
                        {/* Hour selector with business hours logic */}
                        <div className="flex flex-col items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              const currentTime = orderData.data_retirada?.split("T")[1]?.substring(0, 5) || "08:30"
                              const [hours, minutes] = currentTime.split(":").map(Number)

                              let newHours = hours + 1
                              if (newHours > 21) newHours = 8
                              else if (newHours === 14 || newHours === 15 || newHours === 16) newHours = 17

                              let newMinutes = minutes
                              if (newHours === 8) {
                                newMinutes = 30
                              } else if (newHours === 13) {
                                if (minutes > 30) newMinutes = 30
                              } else if (newHours === 17) {
                                newMinutes = 30
                              } else if (newHours === 21) {
                                newMinutes = 0
                              }

                              const timeValue = `${newHours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`
                              const dateValue = orderData.data_retirada
                                ? orderData.data_retirada.split("T")[0]
                                : formatLocalDate(new Date()).split("T")[0]

                              const selectedDateTime = new Date(`${dateValue}T${timeValue}:00`)
                              const now = new Date()

                              if (selectedDateTime >= now) {
                                updateOrderField("data_retirada", `${dateValue}T${timeValue}`)
                              }
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
                          >
                            <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                          </button>
                          <span className="text-3xl font-bold text-foreground tabular-nums">
                            {orderData.data_retirada
                              ? orderData.data_retirada.split("T")[1]?.substring(0, 2) || "08"
                              : "08"}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const currentTime = orderData.data_retirada?.split("T")[1]?.substring(0, 5) || "08:30"
                              const [hours, minutes] = currentTime.split(":").map(Number)

                              let newHours = hours - 1
                              if (newHours < 8) newHours = 21
                              else if (newHours === 14 || newHours === 15 || newHours === 16) newHours = 13

                              let newMinutes = minutes
                              if (newHours === 8) {
                                newMinutes = 30
                              } else if (newHours === 13) {
                                if (minutes > 30) newMinutes = 30
                              } else if (newHours === 17) {
                                newMinutes = 30
                              } else if (newHours === 21) {
                                newMinutes = 0
                              }

                              const timeValue = `${newHours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`
                              const dateValue = orderData.data_retirada
                                ? orderData.data_retirada.split("T")[0]
                                : formatLocalDate(new Date()).split("T")[0]

                              const selectedDateTime = new Date(`${dateValue}T${timeValue}:00`)
                              const now = new Date()

                              if (selectedDateTime >= now) {
                                updateOrderField("data_retirada", `${dateValue}T${timeValue}`)
                              }
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
                          >
                            <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                          </button>
                        </div>

                        <span className="text-2xl font-bold text-muted-foreground self-center">:</span>

                        {/* Minute selector with allowed minutes per hour */}
                        <div className="flex flex-col items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              const currentTime = orderData.data_retirada?.split("T")[1]?.substring(0, 5) || "08:30"
                              const [hours, minutes] = currentTime.split(":").map(Number)

                              let allowedMinutes: number[] = []
                              if (hours === 8) {
                                allowedMinutes = [30, 45]
                              } else if (hours === 13) {
                                allowedMinutes = [0, 15, 30]
                              } else if (hours === 17) {
                                allowedMinutes = [30, 45]
                              } else if (hours === 21) {
                                allowedMinutes = [0]
                              } else {
                                allowedMinutes = [0, 15, 30, 45]
                              }

                              const currentIndex = allowedMinutes.indexOf(minutes)
                              const nextIndex = (currentIndex + 1) % allowedMinutes.length
                              const newMinutes = allowedMinutes[nextIndex]

                              const timeValue = `${hours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`
                              const dateValue = orderData.data_retirada
                                ? orderData.data_retirada.split("T")[0]
                                : formatLocalDate(new Date()).split("T")[0]

                              const selectedDateTime = new Date(`${dateValue}T${timeValue}:00`)
                              const now = new Date()

                              if (selectedDateTime >= now) {
                                updateOrderField("data_retirada", `${dateValue}T${timeValue}`)
                              }
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
                          >
                            <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                          </button>
                          <span className="text-3xl font-bold text-foreground tabular-nums">
                            {orderData.data_retirada
                              ? orderData.data_retirada.split("T")[1]?.substring(3, 5) || "30"
                              : "30"}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const currentTime = orderData.data_retirada?.split("T")[1]?.substring(0, 5) || "08:30"
                              const [hours, minutes] = currentTime.split(":").map(Number)

                              let allowedMinutes: number[] = []
                              if (hours === 8) {
                                allowedMinutes = [30, 45]
                              } else if (hours === 13) {
                                allowedMinutes = [0, 15, 30]
                              } else if (hours === 17) {
                                allowedMinutes = [30, 45]
                              } else if (hours === 21) {
                                allowedMinutes = [0]
                              } else {
                                allowedMinutes = [0, 15, 30, 45]
                              }

                              const currentIndex = allowedMinutes.indexOf(minutes)
                              const prevIndex = currentIndex === 0 ? allowedMinutes.length - 1 : currentIndex - 1
                              const newMinutes = allowedMinutes[prevIndex]

                              const timeValue = `${hours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`
                              const dateValue = orderData.data_retirada
                                ? orderData.data_retirada.split("T")[0]
                                : formatLocalDate(new Date()).split("T")[0]

                              const selectedDateTime = new Date(`${dateValue}T${timeValue}:00`)
                              const now = new Date()

                              if (selectedDateTime >= now) {
                                updateOrderField("data_retirada", `${dateValue}T${timeValue}`)
                              }
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
                          >
                            <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {orderData?.tipo_pedido === "envio" && (
                <div>
                  <Label className="text-sm font-medium">Fecha y Hora de Envío (Opcional)</Label>
                  <div className="flex gap-2 mt-2">
                    <div className="flex-1 border-2 border-primary rounded-lg p-3 bg-background border-none px-0 py-0">
                      <div className="flex items-center justify-center gap-2">
                        {/* Day selector */}
                        <div className="flex flex-col items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              const currentDate = orderData.data_retirada
                                ? createLocalDate(orderData.data_retirada)
                                : new Date()
                              const newDate = new Date(currentDate)
                              newDate.setDate(newDate.getDate() + 1)
                              updateOrderField("data_retirada", formatLocalDate(newDate))
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
                          >
                            <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                          </button>
                          <span className="text-3xl font-bold text-foreground tabular-nums">
                            {orderData.data_retirada
                              ? createLocalDate(orderData.data_retirada).getDate().toString().padStart(2, "0")
                              : new Date().getDate().toString().padStart(2, "0")}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const currentDate = orderData.data_retirada
                                ? createLocalDate(orderData.data_retirada)
                                : new Date()
                              const newDate = new Date(currentDate)
                              newDate.setDate(newDate.getDate() - 1)
                              const today = new Date()
                              today.setHours(0, 0, 0, 0)
                              if (newDate >= today) {
                                updateOrderField("data_retirada", formatLocalDate(newDate))
                              }
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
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
                              const currentDate = orderData.data_retirada
                                ? createLocalDate(orderData.data_retirada)
                                : new Date()
                              const newDate = new Date(currentDate)
                              newDate.setMonth(newDate.getMonth() + 1)
                              updateOrderField("data_retirada", formatLocalDate(newDate))
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
                          >
                            <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                          </button>
                          <span className="text-3xl font-bold text-foreground tabular-nums">
                            {orderData.data_retirada
                              ? (createLocalDate(orderData.data_retirada).getMonth() + 1).toString().padStart(2, "0")
                              : (new Date().getMonth() + 1).toString().padStart(2, "0")}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const currentDate = orderData.data_retirada
                                ? createLocalDate(orderData.data_retirada)
                                : new Date()
                              const newDate = new Date(currentDate)
                              newDate.setMonth(newDate.getMonth() - 1)
                              const today = new Date()
                              today.setHours(0, 0, 0, 0)
                              if (newDate >= today) {
                                updateOrderField("data_retirada", formatLocalDate(newDate))
                              }
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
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
                              const currentDate = orderData.data_retirada
                                ? createLocalDate(orderData.data_retirada)
                                : new Date()
                              const newDate = new Date(currentDate)
                              newDate.setFullYear(newDate.getFullYear() + 1)
                              updateOrderField("data_retirada", formatLocalDate(newDate))
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
                          >
                            <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                          </button>
                          <span className="text-3xl font-bold text-foreground tabular-nums">
                            {orderData.data_retirada
                              ? createLocalDate(orderData.data_retirada).getFullYear()
                              : new Date().getFullYear()}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const currentDate = orderData.data_retirada
                                ? createLocalDate(orderData.data_retirada)
                                : new Date()
                              const newDate = new Date(currentDate)
                              newDate.setFullYear(newDate.getFullYear() - 1)
                              const today = new Date()
                              today.setHours(0, 0, 0, 0)
                              if (newDate >= today) {
                                updateOrderField("data_retirada", formatLocalDate(newDate))
                              }
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
                          >
                            <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Time selectors with business hours logic */}
                    <div className="flex-1 border-2 border-primary rounded-lg p-3 bg-background border-none px-0 py-0">
                      <div className="flex items-center justify-center gap-2">
                        {/* Hour selector with delivery hours logic (11:30-13:30) */}
                        <div className="flex flex-col items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              const currentTime = orderData.data_retirada?.split("T")[1]?.substring(0, 5) || "11:30"
                              const [hours, minutes] = currentTime.split(":").map(Number)

                              let newHours = hours + 1
                              // Delivery hours: 11, 12, 13
                              if (newHours > 13) newHours = 11
                              if (newHours < 11) newHours = 11

                              let newMinutes = minutes
                              // For 11h, minimum is :30
                              if (newHours === 11 && newMinutes < 30) {
                                newMinutes = 30
                              }
                              // For 13h, only allow 0, 15, 30
                              if (newHours === 13) {
                                if (newMinutes > 30) {
                                  newMinutes = 30
                                }
                                // If minutes not in allowed list for 13h, adjust to nearest allowed time
                                if (![0, 15, 30].includes(newMinutes)) {
                                  newMinutes = newMinutes > 15 ? 30 : 0
                                }
                              } else {
                                // For other hours (11, 12), ensure minutes are in 15-minute intervals
                                if (![0, 15, 30, 45].includes(newMinutes)) {
                                  newMinutes = newMinutes > 22 ? 30 : (newMinutes > 7 ? 15 : 0)
                                }
                              }

                              const timeValue = `${newHours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`
                              const dateValue = orderData.data_retirada
                                ? orderData.data_retirada.split("T")[0]
                                : formatLocalDate(new Date()).split("T")[0]

                              const selectedDateTime = new Date(`${dateValue}T${timeValue}:00`)
                              const now = new Date()

                              if (selectedDateTime >= now) {
                                updateOrderField("data_retirada", `${dateValue}T${timeValue}`)
                              }
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
                          >
                            <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                          </button>
                          <span className="text-3xl font-bold text-foreground tabular-nums">
                            {orderData.data_retirada
                              ? orderData.data_retirada.split("T")[1]?.substring(0, 2) || "11"
                              : "11"}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const currentTime = orderData.data_retirada?.split("T")[1]?.substring(0, 5) || "11:30"
                              const [hours, minutes] = currentTime.split(":").map(Number)

                              let newHours = hours - 1
                              // Delivery hours: 11, 12, 13
                              if (newHours < 11) newHours = 13
                              if (newHours > 13) newHours = 13

                              let newMinutes = minutes
                              // For 11h, minimum is :30
                              if (newHours === 11 && newMinutes < 30) {
                                newMinutes = 30
                              }
                              // For 13h, only allow 0, 15, 30
                              if (newHours === 13) {
                                if (newMinutes > 30) {
                                  newMinutes = 30
                                }
                                // If minutes not in allowed list for 13h, adjust to nearest allowed time
                                if (![0, 15, 30].includes(newMinutes)) {
                                  newMinutes = newMinutes > 15 ? 30 : 0
                                }
                              } else {
                                // For other hours (11, 12), ensure minutes are in 15-minute intervals
                                if (![0, 15, 30, 45].includes(newMinutes)) {
                                  newMinutes = newMinutes > 22 ? 30 : (newMinutes > 7 ? 15 : 0)
                                }
                              }

                              const timeValue = `${newHours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`
                              const dateValue = orderData.data_retirada
                                ? orderData.data_retirada.split("T")[0]
                                : formatLocalDate(new Date()).split("T")[0]

                              const selectedDateTime = new Date(`${dateValue}T${timeValue}:00`)
                              const now = new Date()

                              if (selectedDateTime >= now) {
                                updateOrderField("data_retirada", `${dateValue}T${timeValue}`)
                              }
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
                          >
                            <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                          </button>
                        </div>

                        <span className="text-2xl font-bold text-muted-foreground self-center">:</span>

                        {/* Minute selector with 15-minute intervals for delivery */}
                        <div className="flex flex-col items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              const currentTime = orderData.data_retirada?.split("T")[1]?.substring(0, 5) || "11:30"
                              const [hours, minutes] = currentTime.split(":").map(Number)

                              let allowedMinutes: number[] = []
                              if (hours === 11) {
                                // 11h: only 30, 45
                                allowedMinutes = [30, 45]
                              } else if (hours === 13) {
                                // 13h: only 0, 15, 30
                                allowedMinutes = [0, 15, 30]
                              } else {
                                // 12h: all 15-minute intervals
                                allowedMinutes = [0, 15, 30, 45]
                              }

                              const currentIndex = allowedMinutes.indexOf(minutes)
                              const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % allowedMinutes.length : 0
                              const newMinutes = allowedMinutes[nextIndex]

                              const timeValue = `${hours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`
                              const dateValue = orderData.data_retirada
                                ? orderData.data_retirada.split("T")[0]
                                : formatLocalDate(new Date()).split("T")[0]

                              const selectedDateTime = new Date(`${dateValue}T${timeValue}:00`)
                              const now = new Date()

                              if (selectedDateTime >= now) {
                                updateOrderField("data_retirada", `${dateValue}T${timeValue}`)
                              }
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
                          >
                            <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                          </button>
                          <span className="text-3xl font-bold text-foreground tabular-nums">
                            {orderData.data_retirada
                              ? orderData.data_retirada.split("T")[1]?.substring(3, 5) || "30"
                              : "30"}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const currentTime = orderData.data_retirada?.split("T")[1]?.substring(0, 5) || "11:30"
                              const [hours, minutes] = currentTime.split(":").map(Number)

                              let allowedMinutes: number[] = []
                              if (hours === 11) {
                                // 11h: only 30, 45
                                allowedMinutes = [30, 45]
                              } else if (hours === 13) {
                                // 13h: only 0, 15, 30
                                allowedMinutes = [0, 15, 30]
                              } else {
                                // 12h: all 15-minute intervals
                                allowedMinutes = [0, 15, 30, 45]
                              }

                              const currentIndex = allowedMinutes.indexOf(minutes)
                              const prevIndex = currentIndex > 0 ? currentIndex - 1 : allowedMinutes.length - 1
                              const newMinutes = allowedMinutes[prevIndex]

                              const timeValue = `${hours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`
                              const dateValue = orderData.data_retirada
                                ? orderData.data_retirada.split("T")[0]
                                : formatLocalDate(new Date()).split("T")[0]

                              const selectedDateTime = new Date(`${dateValue}T${timeValue}:00`)
                              const now = new Date()

                              if (selectedDateTime >= now) {
                                updateOrderField("data_retirada", `${dateValue}T${timeValue}`)
                              }
                            }}
                            className="size-14 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-105"
                          >
                            <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">Horarios de envío: 11:30-13:30hs</p>
                </div>
              )}
              {/* </CHANGE> */}

              {orderData?.tipo_pedido === "envio" && (
                <>
                  <div className="grid grid-cols-12 gap-3">
                    <div className="col-span-6">
                      <Label htmlFor="calle" className="text-sm font-medium">
                        Calle *
                      </Label>
                      <Input
                        id="calle"
                        value={orderData.calle || ""}
                        onChange={(e) => updateOrderField("calle", e.target.value)}
                        placeholder="Nombre de la calle"
                        className="mt-1 h-10 text-sm border-primary"
                      />
                    </div>
                    <div className="col-span-2">
                      <Label htmlFor="numero_calle" className="text-sm font-medium">
                        Número *
                      </Label>
                      <Input
                        id="numero_calle"
                        type="text"
                        inputMode="numeric"
                        value={orderData.numero_calle || ""}
                        onChange={(e) => {
                          const value = e.target.value.replace(/[^0-9]/g, "")
                          updateOrderField("numero_calle", value)
                        }}
                        placeholder="Número"
                        className="mt-1 h-10 text-sm border-primary"
                      />
                    </div>
                    <div className="col-span-2">
                      <Label htmlFor="piso" className="text-sm font-medium">
                        Piso
                      </Label>
                      <Input
                        id="piso"
                        type="text"
                        inputMode="numeric"
                        value={orderData.piso_cliente || ""}
                        onChange={(e) => {
                          const value = e.target.value.replace(/[^0-9]/g, "")
                          updateOrderField("piso_cliente", value)
                        }}
                        placeholder="Piso"
                        className="mt-1 h-10 text-sm border-primary"
                      />
                    </div>
                    <div className="col-span-2">
                      <Label htmlFor="departamento" className="text-sm font-medium">
                        Depto
                      </Label>
                      <Input
                        id="departamento"
                        value={orderData.departamento_cliente || ""}
                        onChange={(e) => updateOrderField("departamento_cliente", e.target.value)}
                        placeholder="Depto"
                        className="mt-1 h-10 text-sm border-primary"
                      />
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="costo-envio" className="text-sm font-medium">Costo de envío</Label>
                    <Input
                      id="costo-envio"
                      type="number"
                      min="0"
                      step="0.01"
                      value={deliveryCost}
                      onChange={(event) => {
                        const value = Number(event.target.value)
                        setDeliveryCost(Number.isFinite(value) && value >= 0 ? value : 0)
                      }}
                      className="mt-1 h-10 text-sm border-primary"
                    />
                  </div>
                </>
              )}

              <details className="border-t border-border pt-3">
                    <summary className="cursor-pointer text-sm font-semibold text-foreground">
                      Más datos del pedido
                    </summary>
                    <div className="mt-4 flex flex-col gap-4">
                      {orderData.tipo_pedido === "envio" && (
                      <div>
                        <Label className="text-sm font-medium">Método de Pago *</Label>
                        <div className="mt-2 flex gap-2">
                          <Button
                            type="button"
                            variant={orderData.metodo_pagamento === "efectivo" ? "default" : "outline"}
                            onClick={() => updateOrderField("metodo_pagamento", "efectivo")}
                            className="h-12 flex-1 text-sm"
                          >
                            Efectivo
                          </Button>
                          <Button
                            type="button"
                            variant={orderData.metodo_pagamento === "debito" || orderData.metodo_pagamento === "tarjeta" ? "default" : "outline"}
                            onClick={() => updateOrderField("metodo_pagamento", "tarjeta")}
                            className="h-12 flex-1 text-sm"
                          >
                            Tarjeta
                          </Button>
                        </div>
                      </div>
                      )}
                      <div>
                        <Label className="text-sm font-medium">Observaciones</Label>
                        <Textarea
                          value={orderData.observacoes || ""}
                          onChange={(e) => updateOrderField("observacoes", e.target.value)}
                          rows={3}
                          placeholder="Observaciones adicionales..."
                          className="mt-2 p-3 text-base border-2 rounded-xl focus:border-primary focus:outline-none"
                        />
                      </div>
                    </div>
                  </details>

              <Button
                type="button"
                onClick={() => setActiveTab("productos")}
                className="h-14 w-full text-base font-bold shadow-md"
              >
                Continuar con el Pedido
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="productos" className="flex-1 overflow-hidden mt-0 flex">
          <div className="flex-1 p-6 overflow-y-auto">
            <div className="space-y-6 max-w-7xl mx-auto">
              <div className="flex items-center justify-between">
                <h2 className="text-3xl font-bold text-foreground">Agregar Productos</h2>
              </div>

              <div className="flex items-center gap-4">
                <div className="flex flex-wrap gap-2 flex-1">
                  {categorias.map((categoria) => (
                    <button
                      key={categoria}
                      onClick={() => setSelectedCategory(categoria ?? "Todos")}
                      className={`rounded-xl font-semibold whitespace-nowrap transition-all duration-200 py-2 px-4 ${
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

              <div className="relative">
                <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-muted-foreground h-6 w-6" />
                <Input
                  type="text"
                  placeholder="Buscar por ID o nombre..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  className="w-full pl-12 pr-4 py-4 text-lg border-2 border-border rounded-xl focus:border-primary focus:outline-none bg-background"
                />
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                {filteredProducts.map((produto) => (
                  <Card
                    key={produto.id_produto}
                    className="cursor-pointer hover:shadow-xl transition-all duration-200 hover:-translate-y-1 bg-card border-2 border-border hover:border-primary/30 kiosk-button"
                    onClick={() => openProductDialog(produto.id_produto)}
                  >
                    <CardContent className="p-6 flex h-full text-center flex-col">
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
                          <div className="text-2xl font-bold text-primary">${formatPrice(produto.precio_unitario)}</div>
                        ) : (
                          <div className="text-lg font-semibold text-muted-foreground">Precio a consultar</div>
                        )}
                        <div className="text-sm text-muted-foreground">
                          por{" "}
                          {produto.tipo_precio === "peso" ? "kg" : produto.tipo_precio === "unidad" ? "u" : "porción"}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </div>

          <div className="w-[400px] bg-gradient-to-b from-gray-900 via-gray-900 to-black border-l border-gray-800/50 shadow-2xl flex flex-col h-full">
            <div className="flex items-center justify-between p-4 border-b border-gray-800/50 flex-shrink-0">
              <h3 className="text-2xl font-bold flex items-center gap-3 text-white">
                <div className="bg-gradient-to-br from-red-600 to-red-700 p-2.5 rounded-xl shadow-lg shadow-red-900/30">
                  <ShoppingCart className="h-6 w-6 text-white" />
                </div>
                Productos ({items.length})
              </h3>
            </div>

            {items.length === 0 ? (
              <div className="text-center py-16 flex-1 flex flex-col items-center justify-center px-4">
                <div className="bg-gradient-to-br from-gray-800/40 to-gray-900/40 rounded-2xl w-28 h-28 flex items-center justify-center mx-auto mb-6 border border-gray-800/50 shadow-inner">
                  <ShoppingCart className="h-14 w-14 text-gray-600" />
                </div>
                <p className="text-xl font-semibold text-gray-300 mb-2">El carrito está vacío</p>
                <p className="text-sm text-gray-500">Agrega productos para comenzar</p>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto px-4 py-4">
                  <div className="space-y-3">
                    {items.map((item, index) => (
                      <div
                        key={index}
                        className="bg-gradient-to-br from-gray-800/60 to-gray-900/60 rounded-xl p-4 space-y-3 border border-gray-700/50 hover:border-gray-600/50 transition-all duration-200 shadow-lg backdrop-blur-sm"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <h4 className="font-bold text-white text-balance leading-snug mb-1.5">
                              {item.produto.nome}
                            </h4>
                            <div className="text-sm text-gray-400 font-medium">
                              {item.unidad_venta === "unidad" || item.saleUnit === "unidad" ? (
                                <>
                                  {item.quantidade || item.cantidad} u × ${formatPrice(item.precio || 0)}
                                </>
                              ) : isUnweighedKg({ ...item, unidad_venta: item.unidad_venta || "kg" }) ? (
                                <>
                                  {displayKg({ ...item, unidad_venta: item.unidad_venta || "kg" })} kg
                                  <span className="ml-2 text-xs text-gray-500">A pesar</span>
                                </>
                              ) : (
                                <>
                                  {displayKg({ ...item, unidad_venta: item.unidad_venta || "kg" })} kg × $
                                  {formatPrice(item.precio || 0)}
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
                              {item.isPricePending ? (
                                <span className="text-sm text-amber-400 font-semibold">Pendiente</span>
                              ) : (
                                `$${formatPrice(item.subtotal || 0)}`
                              )}
                            </div>
                            <div className="flex gap-1.5">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => editItemFromCart(index)}
                                className="h-8 w-8 p-0 hover:bg-gray-700/50 text-gray-400 hover:text-white rounded-lg transition-all"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => removeItem(index)}
                                className="h-8 w-8 p-0 hover:bg-red-900/30 text-gray-400 hover:text-red-400 rounded-lg transition-all"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-auto border-t border-gray-800/50 p-4 space-y-3 flex-shrink-0">
                  {orderData?.tipo_pedido === "envio" && (
                    <div className="flex justify-between items-center text-lg bg-gray-800/40 rounded-xl p-3 border border-gray-700/50">
                      <span className="text-gray-300 font-medium">Costo de Envío (fijo):</span>
                      <span className="font-bold text-white">${formatPrice(deliveryCost)}</span>
                    </div>
                  )}

                  <div className="flex justify-between items-center bg-gradient-to-r from-red-900/30 to-red-800/30 rounded-xl p-4 border border-red-700/50">
                    <span className="text-xl font-bold text-white">Total:</span>
                    {calculateTotal() === null ? (
                      <span className="text-2xl font-bold text-amber-400">Pendiente</span>
                    ) : (
                      <span className="text-3xl font-bold text-red-400">${formatPrice(calculateTotal() || 0)}</span>
                    )}
                  </div>

                  <div className="flex gap-3">
                    <Button
                      onClick={() => setActiveTab("cliente")}
                      variant="outline"
                      className="flex-1 h-12 text-base font-semibold bg-gray-800/50 hover:bg-gray-700/50 text-white border-gray-700 rounded-xl"
                    >
                      ← Volver
                    </Button>
                    <Button
                      onClick={handleSave}
                      disabled={saving || items.length === 0}
                      className="flex-1 h-12 text-base font-bold bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 text-white rounded-xl shadow-lg shadow-red-900/30 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {saving ? "Guardando..." : "Guardar Pedido"}
                    </Button>
                  </div>
                </div>
              </>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <ProductDialog
        isOpen={showProductDialog}
        onClose={() => {
          setShowProductDialog(false)
          setEditingItemIndex(null)
        }}
        product={
          selectedProduct
            ? {
                id: selectedProduct.id_produto.toString(),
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
          editingItemIndex !== null && items[editingItemIndex]
            ? items[editingItemIndex].saleUnit === "kg"
              ? items[editingItemIndex].peso_real ||
                items[editingItemIndex].cantidad ||
                items[editingItemIndex].peso ||
                1
              : items[editingItemIndex].quantidade || items[editingItemIndex].cantidad || 1
            : 1
        }
        initialObservations={
          editingItemIndex !== null && items[editingItemIndex] ? items[editingItemIndex].observaciones || "" : ""
        }
        initialSaleUnit={
          editingItemIndex !== null && items[editingItemIndex]
            ? items[editingItemIndex].saleUnit === "kg"
              ? "kg"
              : "unidad"
            : selectedProduct?.tipo_precio === "peso"
              ? "kg"
              : "unidad"
        }
        onConfirm={handleProductDialogConfirm}
      />
      <MissingPhoneDialog
        open={showMissingPhoneDialog}
        onOpenChange={setShowMissingPhoneDialog}
        onBack={focusPhoneInput}
        onConfirm={() => {
          allowMissingPhoneRef.current = true
          void handleSave()
        }}
      />
    </div>
  )
}
