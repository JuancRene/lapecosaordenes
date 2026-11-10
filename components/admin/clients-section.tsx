"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { ArrowLeft, Users, Edit, Trash2, Search, RefreshCw } from "lucide-react"
import { useToast } from "@/hooks/use-toast"

interface Cliente {
  id: number
  nombre: string
  apellido?: string
  telefono: string
  direccion: string
  calle?: string
  numero_calle?: string
  piso?: string
  departamento?: string
  fecha_creacion: string
  fecha_actualizacion: string
}

interface ClientsSectionProps {
  onBack: () => void
}

export function ClientsSection({ onBack }: ClientsSectionProps) {
  const [clients, setClients] = useState<Cliente[]>([])
  const [filteredClients, setFilteredClients] = useState<Cliente[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [editingClient, setEditingClient] = useState<Cliente | null>(null)
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [clientToDelete, setClientToDelete] = useState<Cliente | null>(null)
  const { toast } = useToast()

  useEffect(() => {
    fetchClients()
    const interval = setInterval(fetchClients, 30000)

    const handleClientsUpdate = () => {
      console.log("[v0] Clients updated event received, reloading clients...")
      fetchClients()
    }

    const handleFocus = () => {
      console.log("[v0] Window focused, reloading clients...")
      fetchClients()
    }

    window.addEventListener("clientsUpdated", handleClientsUpdate)
    window.addEventListener("focus", handleFocus)

    return () => {
      clearInterval(interval)
      window.removeEventListener("clientsUpdated", handleClientsUpdate)
      window.removeEventListener("focus", handleFocus)
    }
  }, [])

  useEffect(() => {
    if (searchTerm) {
      const filtered = clients.filter(
        (client) =>
          client.nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (client.apellido && client.apellido.toLowerCase().includes(searchTerm.toLowerCase())) ||
          client.telefono.includes(searchTerm) ||
          client.direccion.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (client.calle && client.calle.toLowerCase().includes(searchTerm.toLowerCase())) ||
          (client.numero_calle && client.numero_calle.includes(searchTerm)),
      )
      setFilteredClients(filtered)
    } else {
      setFilteredClients(clients)
    }
  }, [searchTerm, clients])

  const fetchClients = async () => {
    setLoading(true)
    try {
      const response = await fetch("/api/admin/clients")
      if (!response.ok) throw new Error("Error al cargar clientes")
      const data = await response.json()
      setClients(data)
      setFilteredClients(data)
    } catch (error) {
      console.error("Error fetching clients:", error)
      toast({
        title: "Error",
        description: "No se pudieron cargar los clientes",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleEdit = (client: Cliente) => {
    setEditingClient({ ...client })
    setShowEditDialog(true)
  }

  const handleSave = async () => {
    if (!editingClient) return

    try {
      const response = await fetch(`/api/admin/clients/${editingClient.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingClient),
      })

      if (!response.ok) {
        const errorData = await response.json()

        if (response.status === 409 && errorData.error === "duplicate_phone") {
          toast({
            title: "Teléfono duplicado",
            description: errorData.message,
            variant: "destructive",
          })
          return
        }

        throw new Error("Error al actualizar cliente")
      }

      toast({
        title: "Cliente actualizado",
        description: "Los datos del cliente se actualizaron correctamente",
      })

      setShowEditDialog(false)
      await fetchClients()

      window.dispatchEvent(new CustomEvent("clientsUpdated"))
      window.dispatchEvent(new CustomEvent("ordersUpdated"))
    } catch (error) {
      console.error("Error updating client:", error)
      toast({
        title: "Error",
        description: "No se pudo actualizar el cliente",
        variant: "destructive",
      })
    }
  }

  const handleDelete = async () => {
    if (!clientToDelete) return

    try {
      console.log("[v0] Deleting client:", clientToDelete.id)
      const response = await fetch(`/api/admin/clients/${clientToDelete.id}`, {
        method: "DELETE",
      })

      console.log("[v0] Delete response status:", response.status)

      const data = await response.json()
      console.log("[v0] Delete response data:", data)

      if (!response.ok) {
        if (response.status === 400 && data.error === "client_has_orders") {
          toast({
            title: "No se puede eliminar",
            description: data.message,
            variant: "destructive",
          })
          setShowDeleteDialog(false)
          setClientToDelete(null)
          return
        }

        throw new Error(data.error || "Error al eliminar cliente")
      }

      toast({
        title: "Cliente eliminado",
        description: "El cliente se eliminó correctamente",
      })

      setClients((prevClients) => prevClients.filter((c) => c.id !== clientToDelete.id))
      setFilteredClients((prevFiltered) => prevFiltered.filter((c) => c.id !== clientToDelete.id))

      setShowDeleteDialog(false)
      setClientToDelete(null)

      await fetchClients()

      window.dispatchEvent(new CustomEvent("clientsUpdated"))
    } catch (error) {
      console.error("Error deleting client:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "No se pudo eliminar el cliente",
        variant: "destructive",
      })
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      const response = await fetch("/api/admin/clients")
      if (!response.ok) throw new Error("Error al cargar clientes")
      const data = await response.json()
      setClients(data)
      setFilteredClients(data)
      toast({
        title: "Clientes actualizados",
        description: "La lista de clientes se ha actualizado correctamente",
      })
    } catch (error) {
      console.error("Error refreshing clients:", error)
      toast({
        title: "Error",
        description: "No se pudieron actualizar los clientes",
        variant: "destructive",
      })
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-card border-b border-border p-4">
        <div className="w-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={onBack}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="flex items-center gap-3">
              <div className="rounded-full p-2 bg-primary">
                <Users className="h-5 w-5 text-secondary-foreground" />
              </div>
              <h1 className="text-xl font-semibold">Gestión de Clientes</h1>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={refreshing}
            className="gap-2 bg-transparent"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </header>

      <main className="p-6 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Buscar Cliente</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar por nombre, teléfono o dirección..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Lista de Clientes ({filteredClients.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
                <p>Cargando clientes...</p>
              </div>
            ) : filteredClients.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Users className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No se encontraron clientes</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nombre</TableHead>
                      <TableHead>Teléfono</TableHead>
                      <TableHead>Calle</TableHead>
                      <TableHead>Número</TableHead>
                      <TableHead>Piso/Depto</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredClients.map((client) => (
                      <TableRow key={client.id}>
                        <TableCell className="font-medium">
                          {client.apellido ? `${client.apellido}, ${client.nombre}` : client.nombre}
                        </TableCell>
                        <TableCell>{client.telefono}</TableCell>
                        <TableCell>{client.calle || "-"}</TableCell>
                        <TableCell>{client.numero_calle || "-"}</TableCell>
                        <TableCell>
                          {client.piso || client.departamento
                            ? `${client.piso ? `Piso ${client.piso}` : ""} ${client.departamento ? `Depto ${client.departamento}` : ""}`.trim()
                            : "-"}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button variant="ghost" size="icon" onClick={() => handleEdit(client)}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setClientToDelete(client)
                                setShowDeleteDialog(true)
                              }}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      {/* Edit Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Editar Cliente</DialogTitle>
            <DialogDescription>Modifica los datos del cliente</DialogDescription>
          </DialogHeader>
          {editingClient && (
            <div className="space-y-4">
              <div>
                <Label>Apellido</Label>
                <Input
                  value={editingClient.apellido || ""}
                  onChange={(e) => setEditingClient({ ...editingClient, apellido: e.target.value })}
                  placeholder="Apellido del cliente"
                />
              </div>
              <div>
                <Label>Nombre</Label>
                <Input
                  value={editingClient.nombre}
                  onChange={(e) => setEditingClient({ ...editingClient, nombre: e.target.value })}
                  placeholder="Nombre del cliente"
                />
              </div>
              <div>
                <Label>Teléfono</Label>
                <Input
                  type="tel"
                  inputMode="numeric"
                  value={editingClient.telefono}
                  onChange={(e) => {
                    const value = e.target.value.replace(/[^0-9\s\-$$$$+]/g, "")
                    setEditingClient({ ...editingClient, telefono: value })
                  }}
                />
              </div>
              <div>
                <Label>Calle</Label>
                <Input
                  value={editingClient.calle || ""}
                  onChange={(e) => setEditingClient({ ...editingClient, calle: e.target.value })}
                  placeholder="Ej: Av. San Martin"
                />
              </div>
              <div>
                <Label>Número</Label>
                <Input
                  value={editingClient.numero_calle || ""}
                  onChange={(e) => setEditingClient({ ...editingClient, numero_calle: e.target.value })}
                  placeholder="Ej: 1234"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Piso</Label>
                  <Input
                    type="text"
                    inputMode="numeric"
                    value={editingClient.piso || ""}
                    onChange={(e) => {
                      const value = e.target.value.replace(/[^0-9]/g, "")
                      setEditingClient({ ...editingClient, piso: value })
                    }}
                  />
                </div>
                <div>
                  <Label>Departamento</Label>
                  <Input
                    value={editingClient.departamento || ""}
                    onChange={(e) => setEditingClient({ ...editingClient, departamento: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEditDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSave}>Guardar Cambios</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar Eliminación</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que deseas eliminar al cliente "{clientToDelete?.nombre}"? Esta acción no se puede
              deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
