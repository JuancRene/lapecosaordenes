"use client"

import { useState, useEffect } from "react"
import { SimpleDashboard } from "@/components/simple-dashboard"
import type { Empleado } from "@/lib/database"

export default function DebugOrdersPage() {
  const [employee, setEmployee] = useState<Empleado | null>(null)

  useEffect(() => {
    // Simular un empleado admin para debug
    setEmployee({
      id_empleado: 1,
      nombre: "Admin Debug",
      rol: "admin",
      activo: true,
      fecha_creacion: new Date().toISOString(),
    })
  }, [])

  if (!employee) {
    return <div className="p-8">Cargando...</div>
  }

  return <SimpleDashboard employee={employee} onBack={() => (window.location.href = "/")} />
}
