import { Suspense } from "react"
import { EditOrderClientWrapper } from "@/components/edit-order-client-wrapper"

interface OrderItem {
  id_detalle?: number
  id_producto: number
  producto_nombre: string
  cantidad: number | null
  precio: number | null
  subtotal: number | null
  unidad_venta: "kg" | "unidad"
  observaciones?: string
  tipo_precio: string
  permite_venta_por_unidad: boolean
}

interface OrderData {
  id_pedido: number
  nombre_cliente: string
  telefono_cliente: string
  direccion_cliente?: string
  piso_cliente?: string
  departamento_cliente?: string
  tipo_pedido: "retiro" | "envio"
  fecha_retiro?: string
  metodo_pago?: string
  observaciones?: string
  estado: string
  total: number
  costo_envio?: number
  id_empleado: number
  id_empleado_editor?: number
}

export default async function EditOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const orderId = Number.parseInt(id)

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <p>Cargando...</p>
        </div>
      }
    >
      <EditOrderClientWrapper orderId={orderId} />
    </Suspense>
  )
}
