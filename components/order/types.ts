import type { Cliente, Empleado, Produto } from "@/lib/database"

export interface OrderInterfaceProps {
  employee: Empleado
  onLogout: () => void
  editOrderId?: number
  onEditOrder?: (orderId: number, employeeId: number) => void
  onClearEditMode?: () => void
}

export interface CartItem {
  produto: Produto
  cantidad: number
  observaciones?: string
  peso?: number
  unit?: string
  saleUnit?: "kg" | "unidad" | "porcion"
  scannedPrice?: number
  quantidade?: number
  precio?: number
  peso_real?: number
  unidad_venta?: string
  subtotal?: number
}

export type CustomerData = {
  nombre: string
  apellido: string
  telefono: string
  direccion: string
  numero_calle?: string
  tipoEntrega: "retiro" | "envio"
  fechaRetiro: string
  fechaEnvio: string
  metodoPago?: "efectivo" | "debito" | "credito" | "transferencia" | "mercado_pago" | "tarjeta"
  piso: string
  departamento: string
  tomadoPorTelefono: boolean | undefined
  calle: string
}

export interface ValidationErrors {
  [key: string]: string
}

export type OrderView = "home" | "admin" | "orders" | "products"

export function emptyCustomer(): CustomerData {
  return {
    nombre: "",
    apellido: "",
    telefono: "",
    direccion: "",
    numero_calle: "",
    tipoEntrega: "retiro",
    fechaRetiro: "",
    fechaEnvio: "",
    metodoPago: undefined,
    piso: "",
    departamento: "",
    tomadoPorTelefono: undefined,
    calle: "",
  }
}

export type { Cliente, Empleado, Produto }
