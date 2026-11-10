"use client"

import { useSearchParams } from "next/navigation"
import { EditOrderClient } from "./edit-order-client"

interface EditOrderClientWrapperProps {
  orderId: number
}

export function EditOrderClientWrapper({ orderId }: EditOrderClientWrapperProps) {
  const searchParams = useSearchParams()
  const employeeId = searchParams.get("employeeId")
  const employeeName = searchParams.get("employeeName")

  return <EditOrderClient orderId={orderId} employeeId={employeeId} employeeName={employeeName} />
}
