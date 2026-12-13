"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import {
  ArrowLeft,
  Package,
  Plus,
  Edit,
  Trash2,
  Search,
  FolderOpen,
  Settings,
  DollarSign,
  RefreshCw,
} from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { parsePositiveInt, parsePositivePrice } from "@/lib/numbers"

interface Product {
  id: number
  nombre: string
  categoria: string
  precio: number | null
  tipo_precio: "porcion" | "peso" | "unidad"
  permite_venta_por_unidad?: boolean
  descripcion?: string | null
}

interface ProductsSectionProps {
  onBack: () => void
}

export function ProductsSection({ onBack }: ProductsSectionProps) {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [categories, setCategories] = useState<string[]>([])
  const [selectedCategory, setSelectedCategory] = useState("Todos")
  const [searchTerm, setSearchTerm] = useState("")
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [productToDelete, setProductToDelete] = useState<Product | null>(null)
  const [categoryModalOpen, setCategoryModalOpen] = useState(false)
  const [newCategoryInput, setNewCategoryInput] = useState("")
  const [editingCategory, setEditingCategory] = useState<string | null>(null)
  const [editCategoryName, setEditCategoryName] = useState("")
  const [addForm, setAddForm] = useState({
    id: "", // ID field now required
    nombre: "",
    categoria: "",
    precio: "",
    tipo_precio: "unidad" as "porcion" | "peso" | "unidad",
    permite_venta_por_unidad: false,
    descripcion: "",
  })
  const [editForm, setEditForm] = useState({
    id: "", // Include ID in edit form
    nombre: "",
    categoria: "",
    precio: "",
    tipo_precio: "unidad" as "porcion" | "peso" | "unidad",
    permite_venta_por_unidad: false,
    descripcion: "",
  })
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [showReassignDialog, setShowReassignDialog] = useState(false)
  const [categoryToDelete, setCategoryToDelete] = useState<string | null>(null)
  const [productsInCategory, setProductsInCategory] = useState<Product[]>([])
  const [reassignToCategory, setReassignToCategory] = useState<string>("")
  const { toast } = useToast()

  const [quickPriceSearch, setQuickPriceSearch] = useState("")
  const [quickPriceProduct, setQuickPriceProduct] = useState<Product | null>(null)
  const [newQuickPrice, setNewQuickPrice] = useState("")
  const [searchingQuickPrice, setSearchingQuickPrice] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)

  useEffect(() => {
    fetchProducts()

    const interval = setInterval(() => {
      fetchProducts()
    }, 30000)

    const handleProductsUpdate = () => {

      fetchProducts()
    }

    const handleFocus = () => {

      fetchProducts()
    }

    window.addEventListener("productsUpdated", handleProductsUpdate)
    window.addEventListener("focus", handleFocus)

    // Escuchar BroadcastChannel para sincronización entre pestañas
    try {
      const channel = new BroadcastChannel("products_channel")
      channel.onmessage = (event) => {
        if (event.data && event.data.type === "PRODUCTS_UPDATED") {

          fetchProducts()
        }
      }
      // Almacenar la instancia del canal para poder cerrarla al desmontar
      return () => {
        clearInterval(interval)
        window.removeEventListener("productsUpdated", handleProductsUpdate)
        window.removeEventListener("focus", handleFocus)
        channel.close()
      }
    } catch (e) {

      return () => {
        clearInterval(interval)
        window.removeEventListener("productsUpdated", handleProductsUpdate)
        window.removeEventListener("focus", handleFocus)
      }
    }
  }, [])

  const fetchProducts = async () => {
    try {
      const timestamp = new Date().getTime()
      const response = await fetch(`/api/admin/products?t=${timestamp}`, {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache",
        },
      })
      // </CHANGE>

      if (!response.ok) throw new Error("Error al cargar productos")
      const data = await response.json()

      // </CHANGE>

      setProducts(data)
      const uniqueCategories = [...new Set(data.map((product: Product) => product.categoria))]
      setCategories(uniqueCategories)
    } catch (error) {
      console.error("Error fetching products:", error)
      toast({
        title: "Error",
        description: "No se pudieron cargar los productos",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleManualRefresh = async () => {
    setIsRefreshing(true)
    try {
      await fetchProducts()
      toast({
        title: "Actualizado",
        description: "Productos actualizados correctamente",
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Error al actualizar productos",
        variant: "destructive",
      })
    } finally {
      setIsRefreshing(false)
    }
  }
  // </CHANGE>

  const handleCreateCategory = (categoryName: string) => {
    if (categoryName && !categories.includes(categoryName)) {
      setCategories([...categories, categoryName])
    }
    return categoryName
  }

  const handleAddNewCategory = () => {
    if (newCategoryInput.trim()) {
      const newCategory = handleCreateCategory(newCategoryInput.trim())
      setAddForm({ ...addForm, categoria: newCategory })
      setNewCategoryInput("")
      // setShowNewCategoryInput(false) // Removed as per updates
    }
  }

  const handleEditNewCategory = () => {
    if (newCategoryInput.trim()) {
      const newCategory = handleCreateCategory(newCategoryInput.trim())
      setEditForm({ ...editForm, categoria: newCategory })
      setNewCategoryInput("")
      // setShowEditNewCategoryInput(false) // Removed as per updates
    }
  }

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!addForm.id) {
      toast({
        title: "Error",
        description: "El ID es obligatorio",
        variant: "destructive",
      })
      return
    }

    const customId = parsePositiveInt(addForm.id)
    if (customId == null) {
      toast({
        title: "Error",
        description: "El ID tiene que ser un número entero positivo, sin letras ni decimales.",
        variant: "destructive",
      })
      return
    }

    // Check if ID already exists
    if (products.some((p) => p.id === customId)) {
      toast({
        title: "Error",
        description: "Ya existe un producto con ese ID",
        variant: "destructive",
      })
      return
    }

    if (!addForm.nombre || !addForm.categoria) {
      toast({
        title: "Error",
        description: "Nombre y categoría son obligatorios",
        variant: "destructive",
      })
      return
    }

    const parsedAddPrice = parsePositivePrice(addForm.precio)
    if (parsedAddPrice == null) {
      toast({
        title: "Error",
        description: "El precio es obligatorio y tiene que ser un número mayor a 0.",
        variant: "destructive",
      })
      return
    }

    try {
      const response = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...addForm,
          id: customId,
          precio: parsedAddPrice,
          tipo_venta: addForm.tipo_precio,
          permite_venta_por_unidad: addForm.permite_venta_por_unidad,
          descripcion: addForm.descripcion,
        }),
      })

      if (response.ok) {
        setAddForm({
          id: "",
          nombre: "",
          categoria: "",
          precio: "",
          tipo_precio: "unidad",
          permite_venta_por_unidad: false,
          descripcion: "",
        })
        setNewCategoryInput("")

        await fetchProducts()

        // Método 1: localStorage + StorageEvent
        const timestamp = Date.now().toString()
        localStorage.setItem("products_updated", timestamp)
        window.dispatchEvent(new StorageEvent("storage", { key: "products_updated", newValue: timestamp }))

        // Método 2: CustomEvent
        window.dispatchEvent(new CustomEvent("productsUpdated", { detail: { timestamp } }))

        // Método 3: BroadcastChannel para sincronización entre pestañas
        try {
          const channel = new BroadcastChannel("products_channel")
          channel.postMessage({ type: "PRODUCTS_UPDATED", timestamp })
          channel.close()
        } catch (e) {

        }

        // </CHANGE>

        toast({
          title: "Producto agregado",
          description: "El producto se agregó correctamente",
        })
      } else {
        const error = await response.json()
        toast({
          title: "Error",
          description: error.error || "Error al agregar producto",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Error adding product:", error)
      toast({
        title: "Error",
        description: "Error al agregar producto",
        variant: "destructive",
      })
    }
  }

  const handleEditSubmit = async () => {
    if (!editingProduct) return

    if (!editForm.nombre || !editForm.categoria) {
      toast({
        title: "Error",
        description: "Nombre y categoría son obligatorios",
        variant: "destructive",
      })
      return
    }

    const parsedId = parsePositiveInt(editForm.id)
    if (parsedId == null) {
      toast({
        title: "Error",
        description: "El ID tiene que ser un número entero positivo, sin letras ni decimales.",
        variant: "destructive",
      })
      return
    }

    const parsedPrice = parsePositivePrice(editForm.precio)
    if (parsedPrice == null) {
      toast({
        title: "Error",
        description: "El precio es obligatorio y tiene que ser un número mayor a 0.",
        variant: "destructive",
      })
      return
    }

    try {
      const response = await fetch(`/api/admin/products/${editingProduct.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: editForm.nombre,
          categoria: editForm.categoria,
          precio: parsedPrice,
          tipo_precio: editForm.tipo_precio,
          permite_venta_por_unidad: editForm.permite_venta_por_unidad,
          descripcion: editForm.descripcion,
          newId: parsedId !== editingProduct.id ? parsedId : undefined,
        }),
      })

      if (response.ok) {
        setEditDialogOpen(false)
        setEditingProduct(null)
        setEditForm({
          id: "",
          nombre: "",
          categoria: "",
          precio: "",
          tipo_precio: "unidad",
          permite_venta_por_unidad: false,
          descripcion: "",
        })
        await fetchProducts()
        localStorage.setItem("products_updated", Date.now().toString())
        window.dispatchEvent(new StorageEvent("storage", { key: "products_updated" }))
        window.dispatchEvent(new CustomEvent("productsUpdated"))
        toast({
          title: "Producto actualizado",
          description: "El producto se actualizó correctamente",
        })
      } else {
        const error = await response.json().catch(() => ({}))
        toast({
          title: "Error",
          description: error.error || "No se pudo actualizar el producto",
          variant: "destructive",
        })
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo actualizar el producto",
        variant: "destructive",
      })
    }
  }

  const handleEdit = (product: Product) => {
    setEditingProduct(product)
    setEditForm({
      id: product.id.toString(), // Include ID in edit form
      nombre: product.nombre,
      categoria: product.categoria,
      precio: product.precio?.toString() || "",
      tipo_precio: product.tipo_precio,
      permite_venta_por_unidad: product.permite_venta_por_unidad || false,
      descripcion: product.descripcion || "",
    })
    setEditDialogOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!productToDelete) return

    try {
      const response = await fetch(`/api/admin/products/${productToDelete.id}`, {
        method: "DELETE",
      })

      if (response.ok) {
        setDeleteDialogOpen(false)
        setProductToDelete(null)
        await fetchProducts()
        localStorage.setItem("products_updated", Date.now().toString())
        window.dispatchEvent(new StorageEvent("storage", { key: "products_updated" }))
        window.dispatchEvent(new CustomEvent("productsUpdated"))
        toast({
          title: "Producto eliminado",
          description: "El producto se eliminó correctamente",
        })
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo eliminar el producto",
        variant: "destructive",
      })
    }
  }

  const filteredProducts = products.filter((product) => {
    const matchesSearch =
      product.nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
      product.categoria.toLowerCase().includes(searchTerm.toLowerCase()) ||
      product.id.toString().includes(searchTerm) // Búsqueda por ID

    const matchesCategory = selectedCategory === "Todos" || product.categoria === selectedCategory

    return matchesSearch && matchesCategory
  })

  const startEditCategory = (category: string) => {
    setEditingCategory(category)
    setEditCategoryName(category)
  }

  const saveEditCategory = async () => {
    if (!editingCategory || !editCategoryName.trim()) {
      return
    }

    if (editCategoryName.trim() === editingCategory) {
      setEditingCategory(null)
      return
    }

    if (categories.includes(editCategoryName.trim())) {
      toast({
        title: "Error",
        description: "Ya existe una categoría con ese nombre",
        variant: "destructive",
      })
      return
    }

    try {
      const response = await fetch("/api/categories", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          oldCategoria: editingCategory,
          newCategoria: editCategoryName.trim(),
        }),
      })

      if (response.ok) {
        setCategories((prev) => prev.map((cat) => (cat === editingCategory ? editCategoryName.trim() : cat)))
        setEditingCategory(null)
        setEditCategoryName("")
        await fetchProducts()
      } else {
        const errorData = await response.json()
        toast({
          title: "Error",
          description: errorData.error || "Error al editar categoría",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Error editing category:", error)
      toast({
        title: "Error",
        description: "Error al editar categoría",
        variant: "destructive",
      })
    }
  }

  const deleteCategory = async (categoryToDelete: string) => {
    try {
      // Verificar si hay productos en esta categoría
      const productsInCat = products.filter((p) => p.categoria === categoryToDelete)

      if (productsInCat.length > 0) {
        // Mostrar diálogo para reasignar productos
        setCategoryToDelete(categoryToDelete)
        setProductsInCategory(productsInCat)
        setShowReassignDialog(true)
        return
      }

      // Si no hay productos, eliminar directamente
      if (!confirm(`¿Eliminar la categoría "${categoryToDelete}"?`)) {
        return
      }

      const response = await fetch("/api/categories", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoria: categoryToDelete }),
      })

      if (response.ok) {
        setCategories((prev) => prev.filter((cat) => cat !== categoryToDelete))
        setShowReassignDialog(false)
        setCategoryToDelete(null)
        setProductsInCategory([])
        setReassignToCategory("")
        await fetchProducts()
      } else {
        const errorData = await response.json()
        toast({
          title: "Error",
          description: errorData.error || "Error al eliminar categoría",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Error deleting category:", error)
      toast({
        title: "Error",
        description: "Error al eliminar categoría",
        variant: "destructive",
      })
    }
  }

  const handleReassignAndDelete = async () => {
    if (!categoryToDelete || !reassignToCategory) {
      toast({
        title: "Error",
        description: "Debes seleccionar una categoría de destino",
        variant: "destructive",
      })
      return
    }

    try {
      // Reasignar todos los productos a la nueva categoría
      for (const product of productsInCategory) {
        await fetch(`/api/admin/products/${product.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...product,
            categoria: reassignToCategory,
          }),
        })
      }

      // Eliminar la categoría
      const response = await fetch("/api/categories", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoria: categoryToDelete }),
      })

      if (response.ok) {
        setCategories((prev) => prev.filter((cat) => cat !== categoryToDelete))
        setShowReassignDialog(false)
        setCategoryToDelete(null)
        setProductsInCategory([])
        setReassignToCategory("")
        await fetchProducts()
      } else {
        const errorData = await response.json()
        toast({
          title: "Error",
          description: errorData.error || "Error al eliminar categoría",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Error reassigning products:", error)
      toast({
        title: "Error",
        description: "Error al reasignar productos",
        variant: "destructive",
      })
    }
  }

  const addCategory = async () => {
    if (!newCategoryInput.trim() || categories.includes(newCategoryInput.trim())) {
      return
    }

    try {
      const response = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoria: newCategoryInput.trim() }),
      })

      if (response.ok) {
        setCategories((prev) => [...prev, newCategoryInput.trim()])
        setNewCategoryInput("")
      } else {
        toast({
          title: "Error",
          description: "Error al crear categoría",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Error adding category:", error)
      toast({
        title: "Error",
        description: "Error al crear categoría",
        variant: "destructive",
      })
    }
  }

  const handleManageCategoriesClick = () => {
    setCategoryModalOpen(true)
  }

  const handleQuickPriceSearch = () => {
    if (!quickPriceSearch.trim()) {
      setQuickPriceProduct(null)
      return
    }

    setSearchingQuickPrice(true)

    // Buscar por ID (número exacto) o por nombre (coincidencia parcial)
    const searchLower = quickPriceSearch.toLowerCase().trim()
    const searchId = Number.parseInt(quickPriceSearch)

    const found = products.find((p) => {
      // Buscar por ID exacto
      if (!isNaN(searchId) && p.id === searchId) {
        return true
      }
      // Buscar por nombre (coincidencia parcial)
      return p.nombre.toLowerCase().includes(searchLower)
    })

    if (found) {
      setQuickPriceProduct(found)
      setNewQuickPrice(found.precio?.toString() || "")
    } else {
      setQuickPriceProduct(null)
      toast({
        title: "No encontrado",
        description: "No se encontró ningún producto con ese ID o nombre",
        variant: "destructive",
      })
    }

    setSearchingQuickPrice(false)
  }

  const handleQuickPriceUpdate = async () => {
    if (!quickPriceProduct || !newQuickPrice) {
      toast({
        title: "Error",
        description: "Debe ingresar un precio válido",
        variant: "destructive",
      })
      return
    }

    const precio = parsePositivePrice(newQuickPrice)
    if (precio == null) {
      toast({
        title: "Error",
        description: "El precio tiene que ser un número mayor a 0.",
        variant: "destructive",
      })
      return
    }

    try {
      const response = await fetch(`/api/admin/products/${quickPriceProduct.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: quickPriceProduct.nombre,
          categoria: quickPriceProduct.categoria,
          precio: precio,
          tipo_precio: quickPriceProduct.tipo_precio,
          permite_venta_por_unidad: quickPriceProduct.permite_venta_por_unidad,
        }),
      })

      if (response.ok) {
        toast({
          title: "Precio actualizado",
          description: `El precio de "${quickPriceProduct.nombre}" se actualizó correctamente`,
        })

        // Limpiar formulario
        setQuickPriceSearch("")
        setQuickPriceProduct(null)
        setNewQuickPrice("")

        // Recargar productos
        await fetchProducts()
        localStorage.setItem("products_updated", Date.now().toString())
        window.dispatchEvent(new CustomEvent("productsUpdated"))
        window.dispatchEvent(new StorageEvent("storage", { key: "products_updated" }))
      } else {
        const error = await response.json().catch(() => ({}))
        toast({
          title: "Error",
          description: error.error || "No se pudo actualizar el precio",
          variant: "destructive",
        })
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo actualizar el precio",
        variant: "destructive",
      })
    }
  }

  return (
    <div className="flex flex-col h-screen bg-background">
      <header className="bg-card border-b border-border p-4">
        <div className="w-full flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={onBack}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-3">
            <div className="rounded-full p-2 bg-primary">
              <Package className="h-5 w-5 text-secondary-foreground" />
            </div>
            <h1 className="text-xl font-semibold">Gestión de Productos</h1>
          </div>
          <div className="ml-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="flex items-center gap-2 bg-transparent"
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
              {isRefreshing ? "Actualizando..." : "Actualizar"}
            </Button>
          </div>
          {/* </CHANGE> */}
        </div>
      </header>

      <main className="p-6 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5" />
              Agregar Nuevo Producto
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="add-id">ID *</Label>
                  <Input
                    id="add-id"
                    type="number"
                    min="1"
                    value={addForm.id}
                    onChange={(e) => setAddForm({ ...addForm, id: e.target.value })}
                    placeholder="ID del producto"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="add-nombre">Nombre *</Label>
                  <Input
                    id="add-nombre"
                    value={addForm.nombre}
                    onChange={(e) => setAddForm({ ...addForm, nombre: e.target.value })}
                    placeholder="Nombre del producto"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="add-categoria">Categoría *</Label>
                  <div className="space-y-2">
                    <select
                      id="add-categoria"
                      value={addForm.categoria}
                      onChange={(e) => setAddForm({ ...addForm, categoria: e.target.value })}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      required
                    >
                      <option value="">Seleccionar categoría...</option>
                      {categories.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <Label htmlFor="add-precio">Precio *</Label>
                  <Input
                    id="add-precio"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={addForm.precio}
                    onChange={(e) => setAddForm({ ...addForm, precio: e.target.value })}
                    placeholder="Precio"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="add-tipo_precio">Tipo de Precio *</Label>
                  <select
                    id="add-tipo_precio"
                    value={addForm.tipo_precio}
                    onChange={(e) =>
                      setAddForm({ ...addForm, tipo_precio: e.target.value as "porcion" | "peso" | "unidad" })
                    }
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    required
                  >
                    <option value="unidad">📦 Por Unidad</option>
                    <option value="porcion">🍽️ Por Porción</option>
                    <option value="peso">⚖️ Por Peso</option>
                  </select>
                </div>
              </div>

              <div>
                <Label htmlFor="add-descripcion">Descripción para la web</Label>
                <Textarea
                  id="add-descripcion"
                  value={addForm.descripcion}
                  onChange={(e) => setAddForm({ ...addForm, descripcion: e.target.value })}
                  placeholder="Opcional. Se muestra en el menú online si el producto está habilitado."
                  maxLength={500}
                />
              </div>

              {addForm.tipo_precio === "peso" && (
                <div className="bg-muted/50 border border-border p-4 rounded-lg">
                  <div className="flex items-start space-x-3">
                    <input
                      type="checkbox"
                      id="add-permite-venta-unidad"
                      checked={addForm.permite_venta_por_unidad}
                      onChange={(e) => setAddForm({ ...addForm, permite_venta_por_unidad: e.target.checked })}
                      className="h-5 w-5 mt-0.5 text-primary focus:ring-primary border-input rounded cursor-pointer"
                    />
                    <div className="flex-1">
                      <Label htmlFor="add-permite-venta-unidad" className="text-sm font-medium cursor-pointer">
                        También se puede vender por unidad
                      </Label>
                      <p className="text-xs text-muted-foreground mt-1">
                        Marca esta opción si el producto también se puede vender por unidad (se pesará igualmente)
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex gap-2 justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setAddForm({
                      id: "",
                      nombre: "",
                      categoria: "",
                      precio: "",
                      tipo_precio: "unidad",
                      permite_venta_por_unidad: false,
                      descripcion: "",
                    })
                  }}
                >
                  Limpiar
                </Button>
                <Button type="submit" className="bg-green-600 hover:bg-green-700">
                  <Plus className="h-4 w-4 mr-2" />
                  Crear Producto
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5" />
              Cambio Rápido de Precios
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex gap-2">
                <div className="flex-1">
                  <Label htmlFor="quick-price-search">Buscar Producto (ID o Nombre)</Label>
                  <Input
                    id="quick-price-search"
                    placeholder="Ingrese ID o nombre del producto..."
                    value={quickPriceSearch}
                    onChange={(e) => setQuickPriceSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        handleQuickPriceSearch()
                      }
                    }}
                  />
                </div>
                <div className="flex items-end">
                  <Button onClick={handleQuickPriceSearch} disabled={searchingQuickPrice}>
                    <Search className="h-4 w-4 mr-2" />
                    Buscar
                  </Button>
                </div>
              </div>

              {quickPriceProduct && (
                <div className="border border-border rounded-lg p-4 bg-muted/50 space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-muted-foreground">ID</p>
                      <p className="font-mono font-semibold">{quickPriceProduct.id}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Nombre</p>
                      <p className="font-semibold">{quickPriceProduct.nombre}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Categoría</p>
                      <p>{quickPriceProduct.categoria}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Precio Actual</p>
                      <p className="text-lg font-bold text-primary">
                        ${Number(quickPriceProduct.precio || 0).toFixed(2)}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-border pt-4">
                    <div className="flex gap-4 items-end">
                      <div className="flex-1">
                        <Label htmlFor="new-quick-price">Nuevo Precio</Label>
                        <Input
                          id="new-quick-price"
                          type="number"
                          step="0.01"
                          min="0.01"
                          placeholder="Ingrese el nuevo precio"
                          value={newQuickPrice}
                          onChange={(e) => setNewQuickPrice(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              handleQuickPriceUpdate()
                            }
                          }}
                        />
                      </div>
                      <Button onClick={handleQuickPriceUpdate} className="bg-green-600 hover:bg-green-700">
                        <DollarSign className="h-4 w-4 mr-2" />
                        Actualizar Precio
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setQuickPriceSearch("")
                          setQuickPriceProduct(null)
                          setNewQuickPrice("")
                        }}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Lista de Productos</CardTitle>
              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleManageCategoriesClick}
                  className="flex items-center gap-2 bg-transparent"
                >
                  <Settings className="h-4 w-4" />
                  Gestionar Categorías
                </Button>
                <div className="relative w-80">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                  <Input
                    placeholder="Buscar por ID, nombre o categoría..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mt-4">
              <Button
                variant={selectedCategory === "Todos" ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedCategory("Todos")}
                className="rounded-full"
              >
                Todos
              </Button>
              {categories.map((category) => (
                <Button
                  key={category}
                  variant={selectedCategory === category ? "default" : "outline"}
                  size="sm"
                  onClick={() => setSelectedCategory(category)}
                  className="rounded-full"
                >
                  {category}
                </Button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p>Cargando productos...</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ID</TableHead>
                    <TableHead>Nombre</TableHead>
                    <TableHead>Categoría</TableHead>
                    <TableHead>Precio</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredProducts.map((product) => (
                    <TableRow key={product.id}>
                      <TableCell className="font-mono text-sm">{product.id}</TableCell>
                      <TableCell>{product.nombre}</TableCell>
                      <TableCell>{product.categoria}</TableCell>
                      <TableCell>
                        {product.precio !== null && product.precio !== undefined
                          ? `$${Number(product.precio).toFixed(2)}`
                          : "Sin precio"}
                      </TableCell>
                      <TableCell className="capitalize">{product.tipo_precio}</TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" onClick={() => handleEdit(product)}>
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setProductToDelete(product)
                              setDeleteDialogOpen(true)
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredProducts.length === 0 && !loading && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                        {searchTerm || selectedCategory !== "Todos"
                          ? `No se encontraron productos que coincidan con los filtros aplicados`
                          : "No hay productos disponibles"}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Dialog open={categoryModalOpen} onOpenChange={setCategoryModalOpen}>
          <DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <FolderOpen className="h-5 w-5" />
                Gestión de Categorías
              </DialogTitle>
              <DialogDescription>Administra las categorías de productos</DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="flex gap-2">
                <Input
                  placeholder="Nueva categoría"
                  value={newCategoryInput}
                  onChange={(e) => setNewCategoryInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      addCategory()
                    }
                  }}
                />
                <Button onClick={addCategory} className="bg-green-600 hover:bg-green-700">
                  <Plus className="h-4 w-4 mr-2" />
                  Agregar
                </Button>
              </div>

              <div className="space-y-2">
                {categories.map((cat) => (
                  <div key={cat} className="flex items-center justify-between bg-gray-50 p-3 rounded-lg">
                    {editingCategory === cat ? (
                      <div className="flex-1 flex gap-2">
                        <Input
                          value={editCategoryName}
                          onChange={(e) => setEditCategoryName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              saveEditCategory()
                            } else if (e.key === "Escape") {
                              setEditingCategory(null)
                              setEditCategoryName("")
                            }
                          }}
                          autoFocus
                        />
                        <Button size="sm" onClick={saveEditCategory} className="bg-green-600 hover:bg-green-700">
                          Guardar
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingCategory(null)
                            setEditCategoryName("")
                          }}
                        >
                          Cancelar
                        </Button>
                      </div>
                    ) : (
                      <>
                        <span className="font-medium">{cat}</span>
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" onClick={() => startEditCategory(cat)}>
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => deleteCategory(cat)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent className="sm:max-w-[700px]">
            <DialogHeader>
              <DialogTitle>Editar Producto</DialogTitle>
            </DialogHeader>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                handleEditSubmit()
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="edit-id">ID</Label>
                  <Input
                    id="edit-id"
                    type="number"
                    min="1"
                    value={editForm.id}
                    onChange={(e) => setEditForm({ ...editForm, id: e.target.value })}
                    placeholder="ID del producto"
                  />
                  <p className="text-xs text-muted-foreground mt-1">Cambiar con precaución</p>
                </div>
                <div>
                  <Label htmlFor="edit-nombre">Nombre</Label>
                  <Input
                    id="edit-nombre"
                    value={editForm.nombre}
                    onChange={(e) => setEditForm({ ...editForm, nombre: e.target.value })}
                    placeholder="Nombre del producto"
                  />
                </div>
                <div>
                  <Label htmlFor="edit-categoria">Categoría</Label>
                  <div className="space-y-2">
                    <select
                      id="edit-categoria"
                      value={editForm.categoria}
                      onChange={(e) => {
                        if (e.target.value === "nueva-categoria") {
                          // setShowEditNewCategoryInput(true) // Removed as per updates
                        } else {
                          setEditForm({ ...editForm, categoria: e.target.value })
                        }
                      }}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <option value="">Seleccionar categoría...</option>
                      {categories.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                      <option value="nueva-categoria">+ Crear nueva categoría</option>
                    </select>
                    {/* <div className="flex gap-2"> // Removed as per updates
                      <Input
                        placeholder="Nombre de la nueva categoría"
                        value={editNewCategoryInput}
                        onChange={(e) => setEditNewCategoryInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault()
                            handleEditNewCategory()
                          }
                        }}
                      />
                      <Button type="button" size="sm" onClick={handleEditNewCategory}>
                        Crear
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setShowEditNewCategoryInput(false)
                          setEditNewCategoryInput("")
                        }}
                      >
                        Cancelar
                      </Button>
                    </div> */}
                  </div>
                </div>
                <div>
                  <Label htmlFor="edit-precio">Precio *</Label>
                  <Input
                    id="edit-precio"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={editForm.precio}
                    onChange={(e) => setEditForm({ ...editForm, precio: e.target.value })}
                    placeholder="Precio (obligatorio)"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="edit-tipo_precio">Tipo de Precio</Label>
                  <select
                    id="edit-tipo_precio"
                    value={editForm.tipo_precio}
                    onChange={(e) =>
                      setEditForm({ ...editForm, tipo_precio: e.target.value as "porcion" | "peso" | "unidad" })
                    }
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="unidad">📦 Por Unidad</option>
                    <option value="porcion">🍽️ Por Porción</option>
                    <option value="peso">⚖️ Por Peso</option>
                  </select>
                </div>
              </div>

              <div>
                <Label htmlFor="edit-descripcion">Descripción para la web</Label>
                <Textarea
                  id="edit-descripcion"
                  value={editForm.descripcion}
                  onChange={(e) => setEditForm({ ...editForm, descripcion: e.target.value })}
                  placeholder="Opcional. Se muestra en el menú online si el producto está habilitado."
                  maxLength={500}
                />
              </div>

              {editForm.tipo_precio === "peso" && (
                <div className="bg-gray-50 border border-gray-200 p-4 rounded-lg">
                  <div className="flex items-start space-x-3">
                    <input
                      type="checkbox"
                      id="edit-permite-venta-unidad"
                      checked={editForm.permite_venta_por_unidad}
                      onChange={(e) => setEditForm({ ...editForm, permite_venta_por_unidad: e.target.checked })}
                      className="h-5 w-5 mt-0.5 text-red-600 focus:ring-red-500 border-gray-300 rounded cursor-pointer"
                    />
                    <div className="flex-1">
                      <Label
                        htmlFor="edit-permite-venta-unidad"
                        className="text-sm font-medium cursor-pointer text-foreground"
                      >
                        También se puede vender por unidad
                      </Label>
                      <p className="text-xs text-muted-foreground mt-1">
                        Marca esta opción si el producto también se puede vender por unidad (se pesará igualmente)
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex gap-2 justify-end">
                <Button type="button" variant="outline" onClick={() => setEditDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit">Actualizar Producto</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Confirmar Eliminación</DialogTitle>
              <DialogDescription>
                ¿Estás seguro de que deseas eliminar el producto "{productToDelete?.nombre}"? Esta acción no se puede
                deshacer.
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-end gap-2 mt-4">
              <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
                Cancelar
              </Button>
              <Button variant="destructive" onClick={handleDeleteConfirm}>
                Eliminar
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={showReassignDialog} onOpenChange={setShowReassignDialog}>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>Reasignar Productos</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <p className="text-sm text-gray-600">
                La categoría "{categoryToDelete}" tiene {productsInCategory.length} producto(s). Debes reasignarlos a
                otra categoría antes de eliminarla.
              </p>

              <div className="space-y-2">
                <Label>Selecciona la categoría a la que reasignar los productos:</Label>
                <select
                  value={reassignToCategory}
                  onChange={(e) => setReassignToCategory(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option value="">Selecciona una categoría...</option>
                  {categories
                    .filter((cat) => cat !== categoryToDelete)
                    .map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <Button onClick={handleReassignAndDelete} disabled={!reassignToCategory}>
                  Reasignar y Eliminar Categoría
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowReassignDialog(false)
                    setCategoryToDelete(null)
                    setProductsInCategory([])
                    setReassignToCategory("")
                  }}
                >
                  Cancelar
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  )
}
