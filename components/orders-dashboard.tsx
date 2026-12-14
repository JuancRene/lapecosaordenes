"use client"

import { OrdersList } from "@/components/orders/orders-list"
import type { Empleado } from "@/lib/database"

interface OrdersDashboardProps {
  employee: Empleado
  onBack: () => void
  onEditOrder?: (orderId: number, employeeId: number) => void
  onBarcodeScanner?: () => void
}

export function OrdersDashboard(props: OrdersDashboardProps) {
  return <OrdersList {...props} dateField="retiro" />
}
