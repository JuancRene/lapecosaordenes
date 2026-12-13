"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ArrowLeft, Users, Plus, Edit, Trash2 } from "lucide-react"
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
    <div className="min-h-screen bg-background">
      <header className="bg-card border-b border-border p-4">
        <div className="w-full flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={onBack}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-3">
            <div className="bg-primary rounded-full p-2">
              <Users className="h-5 w-5 text-primary-foreground" />
            </div>
            <h1 className="text-xl font-semibold">Gestión de Empleados</h1>
          </div>
        </div>
      </header>

      <main className="p-6 space-y-6">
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
              <Button type="submit">Crear Empleado</Button>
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
            ) : (
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="text-left">Nombre</th>
                    <th className="text-left">PIN</th>
                    <th className="text-left">Rol</th>
                    <th className="text-left">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((employee) => (
                    <tr key={employee.id}>
                      <td>{employee.nombre}</td>
                      <td>****</td>
                      <td className="capitalize">
                        {employee.rol ? employee.rol.replace("_", " ") : "Tomador de Pedidos"}
                      </td>
                      <td>
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" onClick={() => openEditDialog(employee)}>
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => handleDelete(employee.id)}>
                            <Trash2 className="h-4 w-4" />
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
