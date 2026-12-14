"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Users, Plus, Edit, Trash2 } from "lucide-react"
import { SectionHeader } from "@/components/section-header"
import { useToast } from "@/hooks/use-toast"
import { isValidPin, PIN_LENGTH } from "@/lib/pin"

interface Employee {
  id: number
  nombre: string
  pin?: string
  rol: string
}

interface EmployeesSectionProps {
  onBack: () => void
}

export function EmployeesSection({ onBack }: EmployeesSectionProps) {
  const [employees, setEmployees] = useState<Employee[]>([])
  const [loading, setLoading] = useState(true)
  const [createForm, setCreateForm] = useState({ nombre: "", pin: "", rol: "tomador_pedidos" })
  const [editForm, setEditForm] = useState({ nombre: "", pin: "", rol: "tomador_pedidos" })
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null)
  const [showEditDialog, setShowEditDialog] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    fetchEmployees()
  }, [])

  const fetchEmployees = async () => {
    try {
      const response = await fetch("/api/admin/employees")
      if (response.ok) {
        const data = await response.json()
        setEmployees(data)
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudieron cargar los empleados",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!createForm.nombre || !isValidPin(createForm.pin)) {
      toast({
        title: "Error",
        description: `Nombre y PIN de ${PIN_LENGTH} dígitos son obligatorios`,
        variant: "destructive",
      })
      return
    }

    try {
      const response = await fetch("/api/admin/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm),
      })

      if (response.ok) {
        toast({
          title: "Éxito",
          description: "Empleado creado",
        })
        setCreateForm({ nombre: "", pin: "", rol: "tomador_pedidos" })
        fetchEmployees()
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo crear el empleado",
        variant: "destructive",
      })
    }
  }

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!editForm.nombre || !editingEmployee) {
      toast({
        title: "Error",
        description: "El nombre es obligatorio",
        variant: "destructive",
      })
      return
    }

    if (editForm.pin && !isValidPin(editForm.pin)) {
      toast({
        title: "Error",
        description: `El PIN debe tener ${PIN_LENGTH} dígitos`,
        variant: "destructive",
      })
      return
    }

    try {
      const response = await fetch(`/api/admin/employees/${editingEmployee.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      })

      if (response.ok) {
        toast({
          title: "Éxito",
          description: "Empleado actualizado",
        })
        setShowEditDialog(false)
        setEditingEmployee(null)
        fetchEmployees()
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo actualizar el empleado",
        variant: "destructive",
      })
    }
  }

  const openEditDialog = (employee: Employee) => {
    setEditingEmployee(employee)
    setEditForm({
      nombre: employee.nombre,
      pin: "",
      rol: employee.rol,
    })
    setShowEditDialog(true)
  }

  const handleDelete = async (id: number) => {
    if (!confirm("¿Estás seguro de eliminar este empleado?")) return

    try {
      const response = await fetch(`/api/admin/employees/${id}`, {
        method: "DELETE",
      })

      if (response.ok) {
        toast({
          title: "Éxito",
          description: "Empleado eliminado",
        })
        // Immediately remove from state for instant UI update
        setEmployees((prevEmployees) => prevEmployees.filter((e) => e.id !== id))
        // Still fetch to ensure consistency
        await fetchEmployees()
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo eliminar el empleado",
        variant: "destructive",
      })
    }
  }

  return (
    <div className="min-h-screen bg-muted/30">
      <SectionHeader
        eyebrow="Administración"
        title="Empleados"
        description="Quién entra al mostrador y con qué PIN."
        onBack={onBack}
      />

      <main className="mx-auto w-full max-w-[1400px] space-y-6 p-4 sm:p-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5" />
              Nuevo Empleado
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="create-nombre">Nombre</Label>
                  <Input
                    className="h-10"
                    id="create-nombre"
                    value={createForm.nombre}
                    onChange={(e) => setCreateForm({ ...createForm, nombre: e.target.value })}
                    placeholder="Nombre del empleado"
                  />
                </div>
                <div>
                  <Label htmlFor="create-pin">PIN</Label>
                  <Input
                    className="h-10"
                    id="create-pin"
                    value={createForm.pin}
                    onChange={(e) => setCreateForm({ ...createForm, pin: e.target.value })}
                    placeholder="PIN de acceso"
                    maxLength={PIN_LENGTH}
                  />
                </div>
                <div>
                  <Label htmlFor="create-rol">Rol</Label>
                  <select
                    id="create-rol"
                    value={createForm.rol}
                    onChange={(e) => setCreateForm({ ...createForm, rol: e.target.value })}
                    className="flex h-10 w-full rounded-md border border-input px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 bg-card"
                  >
                    <option value="tomador_pedidos">👤 Tomador de Pedidos</option>
                    <option value="cocina">👨‍🍳 Cocinero</option>
                    <option value="admin">👑 Administrador</option>
                  </select>
                </div>
              </div>
              <Button type="submit" className="h-11">Crear empleado</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Lista de Empleados</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p>Cargando empleados...</p>
            ) : employees.length === 0 ? (
                <div className="rounded-xl border border-dashed px-6 py-12 text-center">
                  <Users className="mx-auto mb-3 h-10 w-10 text-primary/40" />
                  <p className="font-medium">Todavía no hay empleados</p>
                  <p className="mt-1 text-sm text-muted-foreground">Cargá el primero con el formulario de arriba.</p>
                </div>
              ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className="border-b px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">Nombre</th>
                    <th className="border-b px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">PIN</th>
                    <th className="border-b px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">Rol</th>
                    <th className="border-b px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((employee) => (
                    <tr key={employee.id}>
                      <td className="border-b px-3 py-3 text-base font-medium">{employee.nombre}</td>
                      <td className="border-b px-3 py-3">****</td>
                      <td className="border-b px-3 py-3 capitalize">
                        {employee.rol ? employee.rol.replace("_", " ") : "Tomador de Pedidos"}
                      </td>
                      <td className="border-b px-3 py-3">
                        <div className="flex gap-2">
                          <Button variant="outline" className="h-11" onClick={() => openEditDialog(employee)}>
                            <Edit className="h-4 w-4" />
                            Editar
                          </Button>
                          <Button variant="outline" className="h-11 text-red-700" onClick={() => handleDelete(employee.id)}>
                            <Trash2 className="h-4 w-4" />
                            Borrar
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </main>

      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Editar Empleado</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEdit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="edit-nombre">Nombre</Label>
                <Input
                  className="h-10"
                  id="edit-nombre"
                  value={editForm.nombre}
                  onChange={(e) => setEditForm({ ...editForm, nombre: e.target.value })}
                  placeholder="Nombre del empleado"
                />
              </div>
              <div>
                <Label htmlFor="edit-pin">PIN</Label>
                <Input
                  className="h-10"
                  id="edit-pin"
                  value={editForm.pin}
                  onChange={(e) => setEditForm({ ...editForm, pin: e.target.value })}
                  placeholder="Vacío para no cambiar"
                  maxLength={PIN_LENGTH}
                />
              </div>
              <div>
                <Label htmlFor="edit-rol">Rol</Label>
                <select
                  id="edit-rol"
                  value={editForm.rol}
                  onChange={(e) => setEditForm({ ...editForm, rol: e.target.value })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option value="tomador_pedidos">👤 Tomador de Pedidos</option>
                  <option value="cocina">👨‍🍳 Cocinero</option>
                  <option value="admin">👑 Administrador</option>
                </select>
              </div>
            </div>
            <div className="flex gap-2 justify-end">
              <Button type="button" variant="outline" onClick={() => setShowEditDialog(false)}>
                Cancelar
              </Button>
              <Button type="submit">Actualizar Empleado</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
