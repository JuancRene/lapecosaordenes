"use client"

import { useEffect, useMemo, useState, type MutableRefObject } from "react"
import { useToast } from "@/hooks/use-toast"
import { printTicket } from "@/lib/print-utils"
import { validatePickupTime } from "@/components/order/pickup-dates"
import { emptyCustomer, type CartItem, type CustomerData, type Empleado, type OrderView, type Produto, type ValidationErrors } from "@/components/order/types"
import type { OrderDraft } from "@/lib/order-draft"

type ToastFn = ReturnType<typeof useToast>["toast"]

export function useCart(input: {
  toast: ToastFn
  employee: Empleado
  sellerNumber: string
  deliveryCost: number
  editOrderId?: number
  onClearEditMode?: () => void
  setCurrentView: (view: OrderView) => void
  clearSearchRef: MutableRefObject<() => void>
}) {
  const {
    toast,
    employee,
    sellerNumber,
    deliveryCost,
    editOrderId,
    onClearEditMode,
    setCurrentView,
    clearSearchRef,
  } = input

  const [cart, setCart] = useState<CartItem[]>([])
  const [customer, setCustomer] = useState<CustomerData>(emptyCustomer())
  const [showCustomerForm, setShowCustomerForm] = useState(true)
  const [validationErrors, setValidationErrors] = useState<ValidationErrors>({})
  const [selectedProduct, setSelectedProduct] = useState<CartItem["produto"] | null>(null)
  const [showProductDialog, setShowProductDialog] = useState(false)
  const [editingCartItem, setEditingCartItem] = useState<CartItem | null>(null)
  const [editingCartItemIndex, setEditingCartItemIndex] = useState<number | null>(null)
  const [isEditMode, setIsEditMode] = useState(false)
  const [editingOrderId, setEditingOrderId] = useState<number | null>(null)
  const [orderCreatorName, setOrderCreatorName] = useState<string | null>(null)
  const [orderEditorName, setOrderEditorName] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [lastOrderId, setLastOrderId] = useState<number | null>(null)
  const [showSuccessDialog, setShowSuccessDialog] = useState(false)

  const loadOrderForEditing = async (orderId: number) => {

    try {

      const response = await fetch(`/api/orders/details/${orderId}`)
      if (!response.ok) throw new Error("Error al cargar el pedido")

      const data = await response.json()

      const order = data.order
      const details = data.details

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

        return cartItem
      })

      setCart(cartItems)
      setIsEditMode(true)

      setEditingOrderId(orderId)
      setShowCustomerForm(true) // Show customer form to confirm/edit details
    } catch (error) {
      console.error("Error loading order for editing:", error)
      toast({
        title: "Error",
        description: "No se pudo cargar el pedido para editar",
        variant: "destructive",
      })
    }
  }

  const needsChoice = (produto: Produto) => {
    if (produto.tipo_precio === "peso" || produto.tipo_precio === "kilo" || produto.tipo_precio === "porcion") return true
    if (produto.permite_venta_por_unidad) return true
    const price = Number(produto.precio_unitario)
    return !Number.isFinite(price) || price <= 0
  }

  const addToCart = (produto: Produto) => {
    if (needsChoice(produto)) {
      setSelectedProduct(produto)
      setEditingCartItem(null)
      setEditingCartItemIndex(null)
      setShowProductDialog(true)
      return
    }

    const price = Number(produto.precio_unitario) || 0
    const existingIndex = cart.findIndex(
      (item) => item.produto.id_produto === produto.id_produto && item.saleUnit === "unidad" && !item.observaciones,
    )
    if (existingIndex >= 0) {
      const current = cart[existingIndex]
      const next = Number(current.quantidade || current.cantidad || 1) + 1
      const updated = [...cart]
      updated[existingIndex] = {
        ...current,
        quantidade: next,
        cantidad: next,
        subtotal: next * price,
      }
      setCart(updated)
      toast({ title: produto.nome, description: `Quedaron ${next}` })
      return
    }

    setCart([
      ...cart,
      {
        produto: { ...produto, precio_unitario: price.toString() },
        observaciones: "",
        precio: price,
        quantidade: 1,
        cantidad: 1,
        saleUnit: "unidad",
        unidad_venta: "unidad",
        unit: "u",
        subtotal: price,
      },
    ])
    toast({ title: "Sumado", description: `${produto.nome} × 1` })
  }

  const changeCartQuantity = (index: number, delta: number) => {
    setCart(
      cart.map((item, itemIndex) => {
        if (itemIndex !== index || item.produto.id_produto === 999) return item
        const price = Number(item.produto.precio_unitario) || 0
        const soldByUnit = item.saleUnit === "unidad" || item.unidad_venta === "unidad" || item.produto.tipo_precio === "porcion"
        if (item.produto.tipo_precio === "peso" && !soldByUnit) {
          const current = Number(item.peso || item.cantidad || 1)
          const next = Math.max(1, current + delta)
          const subtotal = next * price
          return {
            ...item,
            peso: next,
            peso_real: next,
            cantidad: next,
            subtotal,
            scannedPrice: item.scannedPrice ? subtotal : item.scannedPrice,
          }
        }
        const current = Number(item.quantidade || item.cantidad || 1)
        const next = Math.max(1, current + delta)
        const pending = item.produto.tipo_precio === "peso"
        return {
          ...item,
          quantidade: next,
          cantidad: next,
          subtotal: pending ? 0 : next * price,
        }
      }),
    )
  }

  const handleProductDialogConfirm = (
    quantity: number,
    observations: string,
    customPrice?: number,
    saleUnit?: "kg" | "unidad" | "porcion", // Added "porcion"
  ) => {
    if (!selectedProduct) return

    const effectivePrice = customPrice !== undefined ? customPrice : Number(selectedProduct.precio_unitario) || 0

    const isWeightProduct = selectedProduct.tipo_precio === "peso" || selectedProduct.tipo_precio === "kilo"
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
        cantidad: quantity,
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

  const handleCustomerSubmit = () => {
    const errors: ValidationErrors = {}

    if (!sellerNumber.trim()) {
      errors.sellerNumber = "Número de vendedor requerido"
    }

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
        errors.fechaRetiro = "Fecha y turno de retiro requeridos"
      } else {
        const pickupValidation = validatePickupTime(customer.fechaRetiro)
        if (!pickupValidation.valid) {
          errors.fechaRetiro = pickupValidation.message ?? "Fecha de retiro inválida"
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
    clearSearchRef.current()
    setValidationErrors({})
    setIsEditMode(false)
    setEditingOrderId(null)
    setOrderCreatorName(null) // Clear creator/editor names
    setOrderEditorName(null) // Clear creator/editor names
    if (onClearEditMode) {
      onClearEditMode()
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
          precio_unitario: deliveryCost,
          tipo_precio: "unidad",
          categoria: "Servicio",
          activo: true,
          fecha_creacion: "",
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
        toast({ title: "Fecha y turno requeridos", description: "Seleccione la fecha y el turno de retiro.", variant: "destructive" })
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

    cart.forEach((item, index) => {

    })

    const orderItems = cart.map((item) => {
      const isWeightBased = item.produto.tipo_precio === "peso"
      const isSoldByUnit = item.saleUnit === "unidad" || item.unidad_venta === "unidad"

      let cantidad: number
      if (isWeightBased && !isSoldByUnit) {
        // peso_real es 0 hasta que se pese, pero cantidad debe guardar lo elegido
        cantidad = Number(item.peso) || 0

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

    const orderNotes = ""

    let orderData: any

    if (isEditMode && editingOrderId) {
      // Para PUT: usar formato que espera la API PUT

      const validOrderItems = orderItems.filter((item) => {
        const hasValidId = item.produto?.id_produto != null
        if (!hasValidId) {
          console.warn("Filtering out item without valid id_producto:", item)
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
          id_producto: item.produto.id_produto,
          cantidad: item.cantidad,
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

      orderData = updateData
    } else {
      // Para POST: usar formato original
      const costoEnvioValue = customer.tipoEntrega === "envio" ? deliveryCost : 0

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
    }
  }

  useEffect(() => {
    if (editOrderId) {
      loadOrderForEditing(editOrderId)
    }
  }, [editOrderId])

  useEffect(() => {
    syncDeliveryCostToCart()
  }, [customer?.tipoEntrega, deliveryCost])

  const applyDraft = (draft: OrderDraft) => {
    setCustomer({
      nombre: draft.customer.nombre,
      apellido: draft.customer.apellido,
      telefono: draft.customer.telefono,
      direccion: "",
      numero_calle: draft.numero,
      calle: draft.calle,
      piso: draft.piso,
      departamento: draft.departamento,
      tipoEntrega: draft.tipoEntrega,
      fechaRetiro: draft.tipoEntrega === "retiro" ? draft.fecha : "",
      fechaEnvio: draft.tipoEntrega === "envio" ? draft.fecha : "",
      metodoPago: "efectivo",
      tomadoPorTelefono: draft.tomadoPorTelefono,
    })
    setCart(
      draft.items.map((item) => {
        const tipo = item.tipoPrecio === "kilo" || item.tipoPrecio === "peso" || item.tipoPrecio === "porcion" ? item.tipoPrecio : "unidad"
        const saleUnit = item.unidad === "kg" ? "kg" : tipo === "porcion" ? "porcion" : "unidad"
        return {
          produto: {
            id_produto: item.productId,
            nome: item.nombre,
            precio_unitario: item.precioUnitario,
            tipo_precio: tipo,
            activo: true,
            fecha_creacion: "",
          },
          cantidad: item.cantidad,
          quantidade: item.cantidad,
          saleUnit,
          unidad_venta: item.unidad === "kg" ? "kg" : "unidad",
          precio: item.precioUnitario,
          subtotal: item.subtotal,
          peso: item.unidad === "kg" ? item.cantidad : undefined,
          observaciones: "",
        }
      }),
    )
    setShowCustomerForm(false)
  }

  useEffect(() => {
    const raw = sessionStorage.getItem("pecosa-order-draft")
    if (!raw) return
    sessionStorage.removeItem("pecosa-order-draft")
    try {
      applyDraft(JSON.parse(raw) as OrderDraft)
    } catch {
      // El borrador no se pudo leer.
    }
  }, [])

  return {
    customer,
    setCustomer,
    showCustomerForm,
    setShowCustomerForm,
    validationErrors,
    setValidationErrors,
    cart,
    addToCart,
    editCartItem,
    removeFromCart,
    changeCartQuantity,
    getCartTotal,
    handleCustomerSubmit,
    handleGoHome,
    handleSaveOrder,
    applyDraft,
    handleNewOrder,
    handlePrintTicket,
    selectedProduct,
    showProductDialog,
    setShowProductDialog,
    editingCartItemIndex,
    handleProductDialogConfirm,
    isEditMode,
    orderCreatorName,
    orderEditorName,
    isSaving,
    lastOrderId,
    showSuccessDialog,
    setShowSuccessDialog,
  }
}
