"use client"

import { useState, useRef, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { useToast } from "@/hooks/use-toast"
import { Scan, Package, Scale, CheckCircle, AlertCircle } from "lucide-react"
import { printTicket, printTicketWithData } from "@/lib/print-utils"

interface OrderItem {
  id_detalle: number
  producto_nombre: string
  cantidad: number
  precio?: number
  subtotal?: number
  producto_tipo_precio: string
  observaciones?: string
  id_producto?: number
  unidad_venta?: string
  peso_real?: number | null // Scale result is null for sales by weight
  producto_precio?: number // Added producto_precio to OrderItem interface
}

interface Order {
  id_pedido: number
  nombre_cliente: string
  apellido_cliente?: string
  telefono_cliente: string
  direccion_cliente?: string
  estado: string
  total: number
  empleado_nombre: string
  hora_creacion: string
}

interface WeightProduct extends OrderItem {
  processed: boolean
}

export function BarcodeScannerInterface() {
  const router = useRouter()
  const [scannedOrderId, setScannedOrderId] = useState("")
  const [order, setOrder] = useState<Order | null>(null)
  const [orderItems, setOrderItems] = useState<OrderItem[]>([])
  const [weightProducts, setWeightProducts] = useState<WeightProduct[]>([])
  const [currentWeightIndex, setCurrentWeightIndex] = useState(0)
  const [scaleBarcode, setScaleBarcode] = useState("")
  const [isProcessing, setIsProcessing] = useState(false)
  const [step, setStep] = useState<"scan-order" | "process-weights" | "complete">("scan-order")
  const [cameraMode, setCameraMode] = useState(false)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { toast } = useToast()
  const [scanningFor, setScanningFor] = useState<"order" | "scale">("order")
  const [processedSubtotals, setProcessedSubtotals] = useState<Map<number, number>>(new Map())

  useEffect(() => {
    let animationFrame: number

    if (cameraMode && stream && videoRef.current) {
      const detectBarcode = () => {
        if (videoRef.current && canvasRef.current) {
          const video = videoRef.current
          const canvas = canvasRef.current
          const ctx = canvas.getContext("2d")

          if (ctx && video.videoWidth > 0 && video.videoHeight > 0) {
            canvas.width = video.videoWidth
            canvas.height = video.videoHeight
            ctx.drawImage(video, 0, 0)
          }
        }
        animationFrame = requestAnimationFrame(detectBarcode)
      }

      detectBarcode()
    }

    return () => {
      if (animationFrame) {
        cancelAnimationFrame(animationFrame)
      }
    }
  }, [cameraMode, stream])

  const startCamera = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment",
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      })

      setStream(mediaStream)
      setCameraMode(true)

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream
        videoRef.current.play()
      }
    } catch (error) {
      console.error("Error accessing camera:", error)
      toast({
        title: "Error de cámara",
        description: "No se pudo acceder a la cámara. Use entrada manual.",
        variant: "destructive",
      })
    }
  }

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop())
      setStream(null)
    }
    setCameraMode(false)

    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
  }

  const handleOrderBarcodeScan = async () => {
    if (!scannedOrderId.trim()) {
      toast({
        title: "Error",
        description: "Ingrese un código de pedido válido",
        variant: "destructive",
      })
      return
    }

    setIsProcessing(true)

    try {
      setWeightProducts([])
      setCurrentWeightIndex(0)
      setProcessedSubtotals(new Map())

      console.log("[v0] Escaneando pedido con ID:", scannedOrderId)

      const response = await fetch(`/api/orders/details/${scannedOrderId}?t=${Date.now()}`, {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          Pragma: "no-cache",
          Expires: "0",
        },
      })

      console.log("[v0] Response status:", response.status)
      console.log("[v0] Response ok:", response.ok)

      if (!response.ok) {
        const errorText = await response.text()
        console.log("[v0] Error response body:", errorText)
        throw new Error(`Pedido no encontrado (HTTP ${response.status})`)
      }

      const data = await response.json()

      console.log("[v0] Datos del pedido recibidos:", {
        orderId: data.order?.id_pedido,
        orderDetails: data.details?.length,
        details: data.details,
      })

      setOrder(data.order)
      setOrderItems(data.details)

      const weightItems = data.details
        .filter(
          (item: OrderItem) =>
            (item.producto_tipo_precio === "peso" || item.producto_tipo_precio === "kilo") &&
            (item.unidad_venta === "kg" || item.unidad_venta === "unidad" || !item.unidad_venta),
        )
        .map((item: OrderItem) => ({ ...item, processed: false }))

      console.log("[v0] Productos por peso filtrados:", {
        count: weightItems.length,
        products: weightItems.map((p: WeightProduct) => ({
          id: p.id_detalle,
          nombre: p.producto_nombre,
          tipo: p.producto_tipo_precio,
          unidad: p.unidad_venta,
        })),
      })

      setWeightProducts(weightItems)

      console.log("[v0] Estado weightProducts actualizado:", {
        count: weightItems.length,
        products: weightItems.map((p: WeightProduct) => ({
          id: p.id_detalle,
          nombre: p.producto_nombre,
          cantidad: p.cantidad,
        })),
      })

      if (weightItems.length > 0) {
        setStep("process-weights")
        setCurrentWeightIndex(0)
        setScanningFor("scale")
      } else {
        try {
          const statusResponse = await fetch(`/api/orders/${data.order.id_pedido}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ estado: "completado" }),
          })

          if (!statusResponse.ok) {
            throw new Error("Error al actualizar el estado del pedido")
          }

          setOrder({ ...data.order, estado: "completado" })

          setStep("complete")
        } catch (error) {
          console.error("Error completing order:", error)
          toast({
            title: "Error",
            description: "No se pudo completar el pedido automáticamente",
            variant: "destructive",
          })
          setStep("complete")
        }
      }

      if (cameraMode) {
        stopCamera()
      }
    } catch (error) {
      console.error("[v0] Error finding order:", error)
      console.error("[v0] Error details:", {
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      })
      toast({
        title: "Error",
        description: "No se pudo encontrar el pedido",
        variant: "destructive",
      })
    } finally {
      setIsProcessing(false)
    }
  }

  const parseScaleBarcode = (barcode: string) => {
    if (barcode.length !== 13) {
      return null
    }

    let productId: number
    let totalPrice: number

    if (barcode.startsWith("00") || barcode.startsWith("20")) {
      const productIdStr = barcode.substring(2, 5)
      const priceStr = barcode.substring(5, 12)

      productId = Number.parseInt(productIdStr)
      totalPrice = Number.parseInt(priceStr)
    } else if (barcode.startsWith("2")) {
      const productIdStr = barcode.substring(1, 4)
      const priceStr = barcode.substring(4, 11)

      productId = Number.parseInt(productIdStr)
      totalPrice = Number.parseInt(priceStr)
    } else {
      return null
    }

    if (isNaN(productId) || isNaN(totalPrice)) {
      return null
    }

    return { productId, totalPrice }
  }

  const handleScaleBarcodeScan = async () => {
    if (!scaleBarcode.trim()) {
      toast({
        title: "Error",
        description: "Escanee el código de barras de la balanza",
        variant: "destructive",
      })
      return
    }

    const scaleData = parseScaleBarcode(scaleBarcode)

    if (!scaleData) {
      toast({
        title: "Código inválido",
        description: "El formato del código debe ser: 00XXXZZZZZZZ0, 20XXXZZZZZZZ#, o 2XXXZZZZZZZ##",
        variant: "destructive",
      })
      return
    }

    const productIndex = weightProducts.findIndex((item) => item.id_producto === scaleData.productId && !item.processed)

    if (productIndex === -1) {
      const alreadyProcessed = weightProducts.some((item) => item.id_producto === scaleData.productId && item.processed)

      toast({
        title: "Producto no encontrado",
        description: alreadyProcessed
          ? "Este producto ya fue procesado"
          : "El producto escaneado no está en este pedido",
        variant: "destructive",
      })
      return
    }

    setIsProcessing(true)
    try {
      const currentProduct = weightProducts[productIndex]

      const unitPrice = currentProduct.precio || currentProduct.producto_precio
      if (!unitPrice) {
        throw new Error("Precio unitario no disponible")
      }

      const scannedPrice = scaleData.totalPrice
      const calculatedWeight = scannedPrice / Number(unitPrice)

      // Si el producto se vende por unidad, mantener la cantidad original
      // Solo cambiar el peso_real y el subtotal
      const isUnitProduct = currentProduct.unidad_venta === "unidad"
      const cantidadFinal = isUnitProduct ? currentProduct.cantidad : calculatedWeight
      const pesoRealFinal = isUnitProduct ? calculatedWeight : null

      console.log("[v0 DEBUG] Datos a enviar a la API:", {
        id_detalle: currentProduct.id_detalle,
        cantidad: cantidadFinal,
        peso_real: pesoRealFinal,
        precio: unitPrice,
        subtotal: scannedPrice,
        isUnitProduct,
        originalQuantity: currentProduct.cantidad,
      })

      const response = await fetch(`/api/orders/update-weight`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id_detalle: currentProduct.id_detalle,
          cantidad: cantidadFinal,
          peso_real: pesoRealFinal,
          precio: unitPrice,
          subtotal: scannedPrice,
        }),
      })

      const contentType = response.headers.get("content-type")
      if (!contentType || !contentType.includes("application/json")) {
        const textResponse = await response.text()
        console.error("Response is not JSON:", textResponse.substring(0, 200))
        throw new Error("El servidor devolvió una respuesta inválida. Por favor, intente de nuevo.")
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: "Error desconocido" }))
        console.error("Server error:", errorData)
        throw new Error(errorData.error || "Error al actualizar el producto")
      }

      const apiData = await response.json()
      console.log("[v0] Datos actualizados recibidos del API:", apiData)

      const updatedWeightProducts = [...weightProducts]
      updatedWeightProducts[productIndex] = {
        ...currentProduct,
        cantidad: cantidadFinal,
        peso_real: pesoRealFinal,
        subtotal: scannedPrice,
        processed: true,
      }
      setWeightProducts(updatedWeightProducts)

      setScaleBarcode("")

      const allProcessed = updatedWeightProducts.every((p) => p.processed)
      if (allProcessed) {
        try {
          const currentOrder = order
          if (!currentOrder) throw new Error("Pedido no encontrado")
          const statusResponse = await fetch(`/api/orders/${currentOrder.id_pedido}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ estado: "completado" }),
          })

          if (!statusResponse.ok) {
            throw new Error("Error al actualizar el estado del pedido")
          }

          setOrder({ ...currentOrder, estado: "completado" })

          console.log("[v0] Imprimiendo ticket para pedido:", currentOrder.id_pedido)

          const expectedSubtotals = new Map<number, number>()
          if (apiData.details) {
            apiData.details.forEach((detail: any) => {
              expectedSubtotals.set(detail.id_detalle, Number(detail.subtotal))
            })
          }
          setProcessedSubtotals(expectedSubtotals)

          console.log("[v0] Subtotales del API:", Array.from(expectedSubtotals.entries()))

          try {
            await printTicketWithData(apiData.order, apiData.details, 1, false, true, false, true)
          } catch (error) {
            console.error("Error printing ticket:", error)
            toast({
              title: "Error al imprimir",
              description: "No se pudo imprimir el ticket automáticamente",
              variant: "destructive",
            })
          }

          console.log("[v0] Emitiendo evento orderUpdated para actualizar paneles")
          window.dispatchEvent(new CustomEvent("orderUpdated", { detail: { orderId: order.id_pedido } }))

          setStep("complete")
        } catch (error) {
          console.error("Error updating order status:", error)
          toast({
            title: "Advertencia",
            description: "El pedido fue procesado pero no se pudo actualizar el estado",
            variant: "destructive",
          })
        }

        setStep("complete")
        if (cameraMode) {
          stopCamera()
        }
      }
    } catch (error) {
      console.error("Error updating product:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "No se pudo actualizar el producto",
        variant: "destructive",
      })
    } finally {
      setIsProcessing(false)
    }
  }

  const recalculateOrderTotal = async () => {
    if (!order) return

    try {
      await fetch(`/api/orders/${order.id_pedido}/recalculate`, {
        method: "POST",
      })
    } catch (error) {
      console.error("Error recalculating total:", error)
    }
  }

  const generateUpdatedTicket = async () => {
    if (!order) return

    try {
      await printTicket(order.id_pedido, 1, false, true, false, true, processedSubtotals)
    } catch (error) {
      console.error("Error printing ticket:", error)
      toast({
        title: "Error al imprimir",
        description: "No se pudo imprimir el ticket",
        variant: "destructive",
      })
    }
  }

  const resetScanner = () => {
    if (cameraMode) {
      stopCamera()
    }

    setTimeout(() => {
      router.push("/")
      router.refresh()
    }, 500)
  }

  const formatQuantityWithUnit = (cantidad: number, tipoProducto: string, unidadVenta?: string) => {
    if (tipoProducto === "peso" || tipoProducto === "kilo") {
      if (unidadVenta === "unidad") {
        return `${cantidad} u`
      }
      return cantidad >= 1 ? `${cantidad.toFixed(2)}kg` : `${(cantidad * 1000).toFixed(0)}g`
    }

    switch (tipoProducto) {
      case "unidad":
        return `${cantidad} u`
      case "porcion":
        return `${cantidad} porción${cantidad !== 1 ? "es" : ""}`
      default:
        return cantidad.toString()
    }
  }

  const formatClientName = (order: Order) => {
    if (order.apellido_cliente) {
      return `${order.apellido_cliente}, ${order.nombre_cliente}`
    }
    return order.nombre_cliente
  }

  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop())
      }
    }
  }, [stream])

  const pendingCount = weightProducts.filter((p) => !p.processed).length
  const processedCount = weightProducts.filter((p) => p.processed).length

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Scan className="h-5 w-5" />
              Sistema de Códigos de Barras
            </CardTitle>
          </CardHeader>
          <CardContent>
            {step === "scan-order" && (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">Escanee o ingrese el código del pedido:</label>

                  {cameraMode && (
                    <div className="mb-4 relative">
                      <video
                        ref={videoRef}
                        className="w-full max-w-md mx-auto rounded-lg border-2 border-primary"
                        autoPlay
                        playsInline
                        muted
                      />
                      <canvas ref={canvasRef} className="hidden" />
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="border-2 border-red-500 w-64 h-16 rounded-lg opacity-50"></div>
                      </div>
                      <p className="text-center text-sm text-muted-foreground mt-2">
                        Apunte la cámara hacia el código de barras del pedido
                      </p>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <Input
                      value={scannedOrderId}
                      onChange={(e) => setScannedOrderId(e.target.value)}
                      placeholder="ID del pedido"
                      onKeyPress={(e) => e.key === "Enter" && handleOrderBarcodeScan()}
                      disabled={cameraMode}
                    />
                    <Button onClick={handleOrderBarcodeScan} disabled={isProcessing || cameraMode}>
                      {isProcessing ? "Buscando..." : "Buscar"}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {step === "process-weights" && order && (
              <div className="space-y-6">
                <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
                  <h3 className="font-semibold text-blue-800 mb-2">Pedido #{order.id_pedido}</h3>
                  <p className="text-blue-700">Cliente: {formatClientName(order)}</p>
                </div>

                <div className="bg-amber-50 p-4 rounded-lg border border-amber-200">
                  <div className="flex items-center gap-2 mb-3">
                    <Scale className="h-5 w-5 text-amber-600" />
                    <h4 className="font-semibold text-amber-800">
                      Productos pendientes: {pendingCount} de {weightProducts.length}
                    </h4>
                  </div>

                  {/* List all products with status */}
                  <div className="space-y-2 mb-4">
                    {weightProducts.map((product, index) => (
                      <div
                        key={index}
                        className={`flex items-center justify-between p-2 rounded ${
                          product.processed
                            ? "bg-green-100 border border-green-300"
                            : "bg-white border border-amber-300"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {product.processed ? (
                            <CheckCircle className="h-4 w-4 text-green-600" />
                          ) : (
                            <AlertCircle className="h-4 w-4 text-amber-600" />
                          )}
                          <span className={product.processed ? "text-green-800" : "text-amber-900"}>
                            {product.producto_nombre}
                            {product.unidad_venta === "unidad" && (
                              <span className="text-xs ml-2 bg-blue-100 text-blue-800 px-2 py-0.5 rounded">
                                {product.cantidad} u
                              </span>
                            )}
                          </span>
                        </div>
                        {product.processed && (
                          <span className="text-sm text-green-700">
                            {formatQuantityWithUnit(product.cantidad, "peso", product.unidad_venta)} × $
                            {product.precio ? Number(product.precio).toFixed(2) : "0.00"}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  <Separator className="my-4" />

                  <p className="text-sm text-amber-700 mb-3">Escanee el código de barras de cualquier producto</p>

                  {cameraMode && (
                    <div className="mb-4 relative">
                      <video
                        ref={videoRef}
                        className="w-full max-w-md mx-auto rounded-lg border-2 border-primary"
                        autoPlay
                        playsInline
                        muted
                      />
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="border-2 border-red-500 w-64 h-16 rounded-lg opacity-50"></div>
                      </div>
                      <p className="text-center text-sm text-muted-foreground mt-2">
                        Apunte la cámara hacia el código de barras de la balanza
                      </p>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <Input
                      value={scaleBarcode}
                      onChange={(e) => setScaleBarcode(e.target.value)}
                      placeholder="Código de barras de la balanza"
                      onKeyPress={(e) => e.key === "Enter" && handleScaleBarcodeScan()}
                      disabled={cameraMode}
                      autoFocus
                    />
                    <Button onClick={handleScaleBarcodeScan} disabled={isProcessing || cameraMode}>
                      {isProcessing ? "Procesando..." : "Procesar"}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {step === "complete" && order && (
              <div className="space-y-6">
                <div className="bg-green-50 p-4 rounded-lg border border-green-200 text-center">
                  <CheckCircle className="h-12 w-12 text-green-600 mx-auto mb-2" />
                  <h3 className="font-semibold text-green-800 mb-2">¡Procesamiento Completado!</h3>
                  <p className="text-green-700">Pedido #{order.id_pedido} actualizado correctamente</p>
                </div>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Package className="h-5 w-5" />
                      Resumen Final
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div>
                        <h4 className="font-medium mb-2">Productos procesados:</h4>
                        <div className="space-y-2">
                          {weightProducts.map((item, index) => (
                            <div key={index} className="flex justify-between items-center p-2 bg-gray-50 rounded">
                              <span>{item.producto_nombre}</span>
                              <div className="text-right">
                                <div className="text-sm">
                                  {formatQuantityWithUnit(item.cantidad, "peso", item.unidad_venta)} × $
                                  {item.precio ? Number(item.precio).toFixed(2) : "0.00"}
                                </div>
                                <div className="font-medium">
                                  ${item.subtotal ? Number(item.subtotal).toFixed(2) : "0.00"}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <Separator />

                      <div className="flex gap-2">
                        <Button
                          onClick={generateUpdatedTicket}
                          className="flex-1 bg-red-600 hover:bg-red-700 text-white"
                        >
                          Volver a Imprimir
                        </Button>
                        <Button onClick={resetScanner} variant="outline">
                          Finalizar
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
