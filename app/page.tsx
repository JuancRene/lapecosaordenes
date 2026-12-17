"use client"

import { useState } from "react"
import { LoginScreen } from "@/components/login-screen"
import OrderInterface from "@/components/order-interface"
import { AdminPanel } from "@/components/admin-panel"
import type { Empleado } from "@/lib/database"

export default function HomePage() {
  const [currentEmployee, setCurrentEmployee] = useState<Empleado | null>(null)
  const [showAdmin, setShowAdmin] = useState(false)
  const [editOrderId, setEditOrderId] = useState<number | undefined>(undefined)
  const [editorEmployee, setEditorEmployee] = useState<Empleado | null>(null)

  const handleLogin = (employee: Empleado) => {
    setCurrentEmployee(employee)
    setEditOrderId(undefined)
    setEditorEmployee(null)
  }

  const handleLogout = () => {
    setCurrentEmployee(null)
    setShowAdmin(false)
    setEditOrderId(undefined)
    setEditorEmployee(null)
  }

  const handleAdminAccess = () => {
    setShowAdmin(true)
  }

  const handleEditOrder = async (orderId: number, employeeId?: number) => {
    if (employeeId === undefined) return
    setShowAdmin(false)

    try {
      const res = await fetch(`/api/employees/${employeeId}`)
      const employee = await res.json()

      setEditorEmployee(employee)

      setTimeout(() => {
        setEditOrderId(orderId)
      }, 0)
    } catch (err) {
      console.error("Error loading editor employee:", err)
    }
  }

  const handleClearEditMode = () => {
    setEditOrderId(undefined)
    setEditorEmployee(null)
  }

  const activeEmployee = editorEmployee || currentEmployee

  if (showAdmin) {
    return <AdminPanel onBack={() => setShowAdmin(false)} onEditOrder={handleEditOrder} />
  }

  if (activeEmployee) {
    return (
      <OrderInterface
        key={activeEmployee.id}
        employee={activeEmployee}
        onLogout={handleLogout}
        editOrderId={editOrderId}
        onEditOrder={handleEditOrder}
        onClearEditMode={handleClearEditMode}
      />
    )
  }

  return <LoginScreen onLogin={handleLogin} onAdminAccess={handleAdminAccess} />
}
