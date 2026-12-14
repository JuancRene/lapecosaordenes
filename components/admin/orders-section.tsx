"use client"

import { OrdersList } from "@/components/orders/orders-list"
import type { Empleado } from "@/lib/database"

interface OrdersSectionProps {
  user?: Empleado
  onBack: () => void
  onEditOrder?: (orderId: number, employeeId: number) => void
}

export default function OrdersSection({ user, onBack, onEditOrder }: OrdersSectionProps) {
  const employee = user?.rol ? user : ({ rol: "administrador", nombre: "Admin" } as Empleado)
  return (
    <OrdersList
      employee={employee}
      onBack={onBack}
      onEditOrder={onEditOrder}
      dateField="creacion"
      showStaffFilters
    />
  )
}
