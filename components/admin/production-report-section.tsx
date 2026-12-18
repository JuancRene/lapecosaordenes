"use client"

import { useState, useEffect, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ArrowLeft, BarChart3, Calendar, Printer, Package, Users, RefreshCw, FileText } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Checkbox } from "@/components/ui/checkbox"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { formatAddress } from "@/lib/utils"
import { Calendar as DayCalendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

const toLocalDateString = (date: Date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

const parseLocalDateString = (dateStr: string) => {
  const [year, month, day] = dateStr.split("-").map(Number)
  return new Date(year, month - 1, day)
}

const formatSummaryDate = (dateStr: string) => {
  const [year, month, day] = dateStr.split("-")
  return `${day}/${month}/${year}`
}

const getHourFromDate = (dateString: string | null | undefined): number => {
  if (!dateString) return 0

  // Extraer hora del string ISO directamente sin conversión
  // Las horas en la base de datos ya están en hora local Argentina
  if (dateString.includes("T")) {
    const timePart = dateString.split("T")[1]
    if (timePart) {
      const [hours] = timePart.split(":")
      const localHours = Number.parseInt(hours, 10)
      return localHours
    }
  }

  return 0
}

const isMorningShift = (order: {
  fecha_retiro?: string | null
  fecha_envio?: string | null
  tipo_pedido?: string
}): boolean => {
  // Usar fecha_retiro y sincronizar con el rango del API (5:00 - 13:59)
  const fecha = order.fecha_retiro || order.fecha_envio
  if (!fecha) return false
  const hour = getHourFromDate(fecha)
  console.log(
    `[v0] isMorningShift - tipo: ${order.tipo_pedido}, fecha: ${fecha}, extracted hour: ${hour}, result: ${hour >= 5 && hour < 14}`,
  )
  return hour >= 5 && hour < 14
}

const isAfternoonShift = (order: {
  fecha_retiro?: string | null
  fecha_envio?: string | null
  tipo_pedido?: string
}): boolean => {
  // Usar fecha_retiro y sincronizar con el rango del API (17:00 - 21:59)
  const fecha = order.fecha_retiro || order.fecha_envio
  if (!fecha) return false
  const hour = getHourFromDate(fecha)
  console.log(
    `[v0] isAfternoonShift - tipo: ${order.tipo_pedido}, fecha: ${fecha}, extracted hour: ${hour}, result: ${hour >= 17 && hour < 22}`,
  )
  return hour >= 17 && hour < 22
}

// </CHANGE>

interface ProductionItem {
  producto_nombre: string
  categoria: string
  tipo_precio: string
  total_cantidad: number
  total_peso: number
  unidad: string // Added to ProductionItem
  observaciones?: string | null // Added for detailed products
  // ADDED: Para el reporte de produccion por producto
  cantidad?: number // Added for use in groupedData
  numero_pedido?: number // Added for use in groupedData
  vendido_por_unidad?: boolean // Added for quantity formatting logic
  unidad_venta?: string // Added for quantity formatting logic
}

interface OrderItem {
  producto_nombre: string
  cantidad: number
  tipo_precio: string
  observaciones: string | null
  categoria?: string // Added for filtering
  producto_categoria?: string // Added for filtering
  // removendo detalle ya que usamos observaciones
  unidad_venta?: string // Added for detailed product quantity formatting
  nombre_producto?: string // Added for convenience in print
  detalle_producto?: string // Added for convenience in print
  vendido_por_unidad?: boolean // Added for quantity formatting logic
}

interface Order {
  id_pedido: number
  nombre_cliente: string
  apellido_cliente?: string // Added for formatting
  telefono_cliente: string | null
  direccion_cliente: string | null
  calle_cliente?: string | null // Added for formatAddress
  numero_calle_cliente?: string | null // Added for formatAddress
  piso_cliente?: string | null // Added for formatAddress
  departamento_cliente?: string | null // Added for formatAddress
  fecha_retiro: string
  fecha_envio?: string // Added for consistency with filteredOrders
  tipo_pedido: string
  observaciones: string | null
  items: OrderItem[]
  estado: string
}

// Added for type safety when using formatClientName
interface OrderWithDetails extends Order {}

interface ProductionReportSectionProps {
  onBack: () => void
}

interface ClientData {
  orders: Order[]
  products: Map<string, { item: OrderItem; quantity: number }>
}

interface DetailedProductData {
  [category: string]: {
    [product: string]: {
      id_pedido: number
      cantidad: number
      tipo_precio: string
      observaciones: string | null
      vendido_por_unidad?: boolean // Added for quantity formatting logic
      unidad_venta?: string // Added for quantity formatting logic
    }[]
  }
}

interface SummaryData {
  [productKey: string]: {
    // productKey format: "Milanesa|unidad" or "Milanesa|peso"
    productName: string
    tipo_precio: string
    [dateShift: string]: string | number // dateShift format: "23 MAÑANA", "23 TARDE"
    total: number
    unidad_venta: string
    categoria: string
  }
}
// </CHANGE>

const printStyles = `
  <style>
    @page {
      /* Removido size: landscape para permitir paginación automática */
      margin: 10mm;
    }
    body {
      font-family: Arial, sans-serif;
      font-size: 16px;
      line-height: 1.4;
      color: #000;
    }
    h1 {
      text-align: center;
      color: #000;
      font-size: 32px;
      margin-bottom: 5px;
    }
    h2 {
      color: #000;
      font-size: 22px;
      margin-top: 10px;
      margin-bottom: 8px;
      border: 2px solid #000;
      padding: 8px;
      page-break-after: avoid;
    }
    /* Agregando clase específica para separar turnos */
    h2.shift-header {
      page-break-before: always;
      page-break-after: avoid;
    }
    h3 {
      page-break-after: avoid;
      page-break-inside: avoid;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 10px;
      border: 2px solid #000 !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    th, td {
      border: 1px solid #000 !important;
      padding: 8px;
      text-align: left;
      vertical-align: top;
      -webkit-print-color-adjust: exact !important;
      print-print-color-adjust: exact !important;
      color-adjust: exact !important;
    }
    th {
      background-color: #fff;
      font-weight: bold;
      border: 1px solid #000 !important;
    }
    tr {
      page-break-inside: avoid;
    }
    .client-name {
      font-weight: bold;
      font-size: 16px;
    }
    .products-list {
      margin: 0;
      padding-left: 15px;
    }
    .observation {
      color: #000;
      font-style: italic;
      font-size: 14px;
    }
    /* Permitiendo que categorías se dividan en páginas */
    .category-section {
      page-break-inside: auto;
    }
    .page-break {
      page-break-before: always;
    }
    @media print {
      body {
        margin: 10mm;
      }
      h1 {
        page-break-after: avoid;
        margin-bottom: 5px;
      }
      .header-info {
        page-break-after: avoid;
        margin-bottom: 5px;
      }
      h2 {
        page-break-after: avoid;
        margin-top: 10px;
        border: 2px solid #000 !important;
      }
      /* Forzando página nueva para cada turno */
      h2.shift-header {
        page-break-before: always;
        page-break-after: avoid;
      }
      h3 {
        page-break-after: avoid;
        page-break-inside: avoid;
      }
      table {
        page-break-inside: auto;
        margin-top: 5px;
        border: 2px solid #000 !important;
        -webkit-print-color-adjust: exact !important;
        print-print-color-adjust: exact !important;
        color-adjust: exact !important;
      }
      tbody {
        page-break-inside: auto;
      }
      tr {
        page-break-inside: avoid;
        page-break-after: auto;
      }
      th, td {
        border: 1px solid #000 !important;
        -webkit-print-color-adjust: exact !important;
        print-print-color-adjust: exact !important;
        color-adjust: exact !important;
      }
      thead {
        display: table-header-group;
      }
      /* Permitiendo que categorías se dividan */
      .category-section {
        page-break-inside: auto;
      }
    }
  </style>
`

export default function ProductionReportSection({ onBack }: ProductionReportSectionProps) {
  const [clientSortOrder, setClientSortOrder] = useState<"name" | "id">("name")
  const [selectedDate, setSelectedDate] = useState<string>("")
  const [productionData, setProductionData] = useState<ProductionItem[]>([])
  const [ordersData, setOrdersData] = useState<Order[]>([])
  const [loading, setLoading] = useState(false)
  const [totalOrders, setTotalOrders] = useState(0)
  const [activeTab, setActiveTab] = useState("products")
  const [selectedClient, setSelectedClient] = useState<string>("")
  const [selectedStatus, setSelectedStatus] = useState<string>("pendiente") // Updated initial value
  const [showPrintDialog, setShowPrintDialog] = useState(false)
  const [printShift, setPrintShift] = useState<"morning" | "afternoon" | "both">("both")
  const [productShift, setProductShift] = useState<"morning" | "afternoon" | "both">("both")
  const [showProductSelectionDialog, setShowProductSelectionDialog] = useState(false)
  const [productFilterType, setProductFilterType] = useState<"all" | "categories" | "individual">("all")
  const [selectedCategories, setSelectedCategories] = useState<string[]>([])
  const [selectedProducts, setSelectedProducts] = useState<string[]>([])
  // ADDED: Agregar estados para filters de "Productos Detallados"
  const [showDetailedSelectionDialog, setShowDetailedSelectionDialog] = useState(false)
  // CHANGE: Cambiar el estado de detailedFilterType para usar "individual" en lugar de "clients"
  const [detailedFilterType, setDetailedFilterType] = useState<"all" | "categories" | "individual">("all")
  const [detailedSelectedCategories, setDetailedSelectedCategories] = useState<string[]>([])
  // CHANGE: Reemplazar detailedSelectedClients por detailedSelectedProducts
  const [detailedSelectedProducts, setDetailedSelectedProducts] = useState<string[]>([])

  // ADDED: Agregar estados para filters de "Por Clientes"
  const [showClientsSelectionDialog, setShowClientsSelectionDialog] = useState(false)
  const [clientsFilterType, setClientsFilterType] = useState<"all" | "categories" | "clients" | "products">("all")
  const [clientsSelectedCategories, setClientsSelectedCategories] = useState<string[]>([])
  const [clientsSelectedClients, setClientsSelectedClients] = useState<string[]>([])
  const [clientsSelectedProducts, setClientsSelectedProducts] = useState<string[]>([])
  const { toast } = useToast()

  const [detailedProductsData, setDetailedProductsData] = useState<DetailedProductData>({})

  // ADDED: Mantener un estado para el turno seleccionado en el reporte completo
  const [selectedShift, setSelectedShift] = useState<"morning" | "afternoon" | "both">("both")

  // Added state for refreshing
  const [isRefreshing, setIsRefreshing] = useState(false)
  // </CHANGE>

  const [clientFilterType, setClientFilterType] = useState<"all" | "categories" | "individual">("all")
  const [clientSelectedCategories, setClientSelectedCategories] = useState<string[]>([])
  const [clientSelectedProducts, setClientSelectedProducts] = useState<string[]>([])
  const [showClientSelectionDialog, setShowClientSelectionDialog] = useState(false)
  // </CHANGE>

  const [selectedDates, setSelectedDates] = useState<string[]>([])
  const [summaryData, setSummaryData] = useState<SummaryData>({})
  const [showSummarySelectionDialog, setShowSummarySelectionDialog] = useState(false)
  const [summaryFilterType, setSummaryFilterType] = useState<"all" | "categories" | "products">("all")
  const [summarySelectedCategories, setSummarySelectedCategories] = useState<string[]>([])
  const [summarySelectedProducts, setSummarySelectedProducts] = useState<string[]>([])
  // </CHANGE>

  const formatDate = (dateString: string | null | undefined): string => {
    if (!dateString) return "No especificada"
    const date = new Date(dateString)
    if (isNaN(date.getTime())) return "No especificada"
    return date.toLocaleDateString("es-AR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    })
  }

  const formatTime = (dateString: string | null | undefined): string => {
    if (!dateString) return "No especificada"

    // Extraer hora directamente del string sin conversión
    const timeMatch = dateString.match(/(\d{2}):(\d{2})/)
    if (timeMatch) {
      return `${timeMatch[1]}:${timeMatch[2]}`
    }

    return "No especificada"
  }

  const formatDateForDisplay = (dateString: string) => {
    if (!dateString) return ""
    const [year, month, day] = dateString.split("-")
    return new Date(Number.parseInt(year), Number.parseInt(month) - 1, Number.parseInt(day)).toLocaleDateString("es-AR")
  }

  // Helper function for formatting date and time for the printout
  const formatDateTimeForDisplay = (date: Date): string => {
    return date.toLocaleString("es-AR", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
  }

  const formatClientName = (order: OrderWithDetails) => {
    if (order.apellido_cliente && order.nombre_cliente) {
      return `${order.apellido_cliente}, ${order.nombre_cliente}`
    }

    const fullName = order.nombre_cliente
    if (!fullName) return ""

    // Split the full name into words
    const nameParts = fullName.trim().split(/\s+/)

    if (nameParts.length === 1) {
      // If only one word, return as-is
      return fullName
    }

    // Assume last word(s) are the apellido (last name)
    // For "Juan Froni" -> "Froni, Juan"
    // For "Juan Francisco Rubbatino" -> "Rubbatino, Juan Francisco"
    const apellido = nameParts[nameParts.length - 1]
    const nombre = nameParts.slice(0, -1).join(" ")

    return `${apellido}, ${nombre}`
  }

  const printHTML = (content: string) => {
    console.log("[v0] printHTML called with content length:", content.length)

    const printWindow = window.open("", "_blank", "width=800,height=600")

    if (printWindow) {
      printWindow.document.open()
      printWindow.document.write(`
        <html>
          <head>
            <title>Reporte</title>
            <meta charset="utf-8">
            ${printStyles}
          </head>
          <body>
            ${content}
          </body>
        </html>
      `)
      printWindow.document.close()

      console.log("[v0] Print window opened, waiting for content to load...")

      // Esperar a que el contenido se cargue completamente
      printWindow.onload = () => {
        console.log("[v0] Print window loaded, waiting for images...")

        const images = printWindow.document.getElementsByTagName("img")
        const imagePromises = Array.from(images).map((img) => {
          if (img.complete) return Promise.resolve()
          return new Promise((resolve) => {
            img.onload = resolve
            img.onerror = resolve
          })
        })

        Promise.all(imagePromises).then(() => {
          console.log("[v0] All images loaded, waiting for layout...")

          // Esperar a que el layout esté completamente calculado
          setTimeout(() => {
            console.log("[v0] Layout ready, opening print dialog...")
            printWindow.focus()

            setTimeout(() => {
              printWindow.print()

              // Cerrar la ventana después de un delay
              setTimeout(() => {
                console.log("[v0] Closing print window...")
                printWindow.close()
              }, 500)
            }, 1000)
          }, 1000)
        })
      }
    } else {
      console.error("[v0] Failed to open print window - popup blocker?")
      toast({
        title: "Error",
        description: "No se pudo abrir la ventana de impresión. Verifica que los popups estén permitidos.",
        variant: "destructive",
      })
    }
  }
  // </CHANGE>

  useEffect(() => {
    const today = new Date()
    const dateString = today.toISOString().split("T")[0]
    setSelectedDate(dateString)
    fetchProductionData(dateString)
    fetchOrdersData(dateString)
    fetchDetailedProductsData(dateString)

    const interval = setInterval(() => {
      if (selectedDate && selectedDate.match(/^\d{4}-\d{2}-\d{2}$/)) {
        fetchProductionData(selectedDate, productShift)
        fetchOrdersData(selectedDate)
        fetchDetailedProductsData(selectedDate, productShift)
      }
    }, 15000)

    const handleOrdersUpdate = () => {
      console.log("[v0] Orders updated event received, refreshing production data...")
      if (selectedDate) {
        fetchProductionData(selectedDate, productShift)
        fetchOrdersData(selectedDate)
        fetchDetailedProductsData(selectedDate, productShift)
      }
    }

    const handleClientsUpdate = () => {
      console.log("[v0] Clients updated event received, refreshing production data...")
      if (selectedDate) {
        fetchProductionData(selectedDate, productShift)
        fetchOrdersData(selectedDate)
        fetchDetailedProductsData(selectedDate, productShift)
      }
    }

    const handleFocus = () => {
      console.log("[v0] Window focused, refreshing production data...")
      if (selectedDate && selectedDate.match(/^\d{4}-\d{2}-\d{2}$/)) {
        fetchProductionData(selectedDate, productShift)
        fetchOrdersData(selectedDate)
        fetchDetailedProductsData(selectedDate, productShift)
      }
    }

    window.addEventListener("ordersUpdated", handleOrdersUpdate)
    window.addEventListener("clientsUpdated", handleClientsUpdate)
    window.addEventListener("focus", handleFocus)

    return () => {
      clearInterval(interval)
      window.removeEventListener("ordersUpdated", handleOrdersUpdate)
      window.removeEventListener("clientsUpdated", handleClientsUpdate)
      window.removeEventListener("focus", handleFocus)
    }
  }, [])

  useEffect(() => {
    if (selectedDate) {
      if (selectedDate.match(/^\d{4}-\d{2}-\d{2}$/)) {
        fetchProductionData(selectedDate, productShift)
        fetchOrdersData(selectedDate)
        fetchDetailedProductsData(selectedDate, productShift)
        // Llamar fetchSummaryData al cambiar la fecha seleccionada si hay alguna fecha seleccionada
        if (selectedDates.length > 0) {
          fetchSummaryData([...selectedDates, selectedDate].filter(Boolean).sort())
        }
        // </CHANGE>
      }
    }
  }, [selectedDate])

  const fetchProductionData = async (date: string, shift: "morning" | "afternoon" | "both" = "both") => {
    if (!date || !date.match(/^\d{4}-\d{2}-\d{2}$/)) {
      console.error("[v0] Invalid date format:", date)
      return
    }

    setLoading(true)
    try {
      const shiftParam = shift !== "both" ? `&shift=${shift}` : ""
      const response = await fetch(`/api/admin/production-report?date=${date}${shiftParam}`)
      if (!response.ok) throw new Error("Error al cargar el reporte")

      const data = await response.json()
      setProductionData(data.items || [])
      setTotalOrders(data.totalOrders || 0)
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo cargar el reporte de producción",
        variant: "destructive",
      })
      setProductionData([])
      setTotalOrders(0)
    } finally {
      setLoading(false)
    }
  }

  const fetchOrdersData = async (date: string) => {
    if (!date || !date.match(/^\d{4}-\d{2}-\d{2}$/)) {
      console.error("[v0] Invalid date format:", date)
      return
    }

    try {
      const response = await fetch(`/api/admin/production-report/detailed?date=${date}`)

      if (!response.ok) throw new Error("Error al cargar pedidos")

      const data = await response.json()
      setOrdersData(data.orders || [])
    } catch (error) {
      console.error("[v0] Error fetching orders:", error)
      setOrdersData([])
    }
  }

  const fetchDetailedProductsData = async (date: string, shift: "morning" | "afternoon" | "both" = "both") => {
    if (!date || !date.match(/^\d{4}-\d{2}-\d{2}$/)) {
      console.error("[v0] Invalid date format:", date)
      return
    }

    try {
      const shiftParam = shift !== "both" ? `&shift=${shift}` : ""
      const response = await fetch(`/api/admin/production-report/detailed?date=${date}${shiftParam}`)
      const data = await response.json()
      const orders = data.orders || []

      const organized: DetailedProductData = {}

      orders.forEach((order: Order) => {
        order.items.forEach((item: OrderItem) => {
          // Specify type for item
          // Obtener categoría directamente del item delpedido
          const category = item.categoria || "Sin categoría"

          if (!organized[category]) {
            organized[category] = {}
          }

          const productName = item.producto_nombre

          if (!organized[category][productName]) {
            organized[category][productName] = []
          }

          // Format quantity based on unidad_venta
          let quantityStr = ""
          if (item.unidad_venta === "kg") {
            quantityStr = `${item.cantidad}kg`
          } else if (item.unidad_venta === "u") {
            quantityStr = `${item.cantidad}u`
          } else {
            quantityStr = `${item.cantidad}`
          }

          organized[category][productName].push({
            id_pedido: order.id_pedido, // Use id_pedido from order
            cantidad: item.cantidad || 0, // Ensure quantity is a number
            tipo_precio: item.tipo_precio || "", // Add tipo_precio
            observaciones: item.observaciones, // Add observaciones
            vendido_por_unidad: item.vendido_por_unidad, // Add for quantity formatting
            unidad_venta: item.unidad_venta, // Add for quantity formatting
          })
        })
      })
      setDetailedProductsData(organized)
    } catch (error) {
      console.error("Error loading detailed products:", error)
      setDetailedProductsData({})
    }
  }

  // START: UPDATED FUNCTION
  const fetchSummaryData = async (dates: string[]) => {
    if (dates.length === 0) return

    setLoading(true)
    try {
      console.log("[v0] fetchSummaryData - Dates received:", dates)
      // </CHANGE>
      const summary: SummaryData = {}

      for (const date of dates) {
        const response = await fetch(`/api/admin/production-report/detailed?date=${date}`)
        if (!response.ok) continue

        const data = await response.json()
        const orders = data.orders || []
        const dayNum = Number.parseInt(date.split("-")[2], 10)

        console.log(`[v0] Processing date string: "${date}", extracted day: ${dayNum}`)
        // </CHANGE>
        console.log(`[v0] Processing date ${date} (day ${dayNum}), total orders: ${orders.length}`)

        const morningOrders = orders.filter((order: Order) => {
          const hora = getHourFromDate(order.fecha_retiro || order.fecha_envio)
          const isMorning = hora >= 0 && hora <= 14
          console.log(`[v0] Order fecha_retiro: ${order.fecha_retiro}, hora: ${hora}, isMorning: ${isMorning}`)
          return isMorning
        })

        const afternoonOrders = orders.filter((order: Order) => {
          const hora = getHourFromDate(order.fecha_retiro || order.fecha_envio)
          const isAfternoon = hora >= 15 && hora <= 23
          console.log(`[v0] Order fecha_retiro: ${order.fecha_retiro}, hora: ${hora}, isAfternoon: ${isAfternoon}`)
          return isAfternoon
        })

        console.log(
          `[v0] Day ${dayNum}: ${morningOrders.length} morning orders, ${afternoonOrders.length} afternoon orders`,
        )

        morningOrders.forEach((order: Order) => {
          order.items.forEach((item: OrderItem) => {
            const saleUnit = item.vendido_por_unidad
            ? "unidad"
            : item.unidad_venta === "u"
              ? "unidad"
              : item.unidad_venta || (item.tipo_precio === "peso" ? "kg" : "unidad")
          const productKey = `${item.producto_nombre}|${saleUnit}`

            if (!summary[productKey]) {
              summary[productKey] = {
                productName: item.producto_nombre,
                tipo_precio: item.tipo_precio || "unidad",
                total: 0,
                unidad_venta: saleUnit,
                categoria: item.categoria || "Sin categoría",
              }
            }
            const dateShiftKey = `${dayNum} MAÑANA`
            summary[productKey][dateShiftKey] =
              ((summary[productKey][dateShiftKey] as number) || 0) + (item.cantidad || 0)
            summary[productKey].total += item.cantidad || 0
          })
        })

        afternoonOrders.forEach((order: Order) => {
          order.items.forEach((item: OrderItem) => {
            const saleUnit = item.vendido_por_unidad
            ? "unidad"
            : item.unidad_venta === "u"
              ? "unidad"
              : item.unidad_venta || (item.tipo_precio === "peso" ? "kg" : "unidad")
          const productKey = `${item.producto_nombre}|${saleUnit}`

            if (!summary[productKey]) {
              summary[productKey] = {
                productName: item.producto_nombre,
                tipo_precio: item.tipo_precio || "unidad",
                total: 0,
                unidad_venta: saleUnit,
                categoria: item.categoria || "Sin categoría",
              }
            }
            const dateShiftKey = `${dayNum} TARDE`
            summary[productKey][dateShiftKey] =
              ((summary[productKey][dateShiftKey] as number) || 0) + (item.cantidad || 0)
            summary[productKey].total += item.cantidad || 0
          })
        })
      }

      setSummaryData(summary)
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo cargar el reporte de resumen",
        variant: "destructive",
      })
      setSummaryData({})
    } finally {
      setLoading(false)
    }
  }
  // END: UPDATED FUNCTION
  // </CHANGE>
  // </CHANGE>

  const handleDateChange = (date: string) => {
    setSelectedDate(date)
    // Removed redundant fetches, handled by the new useEffect
  }

  const handleProductShiftChange = (shift: "morning" | "afternoon" | "both") => {
    setProductShift(shift)
    fetchProductionData(selectedDate, shift)
    fetchDetailedProductsData(selectedDate, shift)
  }

  const handleOpenProductSelection = () => {
    setProductFilterType("all")
    setSelectedCategories([])
    setSelectedProducts([])
    setShowProductSelectionDialog(true)
  }

  const handleCategoryToggle = (category: string) => {
    setSelectedCategories((prev) =>
      prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category],
    )
  }

  const handleProductToggle = (productName: string) => {
    setSelectedProducts((prev) =>
      prev.includes(productName) ? prev.filter((p) => p !== productName) : [...prev, productName],
    )
  }

  const handlePrintProductsByShift = async () => {
    let filteredData = productionData

    // Aplicar filtros según la selección
    if (productFilterType === "categories" && selectedCategories.length > 0) {
      filteredData = productionData.filter((item) => selectedCategories.includes(item.categoria))
    } else if (productFilterType === "individual" && selectedProducts.length > 0) {
      filteredData = productionData.filter((item) => selectedProducts.includes(item.producto_nombre))
    }

    if (filteredData.length === 0) {
      toast({
        title: "Sin productos",
        description: "No hay productos seleccionados para imprimir",
        variant: "destructive",
      })
      return
    }

    // Generar el contenido HTML según el turno seleccionado
    let printContent = ""

    if (productShift === "both") {
      // Necesitamos obtener datos separados por turno desde el API
      try {
        setLoading(true)

        // Fetch morning data
        const morningResponse = await fetch(`/api/admin/production-report?date=${selectedDate}&shift=morning`)
        if (!morningResponse.ok) throw new Error("Error al cargar datos de mañana")
        const morningData = await morningResponse.json()

        // Fetch afternoon data
        const afternoonResponse = await fetch(`/api/admin/production-report?date=${selectedDate}&shift=afternoon`)
        if (!afternoonResponse.ok) throw new Error("Error al cargar datos de tarde")
        const afternoonData = await afternoonResponse.json()

        setLoading(false)

        // Aplicar los mismos filtros a ambos turnos
        let morningFiltered = morningData.items || []
        let afternoonFiltered = afternoonData.items || []

        if (productFilterType === "categories" && selectedCategories.length > 0) {
          morningFiltered = morningFiltered.filter((item: ProductionItem) =>
            selectedCategories.includes(item.categoria),
          )
          afternoonFiltered = afternoonFiltered.filter((item: ProductionItem) =>
            selectedCategories.includes(item.categoria),
          )
        } else if (productFilterType === "individual" && selectedProducts.length > 0) {
          morningFiltered = morningFiltered.filter((item: ProductionItem) =>
            selectedProducts.includes(item.producto_nombre),
          )
          afternoonFiltered = afternoonFiltered.filter((item: ProductionItem) =>
            selectedProducts.includes(item.producto_nombre),
          )
        }

        const dateFormatted = formatDateForDisplay(selectedDate)

        // Generar contenido para mañana
        if (morningFiltered.length > 0) {
          printContent += generateProductsPrintContentByShift(morningFiltered, `${dateFormatted} - MAÑANA`, false)
        }

        // Generar contenido para tarde con page break
        if (afternoonFiltered.length > 0) {
          // Agregamos un separador de página si hay contenido previo
          if (printContent) {
            printContent = printContent.replace("</body>", '<div class="page-break"></div></body>')
          }
          printContent += generateProductsPrintContentByShift(afternoonFiltered, `${dateFormatted} - TARDE`, true)
        }

        if (!printContent) {
          toast({
            title: "Sin datos",
            description: "No hay datos de producción para los turnos seleccionados",
            variant: "destructive",
          })
          return
        }
      } catch (error) {
        setLoading(false)
        toast({
          title: "Error",
          description: "No se pudieron cargar los datos de producción por turno",
          variant: "destructive",
        })
        return
      }
    } else {
      // Un solo turno
      const dateFormatted = formatDateForDisplay(selectedDate)
      const shiftLabel = productShift === "morning" ? `${dateFormatted} - MAÑANA` : `${dateFormatted} - TARDE`
      printContent = generateProductsPrintContentByShift(filteredData, shiftLabel, false)
    }

    if (!printContent) {
      toast({
        title: "Sin datos",
        description: "No hay datos de producción para imprimir",
        variant: "destructive",
      })
      return
    }

    printHTML(printContent)
    setShowProductSelectionDialog(false)
  }
  // </CHANGE>

  const formatQuantityNumber = (item: any): string => {
    // Si vendido_por_unidad es true, mostrar número entero
    if (item.vendido_por_unidad) {
      return Math.round(item.total_cantidad || 0).toString()
    }

    // Si es por peso/kg, mostrar con decimales
    if (item.unidad === "kg" || item.unidad === "peso" || item.tipo_precio === "peso") {
      return (item.total_cantidad || 0).toFixed(2)
    }

    // Si es por unidad, mostrar número entero
    return Math.round(item.total_cantidad || 0).toString()
  }

  const formatQuantity = (item: ProductionItem) => {
    console.log("[v0] formatQuantity called:", {
      nombre: item.producto_nombre,
      vendido_por_unidad: item.vendido_por_unidad,
      unidad: item.unidad,
      tipo_precio: item.tipo_precio,
      total_cantidad: item.total_cantidad,
    })

    // La unidad guardada en el detalle prevalece sobre el tipo de precio del producto.
    if (item.vendido_por_unidad || item.unidad === "unidad" || item.unidad === "u") {
      return `${Math.round(item.total_cantidad || 0)} unidades`
    }

    if (item.unidad === "kg" || item.unidad === "peso") {
      return `${(item.total_cantidad || 0).toFixed(2)} kg`
    }

    // Fallback al tipo de precio solo cuando el detalle no especifica unidad.
    return item.tipo_precio === "peso"
      ? `${(item.total_cantidad || 0).toFixed(2)} kg`
      : `${Math.round(item.total_cantidad || 0)} unidades`
  }

  const formatOrderQuantity = (item: OrderItem) => {
    console.log("[v0] formatOrderQuantity called:", {
      producto: item.producto_nombre,
      vendido_por_unidad: item.vendido_por_unidad,
      unidad_venta: item.unidad_venta,
      tipo_precio: item.tipo_precio,
      cantidad: item.cantidad,
    })

    // Si vendido_por_unidad es true, siempre mostrar como unidad
    if (item.vendido_por_unidad) {
      return `${Math.round(item.cantidad || 0)} unidades`
    }

    // Usar unidad_venta primero si está disponible
    if (item.unidad_venta === "kg") {
      return `${(item.cantidad || 0).toFixed(2)} kg`
    } else if (item.unidad_venta === "unidad" || item.unidad_venta === "u") {
      return `${Math.round(item.cantidad || 0)} unidades`
    } else {
      // Fallback a tipo_precio
      if (item.tipo_precio === "peso") {
        return `${(item.cantidad || 0).toFixed(2)} kg`
      } else {
        return `${Math.round(item.cantidad || 0)} unidades`
      }
    }
  }

  const uniqueClients = useMemo(() => {
    const clientSet = new Set<string>()
    ordersData.forEach((order) => {
      const formattedName =
        order.apellido_cliente && order.nombre_cliente
          ? `${order.apellido_cliente}, ${order.nombre_cliente}`
          : order.nombre_cliente
      clientSet.add(formattedName)
    })
    return Array.from(clientSet).sort()
  }, [ordersData])

  const uniqueProducts = useMemo(() => {
    const productSet = new Set<string>()
    ordersData.forEach((order) => {
      if (order.items && Array.isArray(order.items)) {
        order.items.forEach((item) => {
          if (item.producto_nombre) {
            // Incluir observaciones en el nombre único si existen
            const productKey = item.observaciones
              ? `${item.producto_nombre} (${item.observaciones})`
              : item.producto_nombre
            productSet.add(productKey)
          }
        })
      }
    })
    return productSet.size
  }, [ordersData])

  const uniqueCategories = useMemo(() => {
    const catSet = new Set<string>()
    ordersData.forEach((order) => {
      if (order.items && Array.isArray(order.items)) {
        order.items.forEach((item) => {
          if (item.categoria) {
            catSet.add(item.categoria)
          } else if (item.producto_categoria) {
            catSet.add(item.producto_categoria)
          }
        })
      }
    })
    return Array.from(catSet)
  }, [ordersData])

  const filteredOrders = useMemo(() => {
    return ordersData.filter((order) => {
      const dateValue = order.fecha_retiro || order.fecha_envio
      if (!dateValue) return false
      const orderDate = new Date(dateValue)

      // Extract just the date part in format YYYY-MM-DD from the order's date
      const orderDateString = orderDate.toISOString().split("T")[0]

      // Compare with selectedDate which is already in YYYY-MM-DD format
      const dateMatch = orderDateString === selectedDate

      // Filter by client name
      const clientMatch =
        selectedClient === "" || order.nombre_cliente.toLowerCase().includes(selectedClient.toLowerCase())

      // Filter by status
      const statusMatch = selectedStatus === "all" || order.estado.toLowerCase() === selectedStatus.toLowerCase()

      return dateMatch && clientMatch && statusMatch
    })
  }, [ordersData, selectedDate, selectedClient, selectedStatus])

  const morningOrders = useMemo(() => {
    return filteredOrders.filter((order) => {
      const hour = getHourFromDate(order.fecha_retiro || order.fecha_envio)
      return hour >= 5 && hour < 14
    })
  }, [filteredOrders])

  const afternoonOrders = useMemo(() => {
    return filteredOrders.filter((order) => {
      const hour = getHourFromDate(order.fecha_retiro || order.fecha_envio)
      return hour >= 17 && hour < 22
    })
  }, [filteredOrders])

  const allOrders = useMemo(() => {
    // 1. Filtrar por turno
    const filteredByShift = filteredOrders.filter((order) => {
      if (productShift === "both") return true
      const dateTime = order.fecha_retiro || order.fecha_envio
      if (!dateTime) return false
      return productShift === "morning" ? isMorningShift(order) : isAfternoonShift(order)
    })

    // 2. Ordenar según la elección del usuario
    return [...filteredByShift].sort((a, b) => {
      if (clientSortOrder === "name") {
        // Ordenar por Apellido (o nombre)
        const nameA = (a.apellido_cliente || a.nombre_cliente || "").toLowerCase()
        const nameB = (b.apellido_cliente || b.nombre_cliente || "").toLowerCase()
        return nameA.localeCompare(nameB, "es", { sensitivity: "base" })
      } else {
        // Ordenar por Número de Pedido (ID)
        return a.id_pedido - b.id_pedido
      }
    })
  }, [filteredOrders, productShift, clientSortOrder]) // Importante: agregamos clientSortOrder aquí

  const handlePrintOrder = (order: Order) => {
    const printContent = generateOrderPrintContent(order)
    printHTML(printContent)
  }

  const generateOrderPrintContent = (order: Order) => {
    const deliveryDate = formatDate(order.fecha_retiro || order.fecha_envio || "")
    const deliveryTime = formatTime(order.fecha_retiro || order.fecha_envio || "")

    const filteredItems = order.items.filter((item) => {
      // Verificar si el item tiene información del producto
      const productId = (item as any).id_producto || (item as any).produto?.id_producto
      return productId !== 999
    })

    const direccion = formatAddress(
      order.calle_cliente,
      order.numero_calle_cliente,
      order.piso_cliente,
      order.departamento_cliente,
    )

    let content = `
      <h1>PEDIDO #${order.id_pedido}</h1>
      <div class="order-info">
        <div class="info-row">
          <span class="label">Cliente:</span> ${formatClientName(order)}
        </div>
        <div class="info-row">
          <span class="label">Tipo:</span> ${order.tipo_pedido === "retiro" ? "RETIRO EN LOCAL" : "ENVÍO A DOMICILIO"}
        </div>
        <div class="info-row">
          <span class="label">Fecha de Entrega:</span> ${deliveryDate}
        </div>
        <div class="info-row">
          <span class="label">Hora de Entrega:</span> ${deliveryTime}
        </div>
        <div class="info-row">
          <span class="label">Teléfono:</span> ${order.telefono_cliente || "-"}
        </div>
        <div class="info-row">
          <span class="label">Dirección:</span> ${direccion || "-"}
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th>Producto</th>
            <th style="text-align: center;">Cantidad</th>
            <th>Observaciones</th>
          </tr>
        </thead>
        <tbody>
    `

    filteredItems.forEach((item) => {
      content += `
        <tr>
          <td><strong>${item.producto_nombre}</strong></td>
          <td style="text-align: center; font-size: 18px; font-weight: bold;">${formatOrderQuantity(item)}</td>
          <td>${item.observaciones || "-"}</td>
        </tr>
      `
    })

    content += `
        </tbody>
      </table>
    `

    if (order.observaciones) {
      content += `
        <div class="observations">
          <strong>⚠️ Observaciones del pedido:</strong> ${order.observaciones}
        </div>
      `
    }

    content += `
      <div style="margin-top: 30px; text-align: center; color: #666; font-size: 14px;">
        Generado: ${new Date().toLocaleString("es-AR")}
      </div>
    `

    return content
  }

  const generateProductsPrintContent = () => {
    const dateFormatted = formatDateForDisplay(selectedDate)
    const shiftText = productShift === "morning" ? "MAÑANA" : productShift === "afternoon" ? "TARDE" : "AMBOS TURNOS"

    let content = `
      <h1 style="text-align: center; margin-bottom: 5px;">REPORTE DE PRODUCCION TOTAL</h1>
      <h2 style="text-align: center; font-size: 32px; font-weight: bold; margin: 10px 0;">${dateFormatted} ${shiftText}</h2>
    `

    if (productionData.length === 0) {
      content += `<p>No hay productos para producir en esta fecha.</p>`
    } else {
      const groupedData = productionData.reduce(
        (acc, item) => {
          if (!acc[item.categoria]) {
            acc[item.categoria] = []
          }
          acc[item.categoria].push(item)
          return acc
        },
        {} as Record<string, ProductionItem[]>,
      )

      Object.entries(groupedData).forEach(([category, items]) => {
        content += `
          <div style="margin-bottom: 30px; page-break-inside: avoid;">
            <h3 style="text-align: center; padding: 8px; background-color: #000; color: #fff; font-size: 24px; margin-bottom: 10px;">${category.toUpperCase()}</h3>
            <table style="width: 100%; border-collapse: collapse; border: 2px solid #000;">
              <thead>
                <tr>
                  <th style="border: 1px solid #000; padding: 8px; text-align: left; background-color: #f0f0f0;">Producto</th>
                  <th style="border: 1px solid #000; padding: 8px; text-align: center; background-color: #f0f0f0; width: 150px;">Cantidad</th>
                  <th style="border: 1px solid #000; padding: 8px; text-align: left; background-color: #f0f0f0; width: 200px;">Detalle</th>
                </tr>
              </thead>
              <tbody>
        `

        items.forEach((item) => {
          content += `
            <tr>
              <td style="border: 1px solid #000; padding: 8px; vertical-align: top;">${item.producto_nombre}</td>
              <td style="border: 1px solid #000; padding: 8px; text-align: center; font-weight: bold; vertical-align: top;">${formatQuantity(item)}</td>
              <td style="border: 1px solid #000; padding: 8px; vertical-align: top;">${item.observaciones || "-"}</td>
            </tr>
          `
        })

        content += `
              </tbody>
            </table>
          </div>
        `
      })
    }

    return content
  }

  const handleExport = () => {
    let csv = "Categoría,Producto,Cantidad,Tipo\n"
    productionData.forEach((item) => {
      csv += `"${item.categoria}","${item.producto_nombre}","${formatQuantity(item)}","${item.tipo_precio}"\n"`
    })

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    const url = URL.createObjectURL(blob)
    link.setAttribute("href", url)
    link.setAttribute("download", `produccion_${selectedDate}.csv`)
    link.style.visibility = "hidden"
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const groupedProducts = productionData.reduce(
    (acc, item) => {
      if (!acc[item.categoria]) {
        acc[item.categoria] = []
      }
      acc[item.categoria].push(item)
      return acc
    },
    {} as Record<string, ProductionItem[]>,
  )

  // Helper functions to determine shift based on time

  // </CHANGE>

  const handleManualRefresh = async () => {
    setIsRefreshing(true)
    try {
      await Promise.all([
        fetchProductionData(selectedDate, productShift),
        fetchOrdersData(selectedDate),
        fetchDetailedProductsData(selectedDate, productShift),
      ])
      toast({
        title: "Actualizado",
        description: "Datos de producción actualizados correctamente",
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Error al actualizar datos",
        variant: "destructive",
      })
    } finally {
      setIsRefreshing(false)
    }
  }
  // </CHANGE>

  const handlePrintFullReport = () => {
    console.log("[v0] handlePrintFullReport called")
    console.log("[v0] ordersData:", ordersData)
    console.log("[v0] ordersData.length:", ordersData.length)
    console.log("[v0] filteredOrders:", filteredOrders)
    console.log("[v0] filteredOrders.length:", filteredOrders.length)
    console.log("[v0] selectedDate:", selectedDate)

    const printContent = generateFullReportContent(filteredOrders) // Pass filtered orders
    printHTML(printContent)
    setShowPrintDialog(false)
  }

  const extractLastName = (order: Order): string => {
    if (order.apellido_cliente) {
      return order.apellido_cliente
    }

    const fullName = order.nombre_cliente
    if (!fullName || fullName.trim() === "") return ""
    const parts = fullName.trim().split(/\s+/)
    // Asumimos que la última palabra es el apellido
    return parts[parts.length - 1]
  }

  const groupOrdersByClient = (orders: Order[], filterCategories?: string[]): Map<string, ClientData> => {
    const sortedOrders = [...orders].sort((a, b) => {
      const apellidoA = extractLastName(a)
      const apellidoB = extractLastName(b)
      return apellidoA.localeCompare(apellidoB, "es", { sensitivity: "base" })
    })

    const clientsMap = new Map<string, ClientData>()

    sortedOrders.forEach((order) => {
      // Use order ID + client name as unique key to keep orders separate
      const clientKey = `#${order.id_pedido} - ${formatClientName(order)}`

      if (!clientsMap.has(clientKey)) {
        clientsMap.set(clientKey, {
          orders: [],
          products: new Map(),
        })
      }

      const clientData = clientsMap.get(clientKey)!
      clientData.orders.push(order)

      const itemsToProcess =
        filterCategories && filterCategories.length > 0
          ? order.items.filter((item) => {
              const itemCategory = item.categoria || item.producto_categoria || ""
              return filterCategories.includes(itemCategory)
            })
          : order.items

      itemsToProcess.forEach((item) => {
        const unit = item.vendido_por_unidad
          ? "unidad"
          : item.unidad_venta || (item.tipo_precio === "peso" ? "kg" : "unidad")
        const detail = item.observaciones ? ` (${item.observaciones})` : ""
        const key = `${item.producto_nombre}${detail}|${unit}`

        if (clientData.products.has(key)) {
          const existing = clientData.products.get(key)!
          existing.quantity += item.cantidad || 0
        } else {
          clientData.products.set(key, { item, quantity: item.cantidad || 0 })
        }
      })
    })

    return clientsMap
  }

  // START: UPDATED FUNCTION
  const generateFullReportContent = (ordersToPrint: Order[] = [], filterCategories?: string[]): string => {
    let content = `<h1>REPORTE DE PRODUCCIÓN POR CLIENTE</h1>`
    content += `<h2 style="text-align: center; margin-bottom: 20px;">${formatDateForDisplay(selectedDate)}</h2>`

    let localMorningOrders: Order[] = []
    let localAfternoonOrders: Order[] = []

    if (selectedShift === "morning") {
      localMorningOrders = ordersToPrint.filter((order) => isMorningShift(order))
    } else if (selectedShift === "afternoon") {
      localAfternoonOrders = ordersToPrint.filter((order) => isAfternoonShift(order))
    } else {
      localMorningOrders = ordersToPrint.filter((order) => isMorningShift(order))
      localAfternoonOrders = ordersToPrint.filter((order) => isAfternoonShift(order))
    }

    // Función auxiliar para ordenar dentro del reporte impreso
    const sortOrdersForPrint = (orders: Order[]) => {
      return [...orders].sort((a, b) => {
        if (clientSortOrder === "name") {
          const apellidoA = extractLastName(a)
          const apellidoB = extractLastName(b)
          return apellidoA.localeCompare(apellidoB, "es", { sensitivity: "base" })
        } else {
          return a.id_pedido - b.id_pedido // Orden por número de pedido
        }
      })
    }

    // --- SECCIÓN MAÑANA ---
    if (selectedShift === "both" || selectedShift === "morning") {
      if (localMorningOrders.length > 0) {
        const sortedMorning = sortOrdersForPrint(localMorningOrders) // APLICAMOS EL ORDEN
        content += `
          <h2 style="text-align: center; font-weight: bold; margin: 20px 0;">MAÑANA</h2>
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 30px; border: 1px solid #000;">
            <thead>
              <tr style="background-color: #f0f0f0;">
                <th style="width: 10%; border: 1px solid #000; padding: 8px; text-align: center;">ID</th>
                <th style="width: 30%; border: 1px solid #000; padding: 8px; text-align: center;">Apellido y nombre</th>
                <th style="width: 15%; border: 1px solid #000; padding: 8px; text-align: center;">Cantidad</th>
                <th style="width: 45%; border: 1px solid #000; padding: 8px; text-align: center;">Productos</th>
              </tr>
            </thead>
            <tbody>
        `

        sortedMorning.forEach((order) => {
          const clientName = formatClientName(order)
          const clientId = `#${order.id_pedido}`
          const itemsToProcess =
            filterCategories && filterCategories.length > 0
              ? order.items.filter((item) => clientsSelectedCategories.includes(item.categoria || ""))
              : order.items

          itemsToProcess.forEach((item, index) => {
            const unit = item.vendido_por_unidad ? "unidad" : item.unidad_venta === "kg" ? "kg" : "unidad"
            const formattedQuantity =
              unit === "kg" ? `${(item.cantidad || 0).toFixed(2)} kg` : `${item.cantidad || 0} u`
            const productDisplay = item.observaciones
              ? `${item.producto_nombre} <strong>(${item.observaciones})</strong>`
              : item.producto_nombre

            if (index === 0) {
              // Primera fila del pedido: incluye ID y nombre con rowspan
              content += `
            <tr>
              <td style="border: 1px solid #000; padding: 8px; text-align: center; vertical-align: middle;" rowspan="${itemsToProcess.length}">${clientId}</td>
              <td style="border: 1px solid #000; padding: 8px; text-align: left; vertical-align: middle;" rowspan="${itemsToProcess.length}">${clientName}</td>
              <td style="border: 1px solid #000; padding: 8px; text-align: center; vertical-align: middle;">${formattedQuantity}</td>
              <td style="border: 1px solid #000; padding: 8px; text-align: left; vertical-align: middle;">${productDisplay}</td>
            </tr>
              `
            } else {
              // Filas subsiguientes: solo cantidad y producto
              content += `
            <tr>
              <td style="border: 1px solid #000; padding: 8px; text-align: center; vertical-align: middle;">${formattedQuantity}</td>
              <td style="border: 1px solid #000; padding: 8px; text-align: left; vertical-align: middle;">${productDisplay}</td>
            </tr>
              `
            }
          })
          // </CHANGE>
        })
        content += `</tbody></table>`
      }
    }

    // --- SECCIÓN TARDE ---
    if (selectedShift === "both" || selectedShift === "afternoon") {
      if (localAfternoonOrders.length > 0) {
        const sortedAfternoon = sortOrdersForPrint(localAfternoonOrders) // APLICAMOS EL ORDEN
        content += `
          <h2 style="text-align: center; font-weight: bold; margin: 20px 0;">TARDE</h2>
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 30px; border: 1px solid #000;">
            <thead>
              <tr style="background-color: #f0f0f0;">
                <th style="width: 10%; border: 1px solid #000; padding: 8px; text-align: center;">ID</th>
                <th style="width: 30%; border: 1px solid #000; padding: 8px; text-align: center;">Apellido y nombre</th>
                <th style="width: 15%; border: 1px solid #000; padding: 8px; text-align: center;">Cantidad</th>
                <th style="width: 45%; border: 1px solid #000; padding: 8px; text-align: center;">Productos</th>
              </tr>
            </thead>
            <tbody>
        `

        sortedAfternoon.forEach((order) => {
          const clientName = formatClientName(order)
          const clientId = `#${order.id_pedido}`
          const itemsToProcess =
            filterCategories && filterCategories.length > 0
              ? order.items.filter((item) => clientsSelectedCategories.includes(item.categoria || ""))
              : order.items

          itemsToProcess.forEach((item, index) => {
            const unit = item.vendido_por_unidad ? "unidad" : item.unidad_venta === "kg" ? "kg" : "unidad"
            const formattedQuantity =
              unit === "kg" ? `${(item.cantidad || 0).toFixed(2)} kg` : `${item.cantidad || 0} u`
            const productDisplay = item.observaciones
              ? `${item.producto_nombre} <strong>(${item.observaciones})</strong>`
              : item.producto_nombre

            if (index === 0) {
              // Primera fila del pedido: incluye ID y nombre con rowspan
              content += `
            <tr>
              <td style="border: 1px solid #000; padding: 8px; text-align: center; vertical-align: middle;" rowspan="${itemsToProcess.length}">${clientId}</td>
              <td style="border: 1px solid #000; padding: 8px; text-align: left; vertical-align: middle;" rowspan="${itemsToProcess.length}">${clientName}</td>
              <td style="border: 1px solid #000; padding: 8px; text-align: center; vertical-align: middle;">${formattedQuantity}</td>
              <td style="border: 1px solid #000; padding: 8px; text-align: left; vertical-align: middle;">${productDisplay}</td>
            </tr>
              `
            } else {
              // Filas subsiguientes: solo cantidad y producto
              content += `
            <tr>
              <td style="border: 1px solid #000; padding: 8px; text-align: center; vertical-align: middle;">${formattedQuantity}</td>
              <td style="border: 1px solid #000; padding: 8px; text-align: left; vertical-align: middle;">${productDisplay}</td>
            </tr>
              `
            }
          })
          // </CHANGE>
        })
        content += `</tbody></table>`
      }
    }

    content += `<p style="text-align: center; margin-top: 20px; font-size: 12px; color: #666;">Generado: ${formatDateTimeForDisplay(new Date())}</p>`
    return content
  }
  // END: UPDATED FUNCTION
  // </CHANGE>
  // </CHANGE>

  const generateProductsPrintContentByShift = (
    shiftData: ProductionItem[],
    shiftLabel: string,
    forcePageBreak = false,
  ): string => {
    if (shiftData.length === 0) return ""

    let content = `
      <div style="margin-bottom: 30px;">
        <h2 class="shift-header" style="text-align: center; border: 2px solid #000; padding: 10px; margin-bottom: 20px; ${
          forcePageBreak ? "page-break-before: always !important; margin-top: 0;" : ""
        }">
          ${shiftLabel}
        </h2>
    `

    // Agrupar por categoría
    const groupedByCategory = shiftData.reduce(
      (acc, item) => {
        const category = item.categoria || "Sin categoría"
        if (!acc[category]) {
          acc[category] = []
        }
        acc[category].push(item)
        return acc
      },
      {} as { [category: string]: ProductionItem[] },
    )

    Object.entries(groupedByCategory).forEach(([category, items], index) => {
      // Modificación: Usar un formato de 3 columnas
      content += `
        <div class="category-section" style="margin-bottom: 30px;">
          <h3 style="text-align: center; padding: 10px; margin: 20px 0 10px 0; border: 2px solid #000; font-size: 20px; background-color: #000; color: #fff;">
            ${category.toUpperCase()}
          </h3>
          <table style="width: 100%; border-collapse: collapse; border: 2px solid #000;">
            <thead>
              <tr>
                <th style="border: 1px solid #000; padding: 8px; text-align: center; width: 40%;">Producto</th>
                <th style="border: 1px solid #000; padding: 8px; text-align: center; width: 30%;">Cantidad</th>
                <th style="border: 1px solid #000; padding: 8px; text-align: center; width: 30%;">Detalle</th>
              </tr>
            </thead>
            <tbody>
      `

      // Ordenar items: productos con observaciones deben ir juntos
      const sortedItems = [...items].sort((a, b) => {
        // Primero ordenar por nombre de producto
        const nameCompare = a.producto_nombre.localeCompare(b.producto_nombre)
        if (nameCompare !== 0) return nameCompare
        // Luego por observaciones (con observaciones primero que sin observaciones para agruparlos)
        const aHasObs = a.observaciones && a.observaciones.trim() !== ""
        const bHasObs = b.observaciones && b.observaciones.trim() !== ""
        if (aHasObs && !bHasObs) return -1
        if (!aHasObs && bHasObs) return 1
        return 0
      })

      sortedItems.forEach((item) => {
        const isUnit = item.vendido_por_unidad || item.tipo_precio === "unidad" || item.unidad_venta === "unidad"
        const formattedQuantity = isUnit
          ? `${Math.round(item.total_cantidad || item.cantidad || 0)} u`
          : `${(item.total_cantidad || item.cantidad || 0).toFixed(2)} kg`

        const detalle = item.observaciones && item.observaciones.trim() !== "" ? item.observaciones : "-"

        content += `
          <tr>
            <td style="border: 1px solid #000; padding: 8px; vertical-align: top;">${item.producto_nombre}</td>
            <td style="border: 1px solid #000; padding: 8px; text-align: center; vertical-align: top;">${formattedQuantity}</td>
            <td style="border: 1px solid #000; padding: 8px; text-align: center; vertical-align: top;">${detalle}</td>
          </tr>
        `
      })

      content += `
            </tbody>
          </table>
        </div>
      `
    })

    content += `</div>`
    return content
  }
  // END: UPDATED FUNCTION
  // </CHANGE>

  const generateProductionDataForOrders = (orders: Order[]): ProductionItem[] => {
    const productMap = new Map<
      string,
      {
        cantidad: number
        tipo_precio: string
        unidad_venta: string
        categoria: string
        observaciones: string
        vendido_por_unidad: boolean
      }
    >()

    orders.forEach((order) => {
      order.items.forEach((item) => {
        const productName = item.producto_nombre || item.nombre_producto || ""
        const categoria = item.categoria || item.producto_categoria || ""
        const observaciones = item.observaciones || ""
        const key = observaciones ? `${productName}|||${observaciones}` : productName

        if (productMap.has(key)) {
          const existing = productMap.get(key)!
          existing.cantidad += item.cantidad || 0
          if (item.vendido_por_unidad === true) {
            existing.vendido_por_unidad = true
            existing.unidad_venta = "unidad"
          }
        } else {
          productMap.set(key, {
            cantidad: item.cantidad || 0,
            tipo_precio: item.tipo_precio || "unidad",
            unidad_venta: item.unidad_venta || "unidad",
            categoria: categoria,
            observaciones: observaciones,
            vendido_por_unidad: item.vendido_por_unidad || false,
          })
        }
      })
    })

    return Array.from(productMap.entries()).map(([key, data]) => {
      const [productName] = key.split("|||")
      console.log("[v0] Producto agregado:", {
        nombre: productName,
        vendido_por_unidad: data.vendido_por_unidad,
        unidad_venta: data.unidad_venta,
        cantidad: data.cantidad,
      })
      return {
        producto_nombre: productName,
        total_cantidad: data.cantidad,
        total_peso: data.unidad_venta === "kg" ? data.cantidad : 0,
        cantidad: data.cantidad,
        tipo_precio: data.tipo_precio,
        unidad: data.unidad_venta,
        unidad_venta: data.unidad_venta,
        categoria: data.categoria,
        observaciones: data.observaciones,
        vendido_por_unidad: data.vendido_por_unidad,
      }
    })
  }

  const handlePrintDetailedProducts_filtered = () => {
    let filteredData = detailedProductsData

    // Apply filters based on selection
    if (detailedFilterType === "categories" && detailedSelectedCategories.length > 0) {
      const filtered: typeof detailedProductsData = {}
      detailedSelectedCategories.forEach((cat) => {
        if (detailedProductsData[cat]) {
          filtered[cat] = detailedProductsData[cat]
        }
      })
      filteredData = filtered
    } else if (detailedFilterType === "individual" && detailedSelectedProducts.length > 0) {
      // Filter by products - keep only products that are in the selected list
      const filtered: typeof detailedProductsData = {}
      Object.entries(detailedProductsData).forEach(([category, products]) => {
        const filteredProducts: typeof products = {}
        Object.entries(products).forEach(([productName, orders]) => {
          // Check if the product name (which might include observations) is in the selected list
          // This requires a more nuanced check if we want to match exactly
          if (detailedSelectedProducts.some((selectedProduct) => productName.startsWith(selectedProduct))) {
            filteredProducts[productName] = orders
          }
        })
        if (Object.keys(filteredProducts).length > 0) {
          filtered[category] = filteredProducts
        }
      })
      filteredData = filtered
    }

    if (Object.keys(filteredData).length === 0) {
      toast({
        title: "Sin productos",
        description: "No hay productos seleccionados para imprimir",
        variant: "destructive",
      })
      return
    }

    if (productShift === "both") {
      // Separar datos por turno
      const morningData: DetailedProductData = {}
      const afternoonData: DetailedProductData = {}

      Object.entries(filteredData).forEach(([category, products]) => {
        Object.entries(products).forEach(([productName, orders]) => {
          orders.forEach((order) => {
            // Necesitamos obtener la fecha/hora del pedido para determinar el turno
            // Como no tenemos la fecha en el objeto order, debemos buscarla en allOrders
            const fullOrder = allOrders.find((o) => o.id_pedido === order.id_pedido)
            if (!fullOrder) return

            const dateTime = fullOrder.fecha_retiro || fullOrder.fecha_envio
            const isMorning = isMorningShift(fullOrder) // Usar la función actualizada

            const targetData = isMorning ? morningData : afternoonData

            if (!targetData[category]) {
              targetData[category] = {}
            }
            if (!targetData[category][productName]) {
              targetData[category][productName] = []
            }
            targetData[category][productName].push(order)
          })
        })
      })

      // Generar HTML para ambos turnos
      let printContent = ""

      if (Object.keys(morningData).length > 0) {
        printContent += generateDetailedProductsReportHTML(morningData, "Mañana")
      }

      if (Object.keys(afternoonData).length > 0) {
        if (printContent) {
          // Agregar separador de página entre turnos
          printContent = printContent.replace("</body>", '<div class="page-break"></div></body>')
        }
        printContent += generateDetailedProductsReportHTML(afternoonData, "Tarde")
      }

      if (!printContent) {
        toast({
          title: "Sin datos",
          description: "No hay datos de producción para imprimir",
          variant: "destructive",
        })
        return
      }

      printHTML(printContent)
    } else {
      // Un solo turno
      const shiftLabel = productShift === "morning" ? "Mañana" : "Tarde"
      const printContent = generateDetailedProductsReportHTML(filteredData, shiftLabel)
      printHTML(printContent)
    }

    setShowDetailedSelectionDialog(false) // Close dialog after printing
  }

  const generateDetailedProductsReportHTML = (data: DetailedProductData, shiftLabel?: string) => {
    const dateFormatted = formatDateForDisplay(selectedDate)

    let html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          <title>Reporte de Producción Detallada</title>
          <style>
            @page {
              margin: 15mm;
            }
            @media print {
              body {
                margin: 0;
                padding: 0;
              }
              .page-break {
                page-break-before: always;
              }
              table {
                page-break-inside: auto;
              }
              tr {
                page-break-inside: avoid;
                page-break-after: auto;
              }
              thead {
                display: table-header-group;
              }
              .category-section {
                page-break-inside: avoid;
              }
            }
            body {
              font-family: Arial, sans-serif;
              padding: 10px;
            }
            h1 {
              text-align: center;
              margin: 5px 0;
              font-size: 24px;
              font-weight: bold;
            }
            .shift-title {
              text-align: center;
              font-size: 24px;
              font-weight: bold;
              margin: 10px 0 20px 0;
            }
            h2 {
              text-align: center;
              padding: 8px;
              margin: 15px 0 10px 0;
              border: 2px solid #000;
              font-size: 22px;
              font-weight: bold;
            }
            .product-header {
              text-align: center;
              padding: 6px;
              margin: 10px 0 0 0;
              border: 2px solid #000;
              border-bottom: none;
              font-size: 18px;
              font-weight: bold;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin: 0 0 10px 0;
              border: 2px solid #000;
            }
            th, td {
              border: 1px solid #000;
              padding: 6px;
              text-align: center;
              vertical-align: top;
            }
            th {
              background-color: #fff;
              font-weight: bold;
              font-size: 18px;
            }
            td {
              font-size: 16px;
            }
          </style>
        </head>
        <body>
          <h1>REPORTE DE PRODUCCIÓN DETALLADA</h1>
          ${shiftLabel ? `<div class="shift-title">${dateFormatted} ${shiftLabel.toUpperCase()}</div>` : `<div class="shift-title">${dateFormatted}</div>`}
    `

    const categories = Object.keys(data)
    console.log("[v0] Generating detailed report for categories:", categories)

    categories.forEach((category) => {
      const products = data[category]

      html += `
        <h2>${category.toUpperCase()}</h2>
      `

      Object.entries(products).forEach(([productName, orders]) => {
        if (!Array.isArray(orders) || orders.length === 0) {
          return
        }

        html += `
          <div class="product-header">${productName}</div>
          <table>
            <thead>
              <tr>
                <th style="width: 20%;">ID</th>
                <th style="width: 30%;">Cantidad</th>
                <th style="width: 50%;">Detalle</th>
              </tr>
            </thead>
            <tbody>
        `

        orders.forEach((order) => {
          const isUnit =
            order.vendido_por_unidad === true ||
            order.unidad_venta === "unidad" ||
            order.unidad_venta === "u" ||
            order.tipo_precio === "unidad"

          const formattedQuantity = isUnit
            ? `${Math.round(order.cantidad || 0)} u`
            : `${(order.cantidad || 0).toFixed(2)} kg`

          const detalle = order.observaciones && order.observaciones.trim() !== "" ? order.observaciones : "-"

          html += `
            <tr>
              <td>#${order.id_pedido.toString().padStart(3, "0")}</td>
              <td>${formattedQuantity}</td>
              <td>${detalle}</td>
            </tr>
          `
        })

        html += `
            </tbody>
          </table>
        `
      })
    })

    html += `
        </body>
      </html>
    `

    console.log("[v0] Generated HTML length:", html.length)
    return html
  }
  // END: UPDATED FUNCTION
  // </CHANGE>

  const handleOpenDetailedSelection = () => {
    setDetailedFilterType("all")
    setDetailedSelectedCategories([])
    // CHANGE: Limpiar detailedSelectedProducts al abrir el diálogo
    setDetailedSelectedProducts([])
    setShowDetailedSelectionDialog(true)
  }

  const handleDetailedCategoryToggle = (category: string) => {
    setDetailedSelectedCategories((prev) =>
      prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category],
    )
  }
  // CHANGE: Implementar handler para detailedSelectedProducts
  const handleDetailedProductToggle = (productName: string) => {
    setDetailedSelectedProducts((prev) =>
      prev.includes(productName) ? prev.filter((p) => p !== productName) : [...prev, productName],
    )
  }

  const handleOpenClientsSelection = () => {
    setClientsFilterType("all")
    setClientsSelectedCategories([])
    setClientsSelectedClients([])
    setClientsSelectedProducts([])
    setShowClientsSelectionDialog(true)
  }

  const handleClientsCategoryToggle = (category: string) => {
    setClientsSelectedCategories((prev) =>
      prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category],
    )
  }

  const handleClientsClientToggle = (client: string) => {
    setClientsSelectedClients((prev) => (prev.includes(client) ? prev.filter((c) => c !== client) : [...prev, client]))
  }

  const handleClientsProductToggle = (product: string) => {
    setClientsSelectedProducts((prev) =>
      prev.includes(product) ? prev.filter((p) => p !== product) : [...prev, product],
    )
  }

  // ADDED: Implement the handlePrintClientReport function
  const handlePrintClientReport = () => {
    // 1. Empezamos con 'allOrders', que ya está filtrada por el TURNO (productShift)
    // y por la búsqueda de cliente/estado de la cabecera.
    let ordersToPrint: Order[] = [...allOrders]

    // 2. Aplicamos los filtros específicos del diálogo de impresión si existen
    if (clientsFilterType === "categories" && clientsSelectedCategories.length > 0) {
      // Filtrar items dentro de los pedidos por categorías seleccionadas
      ordersToPrint = ordersToPrint
        .map((order) => ({
          ...order,
          items: order.items.filter((item) =>
            clientsSelectedCategories.includes(item.categoria || item.producto_categoria || ""),
          ),
        }))
        .filter((order) => order.items.length > 0)
    } else if (clientsFilterType === "clients" && clientsSelectedClients.length > 0) {
      // Filtrar por clientes específicos seleccionados
      ordersToPrint = ordersToPrint.filter((order) => clientsSelectedClients.includes(formatClientName(order)))
    } else if (clientsFilterType === "products" && clientsSelectedProducts.length > 0) {
      // Filtrar items dentro de los pedidos por productos específicos seleccionados
      ordersToPrint = ordersToPrint
        .map((order) => ({
          ...order,
          items: order.items.filter((item) => clientsSelectedProducts.includes(item.producto_nombre || "")),
        }))
        .filter((order) => order.items.length > 0)
    }

    // 3. Validación de datos
    if (ordersToPrint.length === 0) {
      toast({
        title: "Sin pedidos",
        description: "No hay pedidos que coincidan con el turno y los filtros seleccionados.",
        variant: "destructive",
      })
      return
    }

    // 4. Sincronizamos 'selectedShift' con 'productShift' antes de generar el contenido
    // Esto es vital para que 'generateFullReportContent' sepa qué encabezados poner.
    setSelectedShift(productShift)

    // 5. Generamos el contenido HTML y mandamos a imprimir
    // Pasamos el turno actual explícitamente para asegurar que no imprima "ambos" si no se quiere
    const printContent = generateFullReportContent(ordersToPrint)

    printHTML(printContent)

    // 6. Cerramos el diálogo
    setShowClientsSelectionDialog(false)
  }

  // ADDED: Get available categories and products for filtering
  const availableCategories = useMemo(() => {
    const catSet = new Set<string>()
    ordersData.forEach((order) => {
      order.items.forEach((item) => {
        if (item.categoria) catSet.add(item.categoria)
        if (item.producto_categoria) catSet.add(item.producto_categoria)
      })
    })
    return Array.from(catSet).sort()
  }, [ordersData])

  const availableProducts = useMemo(() => {
    const prodSet = new Set<string>()
    ordersData.forEach((order) => {
      order.items.forEach((item) => {
        if (item.producto_nombre) prodSet.add(item.producto_nombre)
      })
    })
    return Array.from(prodSet)
      .filter((p) => p !== "")
      .sort()
  }, [ordersData])

  const renderProductionDataByCategory = () => {
    return Object.entries(groupedProducts).map(([category, items]) => (
      <Card key={category}>
        <CardHeader className="bg-primary text-primary-foreground">
          <CardTitle className="text-center">{category.toUpperCase()}</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[50%]">Producto</TableHead>
                <TableHead className="text-center w-[25%]">Cantidad</TableHead>
                <TableHead className="text-center w-[25%]">Tipo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.producto_nombre}>
                  <TableCell className="font-medium">{item.producto_nombre}</TableCell>
                  <TableCell className="text-center">{formatQuantity(item)}</TableCell>
                  <TableCell className="text-center capitalize">{item.tipo_precio}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    ))
  }
  // </CHANGE>

  const handleSummaryDatesChange = (dates: Date[] | undefined) => {
    const newDates = [...new Set((dates ?? []).map(toLocalDateString))].sort()
    setSelectedDates(newDates)
    if (newDates.length > 0) {
      fetchSummaryData(newDates)
    } else {
      setSummaryData({}) // Clear data if no dates are selected
    }
  }

  const selectTodayForSummary = () => {
    handleSummaryDatesChange([...selectedDates.map(parseLocalDateString), new Date()])
  }

  const handlePrintSummary = () => {
    if (selectedDates.length === 0) {
      toast({
        title: "Error",
        description: "Seleccione al menos un día para el resumen",
        variant: "destructive",
      })
      return
    }
    setShowSummarySelectionDialog(true)
  }

  const handlePrintSummary_filtered = () => {
    let filteredData = { ...summaryData }

    // Filtrar por categorías si está seleccionado
    if (summaryFilterType === "categories" && summarySelectedCategories.length > 0) {
      filteredData = Object.fromEntries(
        Object.entries(filteredData).filter(([_, data]) => summarySelectedCategories.includes(data.categoria)),
      )
    }

    // Filtrar por productos específicos si está seleccionado
    if (summaryFilterType === "products" && summarySelectedProducts.length > 0) {
      filteredData = Object.fromEntries(
        Object.entries(filteredData).filter(([product]) => summarySelectedProducts.includes(product)),
      )
    }

    if (Object.keys(filteredData).length === 0) {
      toast({
        title: "Error",
        description: "No hay datos para imprimir con los filtros seleccionados",
        variant: "destructive",
      })
      return
    }

    const html = generateSummaryReportHTML(filteredData)
    const printWindow = window.open("", "_blank")
    if (printWindow) {
      printWindow.document.write(html)
      printWindow.document.close()
      printWindow.print()
    }

    setShowSummarySelectionDialog(false)
  }

  const formatValue = (value: number, unit: string): string => {
    if (unit === "kg") {
      return value.toFixed(2)
    }
    return Math.round(value).toString()
  }

  const generateSummaryReportHTML = (data: SummaryData): string => {
    const dateShiftColumns: string[] = []

    // Crear columnas para cada fecha seleccionada, tanto MAÑANA como TARDE
    const sortedDates = [...selectedDates].sort()
    console.log("[v0] generateSummaryReportHTML - selectedDates:", selectedDates)
    console.log("[v0] generateSummaryReportHTML - sortedDates:", sortedDates)
    // </CHANGE>
    sortedDates.forEach((date) => {
      const dayNum = Number.parseInt(date.split("-")[2], 10)
      console.log(`[v0] HTML generation - date: "${date}", extracted day: ${dayNum}`)
      // </CHANGE>
      dateShiftColumns.push(`${dayNum} MAÑANA`)
      dateShiftColumns.push(`${dayNum} TARDE`)
    })
    console.log("[v0] dateShiftColumns:", dateShiftColumns)
    // </CHANGE>

    const byCategory: { [category: string]: { [productName: string]: (typeof data)[string][] } } = {}
    Object.entries(data).forEach(([productKey, productData]) => {
      const category = productData.categoria
      const productName = productData.productName
      if (!byCategory[category]) {
        byCategory[category] = {}
      }
      if (!byCategory[category][productName]) {
        byCategory[category][productName] = []
      }
      byCategory[category][productName].push(productData)
    })

    let tablesHTML = ""
    Object.entries(byCategory).forEach(([category, products]) => {
      tablesHTML += `
        <div style="margin-bottom: 30px; page-break-inside: avoid;">
          <div style="background: #000; color: #fff; padding: 8px; font-weight: bold; font-size: 20px; margin-bottom: 10px;">
            ${category.toUpperCase()}
          </div>
          <table style="width: 100%; border-collapse: collapse; font-size: 16px;">
            <thead>
              <tr style="background: #f5f5f5;">
                <th style="border: 1px solid #000; padding: 6px; text-align: left; font-weight: bold;">Productos</th>
                ${dateShiftColumns.map((col) => `<th style="border: 1px solid #000; padding: 6px; text-align: center; font-weight: bold;">${col}</th>`).join("")}
                <th style="border: 1px solid #000; padding: 6px; text-align: center; font-weight: bold;">TOTAL</th>
              </tr>
            </thead>
            <tbody>
              ${Object.entries(products)
                .map(([productName, variants]) => {
                  return variants
                    .map(
                      (productData) => `
                    <tr>
                      <td style="border: 1px solid #000; padding: 6px; vertical-align: top;">${productName}</td>
                      ${dateShiftColumns
                        .map((col) => {
                          const value = productData[col] as number
                          const display = value
                            ? `${formatValue(value, productData.unidad_venta)}${productData.unidad_venta}`
                            : "-"
                          return `<td style="border: 1px solid #000; padding: 6px; text-align: center; vertical-align: top;">${display}</td>`
                        })
                        .join("")}
                      <td style="border: 1px solid #000; padding: 6px; text-align: center; font-weight: bold; vertical-align: top;">${formatValue(productData.total, productData.unidad_venta)}${productData.unidad_venta}</td>
                    </tr>
                  `,
                    )
                    .join("")
                })
                .join("")}
            </tbody>
          </table>
        </div>
      `
    })

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>Reporte de Producción - Resumen</title>
          <style>
            @media print {
              @page { margin: 1cm; }
            }
            body { font-family: Arial, sans-serif; }
          </style>
        </head>
        <body>
          <div style="text-align: center; margin-bottom: 20px;">
            <div style="font-size: 20px; font-weight: bold; margin-bottom: 5px;">RESUMEN TOTAL </div>
          </div>
          ${tablesHTML}
        </body>
      </html>
    `
  }
  // </CHANGE>
  // </CHANGE>

  // Fetch all categories and products for filtering in dialogs
  const allCategories = useMemo(() => {
    const catSet = new Set<string>()
    Object.values(summaryData).forEach((productData) => {
      if (productData.categoria) catSet.add(productData.categoria)
    })
    return Array.from(catSet).sort()
  }, [summaryData])

  const allProducts = useMemo(() => {
    return Object.keys(summaryData).sort()
  }, [summaryData])

  return (
    <div className="flex flex-col h-screen bg-background">
      <header className="bg-card border-b border-border p-4">
        <div className="w-full flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={onBack}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="rounded-full p-2 bg-primary">
            <BarChart3 className="h-5 w-5 text-secondary-foreground" />
          </div>
          <h1 className="text-xl font-semibold">Reporte de Producción</h1>
          <div className="ml-auto">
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
          {/* </CHANGE> */}
        </div>
      </header>

      <main className="p-6 space-y-6 flex-grow overflow-y-auto">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              Configuración del Reporte
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col md:flex-row gap-4">
              <div className="flex-1">
                <label htmlFor="production-date" className="block text-sm font-medium mb-2">
                  Fecha de Producción
                </label>
                <Input
                  id="production-date"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="w-full"
                />
              </div>
              <div className="flex-1">
                <label htmlFor="client-filter" className="block text-sm font-medium mb-2">
                  Filtrar por Cliente
                </label>
                <Input
                  id="client-filter"
                  type="text"
                  placeholder="Buscar cliente..."
                  value={selectedClient}
                  onChange={(e) => setSelectedClient(e.target.value)}
                  className="w-full"
                />
              </div>
              <div className="flex-1">
                <label htmlFor="status-filter" className="block text-sm font-medium mb-2">
                  Filtrar por Estado
                </label>
                <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                  <SelectTrigger id="status-filter" className="w-full">
                    <SelectValue placeholder="Pendiente" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pendiente">Pendiente</SelectItem>
                    <SelectItem value="confirmado">Confirmado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* START: UPDATED SECTION */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total de Pedidos</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-primary">{filteredOrders.length}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground">Productos Diferentes</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{uniqueProducts}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground">Categorías</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-purple-600">{uniqueCategories.length}</div>
            </CardContent>
          </Card>
        </div>
        {/* END: UPDATED SECTION */}

        <Card>
          <CardContent className="pt-6">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="grid w-full grid-cols-4 mb-6">
                <TabsTrigger value="products" className="gap-2">
                  <Package className="h-4 w-4" />
                  Total
                </TabsTrigger>
                <TabsTrigger value="detailed" className="gap-2">
                  <BarChart3 className="h-4 w-4" />
                  Producción Detallada
                </TabsTrigger>
                <TabsTrigger value="clients" className="gap-2">
                  <Users className="h-4 w-4" />
                  Por Clientes
                </TabsTrigger>
                <TabsTrigger value="summary" className="gap-2">
                  <FileText className="h-4 w-4" />
                  Resumen
                </TabsTrigger>
              </TabsList>
              {/* </CHANGE> */}

              <TabsContent value="products" className="space-y-6">
                <Card className="bg-primary/5">
                  <CardContent className="p-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="text-center">
                        <p className="text-sm text-muted-foreground mb-1">Fecha Seleccionada</p>
                        <p className="text-lg font-bold">{formatDateForDisplay(selectedDate)}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-sm text-muted-foreground mb-1">Turno</p>
                        <p className="text-lg font-bold">
                          {productShift === "both" ? "Completo" : productShift === "morning" ? "Mañana" : "Tarde"}
                        </p>
                      </div>
                      <div className="text-center">
                        <p className="text-sm text-muted-foreground mb-1">Total de Productos</p>
                        <p className="text-lg font-bold">{productionData.length}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <div className="flex justify-between items-center mb-4">
                  <div className="flex items-center gap-4">
                    <label className="text-sm font-medium">Turno:</label>
                    <Select value={productShift} onValueChange={handleProductShiftChange}>
                      <SelectTrigger className="w-[200px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="both">Ambos turnos</SelectItem>
                        <SelectItem value="morning">Mañana (5:00 - 13:30hs)</SelectItem>
                        <SelectItem value="afternoon">Tarde (17:30 - 21:00hs)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button onClick={handleOpenProductSelection} className="gap-2">
                    <Printer className="h-4 w-4" />
                    Imprimir Reporte
                  </Button>
                </div>

                {loading ? (
                  <div className="text-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
                    <p>Cargando reporte de producción...</p>
                  </div>
                ) : productionData.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Package className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>No hay productos para la fecha y turno seleccionados</p>
                  </div>
                ) : (
                  <div className="space-y-6">{renderProductionDataByCategory()}</div>
                )}
              </TabsContent>

              <TabsContent value="detailed" className="space-y-6">
                <Card className="bg-primary/5">
                  <CardContent className="p-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="text-center">
                        <p className="text-sm text-muted-foreground mb-1">Fecha Seleccionada</p>
                        <p className="text-lg font-bold">{formatDateForDisplay(selectedDate)}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-sm text-muted-foreground mb-1">Turno</p>
                        <p className="text-lg font-bold">
                          {productShift === "both" ? "Completo" : productShift === "morning" ? "Mañana" : "Tarde"}
                        </p>
                      </div>
                      <div className="text-center">
                        <p className="text-sm text-muted-foreground mb-1">Total de Categorías</p>
                        <p className="text-lg font-bold">{Object.keys(detailedProductsData).length}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <div className="flex justify-between items-center mb-4">
                  <div className="flex items-center gap-4">
                    <label className="text-sm font-medium">Turno:</label>
                    <Select value={productShift} onValueChange={handleProductShiftChange}>
                      <SelectTrigger className="w-[200px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="both">Ambos turnos</SelectItem>
                        <SelectItem value="morning">Solo mañana (5:00 - 13:30hs)</SelectItem>
                        <SelectItem value="afternoon">Solo tarde (17:30 - 21:00hs)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {/* CHANGED: Changed button to open selection dialog */}
                  <Button onClick={handleOpenDetailedSelection} variant="outline" className="gap-2 bg-transparent">
                    <Printer className="h-4 w-4" />
                    Imprimir Reporte Detallado
                  </Button>
                </div>

                {loading ? (
                  <div className="text-center py-8">Cargando reporte detallado...</div>
                ) : Object.keys(detailedProductsData).length === 0 ? (
                  <Card>
                    <CardContent className="p-8 text-center text-muted-foreground">
                      No hay productos para la fecha seleccionada
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-6">
                    {Object.entries(detailedProductsData).map(([category, products]) => (
                      <Card key={category}>
                        <CardHeader className="bg-primary text-primary-foreground">
                          <CardTitle className="text-center">{category.toUpperCase()}</CardTitle>
                        </CardHeader>
                        <CardContent className="p-4">
                          <div className="overflow-x-auto">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  {Object.keys(products)
                                    .slice(0, 4)
                                    .map((productName) => (
                                      <TableHead key={productName} colSpan={2} className="text-center font-bold border">
                                        {productName}
                                      </TableHead>
                                    ))}
                                </TableRow>
                                <TableRow>
                                  {Object.keys(products)
                                    .slice(0, 4)
                                    .map((productName) => (
                                      <>
                                        <TableHead key={`${productName}-order`} className="text-center border">
                                          N° pedido
                                        </TableHead>
                                        <TableHead key={`${productName}-qty`} className="text-center border">
                                          Cantidades
                                        </TableHead>
                                      </>
                                    ))}
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {(() => {
                                  const productNames = Object.keys(products).slice(0, 4)
                                  const maxRows = Math.max(...productNames.map((name) => products[name].length))

                                  return Array.from({ length: maxRows }).map((_, rowIdx) => (
                                    <TableRow key={rowIdx}>
                                      {productNames.map((productName) => {
                                        const orderData = products[productName][rowIdx]
                                        return (
                                          <>
                                            <TableCell
                                              key={`${productName}-${rowIdx}-order`}
                                              className="text-center border"
                                            >
                                              {orderData ? orderData.id_pedido.toString().padStart(3, "0") : ""}
                                            </TableCell>
                                            <TableCell
                                              key={`${productName}-${rowIdx}-qty`}
                                              className="text-center border"
                                            >
                                              {orderData ? orderData.cantidad : ""}
                                            </TableCell>
                                          </>
                                        )
                                      })}
                                    </TableRow>
                                  ))
                                })()}
                              </TableBody>
                            </Table>
                          </div>
                          {Object.keys(products).length > 4 && (
                            <div className="mt-4 overflow-x-auto">
                              <Table>
                                <TableHeader>
                                  <TableRow>
                                    {Object.keys(products)
                                      .slice(4)
                                      .map((productName) => (
                                        <TableHead
                                          key={productName}
                                          colSpan={2}
                                          className="text-center font-bold border"
                                        >
                                          {productName}
                                        </TableHead>
                                      ))}
                                  </TableRow>
                                  <TableRow>
                                    {Object.keys(products)
                                      .slice(4)
                                      .map((productName) => (
                                        <>
                                          <TableHead key={`${productName}-order`} className="text-center border">
                                            N° pedido
                                          </TableHead>
                                          <TableHead key={`${productName}-qty`} className="text-center border">
                                            Cantidades
                                          </TableHead>
                                        </>
                                      ))}
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {(() => {
                                    const productNames = Object.keys(products).slice(4)
                                    const maxRows = Math.max(...productNames.map((name) => products[name].length))

                                    return Array.from({ length: maxRows }).map((_, rowIdx) => (
                                      <TableRow key={rowIdx}>
                                        {productNames.map((productName) => {
                                          const orderData = products[productName][rowIdx]
                                          return (
                                            <>
                                              <TableCell
                                                key={`${productName}-${rowIdx}-order`}
                                                className="text-center border"
                                              >
                                                {orderData ? orderData.id_pedido.toString().padStart(3, "0") : ""}
                                              </TableCell>
                                              <TableCell
                                                key={`${productName}-${rowIdx}-qty`}
                                                className="text-center border"
                                              >
                                                {orderData ? orderData.cantidad : ""}
                                              </TableCell>
                                            </>
                                          )
                                        })}
                                      </TableRow>
                                    ))
                                  })()}
                                </TableBody>
                              </Table>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="clients" className="space-y-6">
                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium">Ordenar por:</label>
                  <Select value={clientSortOrder} onValueChange={(value: "name" | "id") => setClientSortOrder(value)}>
                    <SelectTrigger className="w-[180px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="name">Apellido (A-Z)</SelectItem>
                      <SelectItem value="id">N° de Pedido</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex justify-between items-center mb-4">
                  <div className="flex items-center gap-4">
                    <label className="text-sm font-medium">Turno:</label>
                    <Select
                      value={productShift}
                      onValueChange={(value: "morning" | "afternoon" | "both") => {
                        // 1. Actualiza la lista que ves en pantalla (allOrders)
                        handleProductShiftChange(value)
                        // 2. Actualiza la variable que usa la impresora (generateFullReportContent)
                        setSelectedShift(value)
                      }}
                    >
                      <SelectTrigger className="w-[200px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="both">Ambos turnos</SelectItem>
                        <SelectItem value="morning">Mañana (5:00 - 13:30hs)</SelectItem>
                        <SelectItem value="afternoon">Tarde (17:30 - 21:00hs)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <Button onClick={() => setShowClientsSelectionDialog(true)} className="gap-2">
                    <Printer className="h-4 w-4" />
                    Imprimir Reporte Completo
                  </Button>
                </div>

                {/* ... el resto del contenido (Loading, allOrders.map, etc.) se mantiene igual ... */}

                {loading ? (
                  <div className="text-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
                    <p>Cargando pedidos...</p>
                  </div>
                ) : filteredOrders.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Users className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>
                      {selectedClient !== "" || selectedStatus !== "all"
                        ? "No hay pedidos que coincidan con los filtros seleccionados"
                        : "No hay pedidos para esta fecha"}
                    </p>
                  </div>
                ) : (
                  <div>
                    <h3 className="text-lg font-semibold mb-4 text-primary border-b-2 border-primary pb-2">
                      Pedidos del día - {allOrders.length} pedidos
                    </h3>
                    <div className="space-y-3">
                      {allOrders.map((order) => (
                        <Card key={order.id_pedido} className="border-l-4 border-l-blue-500">
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex-1 space-y-2">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-lg">{formatClientName(order)}</span>
                                  <span className="text-sm text-muted-foreground">Pedido #{order.id_pedido}</span>
                                  <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded">
                                    {order.tipo_pedido === "retiro" ? "RETIRO" : "ENVÍO"}
                                  </span>
                                  <span
                                    className={`text-xs px-2 py-1 rounded ${
                                      order.estado === "confirmado"
                                        ? "bg-green-100 text-green-700"
                                        : order.estado === "pendiente"
                                          ? "bg-yellow-100 text-yellow-700"
                                          : "bg-red-100 text-red-700"
                                    }`}
                                  >
                                    {order.estado.toUpperCase()}
                                  </span>
                                </div>
                                <div className="text-sm text-muted-foreground">
                                  <span className="font-medium">Hora:</span> {formatTime(order.fecha_retiro || order.fecha_envio || "")}
                                  {order.telefono_cliente && (
                                    <>
                                      {" | "}
                                      <span className="font-medium">Tel:</span> {order.telefono_cliente}
                                    </>
                                  )}
                                </div>
                                <div className="text-sm">
                                  <span className="font-medium">Productos:</span>{" "}
                                  {order.items.map((item) => item.producto_nombre).join(", ")}
                                </div>
                              </div>
                              <Button
                                onClick={() => handlePrintOrder(order)}
                                variant="outline"
                                size="sm"
                                className="gap-2 shrink-0"
                              >
                                <Printer className="h-4 w-4" />
                                Imprimir
                              </Button>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="summary" className="space-y-6">
                <div className="flex justify-center items-center py-12">
                  <Button onClick={() => setShowSummarySelectionDialog(true)} className="gap-2" size="lg">
                    <Printer className="h-4 w-4" />
                    Imprimir Resumen
                  </Button>
                </div>
              </TabsContent>
              {/* </CHANGE> */}
            </Tabs>
          </CardContent>
        </Card>
      </main>

      <Dialog open={showPrintDialog} onOpenChange={setShowPrintDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Imprimir Reporte de Producción</DialogTitle>
            <DialogDescription>Selecciona qué turno deseas imprimir</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Turno</label>
              <Select
                value={selectedShift}
                onValueChange={(value: "morning" | "afternoon" | "both") => setSelectedShift(value)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="both">Ambos turnos</SelectItem>
                  {/* Actualizar etiquetas de turno para reflejar nuevos rangos horarios */}
                  <SelectItem value="morning">Mañana (5:00 - 13:30hs)</SelectItem>
                  <SelectItem value="afternoon">Tarde (17:30 - 21:00hs)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="text-sm text-muted-foreground">
              <p>
                <strong>Fecha:</strong> {formatDateForDisplay(selectedDate)}
              </p>
              <p>
                <strong>Pedidos a imprimir:</strong>{" "}
                {selectedShift === "both"
                  ? `${filteredOrders.length} (${morningOrders.length} mañana, ${afternoonOrders.length} tarde)`
                  : selectedShift === "morning"
                    ? `${morningOrders.length} (mañana)`
                    : `${afternoonOrders.length} (tarde)`}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPrintDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={handlePrintFullReport} className="gap-2">
              <Printer className="h-4 w-4" />
              Imprimir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showProductSelectionDialog} onOpenChange={setShowProductSelectionDialog}>
        <DialogContent className="max-w-2xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle>Seleccionar Productos para Imprimir</DialogTitle>
            <DialogDescription>Elige qué productos deseas incluir en el reporte de producción</DialogDescription>
          </DialogHeader>

          <ScrollArea className="max-h-[50vh] pr-4">
            <div className="space-y-6 py-4">
              <RadioGroup value={productFilterType} onValueChange={(value: any) => setProductFilterType(value)}>
                {/* Opción: Todos los productos */}
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="all" id="filter-all" />
                  <Label htmlFor="filter-all" className="font-medium cursor-pointer">
                    Todos los productos
                  </Label>
                </div>

                {/* Opción: Por categorías */}
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="categories" id="filter-categories" />
                    <Label htmlFor="filter-categories" className="font-medium cursor-pointer">
                      Filtrar por categorías
                    </Label>
                  </div>
                  {productFilterType === "categories" && (
                    <div className="ml-6 space-y-2 border-l-2 border-border pl-4">
                      {Object.keys(groupedProducts).length === 0 ? (
                        <p className="text-sm text-muted-foreground">No hay categorías disponibles</p>
                      ) : (
                        Object.keys(groupedProducts).map((category) => (
                          <div key={category} className="flex items-center space-x-2">
                            <Checkbox
                              id={`category-${category}`}
                              checked={selectedCategories.includes(category)}
                              onCheckedChange={() => handleCategoryToggle(category)}
                            />
                            <Label htmlFor={`category-${category}`} className="cursor-pointer">
                              {category} ({groupedProducts[category].length} productos)
                            </Label>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>

                {/* Opción: Productos individuales */}
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="individual" id="filter-individual" />
                    <Label htmlFor="filter-individual" className="font-medium cursor-pointer">
                      Seleccionar productos individuales
                    </Label>
                  </div>
                  {productFilterType === "individual" && (
                    <div className="ml-6 space-y-2 border-l-2 border-border pl-4 max-h-[300px] overflow-y-auto">
                      {Object.entries(groupedProducts).map(([category, items]) => (
                        <div key={category} className="space-y-2">
                          <div className="font-medium text-sm text-muted-foreground mt-2">{category}</div>
                          {items.map((item) => (
                            <div key={item.producto_nombre} className="flex items-center space-x-2 ml-2">
                              <Checkbox
                                id={`product-${item.producto_nombre}`}
                                checked={selectedProducts.includes(item.producto_nombre)}
                                onCheckedChange={() => handleProductToggle(item.producto_nombre)}
                              />
                              <Label htmlFor={`product-${item.producto_nombre}`} className="cursor-pointer">
                                {item.producto_nombre} - {formatQuantity(item)}
                              </Label>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </RadioGroup>
            </div>
          </ScrollArea>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowProductSelectionDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={handlePrintProductsByShift} className="gap-2">
              <Printer className="h-4 w-4" />
              Imprimir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CHANGED: Added dialog for "Detailed Products" filters */}
      <Dialog open={showDetailedSelectionDialog} onOpenChange={setShowDetailedSelectionDialog}>
        <DialogContent className="max-w-2xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle>Seleccionar Filtros para Reporte Detallado</DialogTitle>
            <DialogDescription>Elige qué información deseas incluir en el reporte detallado</DialogDescription>
          </DialogHeader>

          <ScrollArea className="max-h-[50vh] pr-4">
            <div className="space-y-6 py-4">
              <RadioGroup value={detailedFilterType} onValueChange={(value: any) => setDetailedFilterType(value)}>
                {/* Opción: Todos */}
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="all" id="detailed-filter-all" />
                  <Label htmlFor="detailed-filter-all" className="font-medium cursor-pointer">
                    Todos los productos
                  </Label>
                </div>

                {/* Opción: Por categorías */}
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="categories" id="detailed-filter-categories" />
                    <Label htmlFor="detailed-filter-categories" className="font-medium cursor-pointer">
                      Filtrar por categorías
                    </Label>
                  </div>
                  {detailedFilterType === "categories" && (
                    <div className="ml-6 space-y-2 border-l-2 border-border pl-4">
                      {uniqueCategories.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No hay categorías disponibles</p>
                      ) : (
                        uniqueCategories.map((category) => (
                          <div key={category} className="flex items-center space-x-2">
                            <Checkbox
                              id={`detailed-category-${category}`}
                              checked={detailedSelectedCategories.includes(category)}
                              onCheckedChange={() => handleDetailedCategoryToggle(category)}
                            />
                            <Label htmlFor={`detailed-category-${category}`} className="cursor-pointer">
                              {category}
                            </Label>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>

                {/* Opción: Por productos */}
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="individual" id="detailed-filter-individual" />
                    <Label htmlFor="detailed-filter-individual" className="font-medium cursor-pointer">
                      Seleccionar productos individuales
                    </Label>
                  </div>
                  {detailedFilterType === "individual" && (
                    <div className="ml-6 space-y-2 border-l-2 border-border pl-4 max-h-[300px] overflow-y-auto">
                      {Object.entries(groupedProducts).map(([category, items]) => (
                        <div key={category} className="space-y-2">
                          <div className="font-medium text-sm text-muted-foreground mt-2">{category}</div>
                          {items.map((item) => (
                            <div key={item.producto_nombre} className="flex items-center space-x-2 ml-2">
                              <Checkbox
                                id={`detailed-product-${item.producto_nombre}`}
                                checked={detailedSelectedProducts.includes(item.producto_nombre)}
                                onCheckedChange={() => handleDetailedProductToggle(item.producto_nombre)}
                              />
                              <Label htmlFor={`detailed-product-${item.producto_nombre}`} className="cursor-pointer">
                                {item.producto_nombre}
                              </Label>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </RadioGroup>
            </div>
          </ScrollArea>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDetailedSelectionDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={handlePrintDetailedProducts_filtered} className="gap-2">
              <Printer className="h-4 w-4" />
              Imprimir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CHANGED: Added dialog for "Clients Report" filters */}
      <Dialog open={showClientsSelectionDialog} onOpenChange={setShowClientsSelectionDialog}>
        <DialogContent className="max-w-2xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle>Seleccionar Filtros para Reporte por Clientes</DialogTitle>
            <DialogDescription>Elige qué pedidos deseas incluir en el reporte</DialogDescription>
          </DialogHeader>

          <ScrollArea className="max-h-[50vh] pr-4">
            <div className="space-y-6 py-4">
              <RadioGroup value={clientsFilterType} onValueChange={(value: any) => setClientsFilterType(value)}>
                {/* Opción: Todos */}
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="all" id="clients-filter-all" />
                  <Label htmlFor="clients-filter-all" className="font-medium cursor-pointer">
                    Todos los clientes
                  </Label>
                </div>

                {/* Opción: Por categorías */}
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="categories" id="clients-filter-categories" />
                    <Label htmlFor="clients-filter-categories" className="font-medium cursor-pointer">
                      Filtrar por categorías de productos
                    </Label>
                  </div>
                  {clientsFilterType === "categories" && (
                    <div className="ml-6 space-y-2 border-l-2 border-border pl-4">
                      {availableCategories.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No hay categorías disponibles</p>
                      ) : (
                        availableCategories.map((category) => (
                          <div key={category} className="flex items-center space-x-2">
                            <Checkbox
                              id={`clients-category-${category}`}
                              checked={clientsSelectedCategories.includes(category)}
                              onCheckedChange={() => handleClientsCategoryToggle(category)}
                            />
                            <Label htmlFor={`clients-category-${category}`} className="cursor-pointer">
                              {category}
                            </Label>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="products" id="clients-filter-products" />
                    <Label htmlFor="clients-filter-products" className="font-medium cursor-pointer">
                      Seleccionar productos específicos
                    </Label>
                  </div>
                  {clientsFilterType === "products" && (
                    <div className="ml-6 space-y-2 border-l-2 border-border pl-4 max-h-[300px] overflow-y-auto">
                      {availableProducts.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No hay productos disponibles</p>
                      ) : (
                        availableProducts.map((product) => (
                          <div key={product} className="flex items-center space-x-2">
                            <Checkbox
                              id={`clients-product-${product}`}
                              checked={clientsSelectedProducts.includes(product)}
                              onCheckedChange={() => handleClientsProductToggle(product)}
                            />
                            <Label htmlFor={`clients-product-${product}`} className="cursor-pointer">
                              {product}
                            </Label>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>

                {/* Opción: Por clientes */}
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="clients" id="clients-filter-clients" />
                    <Label htmlFor="clients-filter-clients" className="font-medium cursor-pointer">
                      Seleccionar clientes específicos
                    </Label>
                  </div>
                  {clientsFilterType === "clients" && (
                    <div className="ml-6 space-y-2 border-l-2 border-border pl-4 max-h-[300px] overflow-y-auto">
                      {uniqueClients.map((client) => (
                        <div key={client} className="flex items-center space-x-2">
                          <Checkbox
                            id={`clients-client-${client}`}
                            checked={clientsSelectedClients.includes(client)}
                            onCheckedChange={() => handleClientsClientToggle(client)}
                          />
                          <Label htmlFor={`clients-client-${client}`} className="cursor-pointer">
                            {client}
                          </Label>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </RadioGroup>
            </div>
          </ScrollArea>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowClientsSelectionDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={handlePrintClientReport} className="gap-2">
              <Printer className="h-4 w-4" />
              Imprimir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showSummarySelectionDialog} onOpenChange={setShowSummarySelectionDialog}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Configurar Reporte Resumen</DialogTitle>
            <DialogDescription>Seleccione los días y filters para el reporte</DialogDescription>
          </DialogHeader>

          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium mb-3">1. Seleccionar Días para el Resumen</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-start gap-3 font-normal">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    {selectedDates.length > 0 ? selectedDates.map(formatSummaryDate).join(", ") : "Seleccionar fechas"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <DayCalendar
                    mode="multiple"
                    selected={selectedDates.map(parseLocalDateString)}
                    onSelect={handleSummaryDatesChange}
                    footer={
                      <div className="flex items-center justify-between border-t border-gray-200 px-4 py-2">
                        <Button variant="ghost" size="sm" onClick={() => handleSummaryDatesChange(undefined)}>
                          Borrar
                        </Button>
                        <Button variant="ghost" size="sm" onClick={selectTodayForSummary}>
                          Hoy
                        </Button>
                      </div>
                    }
                  />
                </PopoverContent>
              </Popover>
              {/* </CHANGE> */}
              {selectedDates.length > 0 && (
                <p className="text-sm text-muted-foreground mt-2">{selectedDates.length} día(s) seleccionado(s)</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium mb-3">2. Filtrar Productos</label>
              <RadioGroup
                value={summaryFilterType}
                onValueChange={(v) => setSummaryFilterType(v as typeof summaryFilterType)}
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="all" id="summary-all" />
                  <label htmlFor="summary-all" className="cursor-pointer flex-1">
                    Todos los productos
                  </label>
                </div>

                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="categories" id="summary-categories" />
                  <label htmlFor="summary-categories" className="cursor-pointer flex-1">
                    Filtrar por categorías de productos
                  </label>
                </div>

                {summaryFilterType === "categories" && (
                  <div className="ml-6 space-y-2 p-4 border rounded-lg">
                    {allCategories.map((category) => (
                      <div key={category} className="flex items-center space-x-2">
                        <input
                          type="checkbox"
                          id={`summary-cat-${category}`}
                          checked={summarySelectedCategories.includes(category)}
                          onChange={() => {
                            setSummarySelectedCategories((prev) =>
                              prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category],
                            )
                          }}
                          className="rounded border-gray-300"
                        />
                        <label htmlFor={`summary-cat-${category}`} className="cursor-pointer">
                          {category}
                        </label>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="products" id="summary-products" />
                  <label htmlFor="summary-products" className="cursor-pointer flex-1">
                    Seleccionar productos específicos
                  </label>
                </div>

                {summaryFilterType === "products" && (
                  <div className="ml-6 space-y-2 p-4 border rounded-lg max-h-60 overflow-y-auto">
                    {allProducts.map((product) => (
                      <div key={product} className="flex items-center space-x-2">
                        <input
                          type="checkbox"
                          id={`summary-prod-${product}`}
                          checked={summarySelectedProducts.includes(product)}
                          onChange={() => {
                            setSummarySelectedProducts((prev) =>
                              prev.includes(product) ? prev.filter((p) => p !== product) : [...prev, product],
                            )
                          }}
                          className="rounded border-gray-300"
                        />
                        <label htmlFor={`summary-prod-${product}`} className="cursor-pointer">
                          {product}
                        </label>
                      </div>
                    ))}
                  </div>
                )}
              </RadioGroup>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSummarySelectionDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={handlePrintSummary_filtered} disabled={selectedDates.length === 0}>
              Imprimir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* </CHANGE> */}
    </div>
  )
}

export { ProductionReportSection }
// </CHANGE>
