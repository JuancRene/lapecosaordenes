"use client"

import { useEffect, useState } from "react"
import { LoginScreen } from "@/components/login-screen"
import OrderInterface from "@/components/order-interface"
import { AdminPanel } from "@/components/admin-panel"
import type { Empleado } from "@/lib/database"

export default function HomePage() {
  const [currentEmployee, setCurrentEmployee] = useState<Empleado | null>(null)
  const [showAdmin, setShowAdmin] = useState(false)
  const [editOrderId, setEditOrderId] = useState<number | undefined>(undefined)
  const [editorEmployee, setEditorEmployee] = useState<Empleado | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)

  useEffect(() => {
    let cancelled = false
    let redirecting = false

    async function restoreSession() {
      try {
        const response = await fetch("/api/auth/session")
        if (!response.ok) return
        const data = await response.json()
        const employee = data.employee
        if (cancelled || !employee) return

        if (employee.rol === "cocina") {
          redirecting = true
          window.location.href = "/cocina"
          return
        }

        if (employee.rol === "administrador") {
          redirecting = true
          window.location.href = "/admin"
          return
        }

        setCurrentEmployee(employee)
      } catch (error) {
        console.error("Error al restaurar la sesión:", error)
      } finally {
        if (!cancelled && !redirecting) setCheckingSession(false)
      }
    }

    restoreSession()
    return () => {
      cancelled = true
    }
  }, [])

  const handleLogin = (employee: Empleado) => {
    setCurrentEmployee(employee)
    setEditOrderId(undefined)
    setEditorEmployee(null)
  }

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" })
    setCurrentEmployee(null)
    setShowAdmin(false)
    setEditOrderId(undefined)
    setEditorEmployee(null)
  }

  const handleAdminAccess = () => {
    setShowAdmin(true)
  }

  const handleEditOrder = async (orderId: number, employeeId: number) => {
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

  if (checkingSession) {
    return <div className="min-h-screen bg-background" />
  }

  if (showAdmin) {
    return <AdminPanel onBack={() => setShowAdmin(false)} onEditOrder={handleEditOrder} />
  }

  if (activeEmployee) {
    return (
      <OrderInterface
        key={activeEmployee.id ?? activeEmployee.id_empleado}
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
