"use client"

import { useEffect, useState } from "react"
import { useToast } from "@/hooks/use-toast"
import type { Produto } from "@/lib/database"

type ToastFn = ReturnType<typeof useToast>["toast"]

export function useProducts(toast: ToastFn) {
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [categorias, setCategorias] = useState<string[]>([])
  const [selectedCategory, setSelectedCategory] = useState<string>("Todos")
  const [searchTerm, setSearchTerm] = useState("")
  const [deliveryCost, setDeliveryCost] = useState(2000)
  const [isRefreshing, setIsRefreshing] = useState(false)

  const loadData = async () => {
    try {
      const timestamp = new Date().getTime()

      const [productosResponse, categoriasResponse] = await Promise.all([
        fetch(`/api/products?t=${timestamp}`, {
          cache: "no-store",
          headers: {
            "Cache-Control": "no-cache",
          },
        }),
        fetch(`/api/categories?t=${timestamp}`, {
          cache: "no-store",
          headers: {
            "Cache-Control": "no-cache",
          },
        }),
      ])
      // </CHANGE>

      if (!productosResponse.ok || !categoriasResponse.ok) {
        throw new Error("Error al cargar los datos")
      }

      const [productosData, categoriasData] = await Promise.all([productosResponse.json(), categoriasResponse.json()])

      // </CHANGE>

      setProdutos(productosData)
      setCategorias(["Todos", ...categoriasData])
    } catch (error) {
      console.error("Error loading data:", error)
      toast({
        title: "Error",
        description: "Error al cargar los datos",
        variant: "destructive",
      })
    }
  }

  const loadDeliveryCost = async () => {
    try {
      const response = await fetch("/api/admin/settings")
      if (!response.ok) throw new Error("Error al cargar configuración")

      const settings = await response.json()
      const deliveryCostSetting = settings.find((s: any) => s.clave === "costo_envio")
      if (deliveryCostSetting) {
        const newCost = Number(deliveryCostSetting.valor)
        setDeliveryCost(newCost)
      }
    } catch (error) {
      console.error("Error loading delivery cost:", error)
    }
  }

  useEffect(() => {
    loadData()
    loadDeliveryCost()

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "products_updated") {

        loadData()
      }
    }

    const handleProductsUpdated = (e?: CustomEvent) => {

      loadData()
    }

    // BroadcastChannel para sincronización robusta
    let channel: BroadcastChannel | null = null
    try {
      channel = new BroadcastChannel("products_channel")
      channel.onmessage = (event) => {
        if (event.data.type === "PRODUCTS_UPDATED") {

          loadData()
        }
      }
    } catch (e) {

    }

    const handleFocus = () => {

      loadDeliveryCost()
      loadData()
    }

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        loadData()
      }
    }

    window.addEventListener("storage", handleStorageChange)
    window.addEventListener("productsUpdated", handleProductsUpdated as EventListener)
    window.addEventListener("focus", handleFocus)
    document.addEventListener("visibilitychange", handleVisibility)

    // Cada 60s, y solo con la pestaña visible. Al volver (focus o visible) se refresca igual.
    const pollInterval = setInterval(() => {
      if (document.visibilityState !== "visible") return
      loadData()
    }, 60_000)

    return () => {
      window.removeEventListener("storage", handleStorageChange)
      window.removeEventListener("productsUpdated", handleProductsUpdated as EventListener)
      window.removeEventListener("focus", handleFocus)
      document.removeEventListener("visibilitychange", handleVisibility)
      clearInterval(pollInterval)
      if (channel) {
        channel.close()
      }
      // </CHANGE>
    }
  }, [selectedCategory])

  const handleManualRefresh = async () => {
    setIsRefreshing(true)
    try {
      await loadData()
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

  const filteredProducts = produtos.filter((produto) => {
    const matchesCategory = selectedCategory === "Todos" || produto.categoria === selectedCategory
    const matchesSearch =
      (produto.nome || "").toLowerCase().includes((searchTerm || "").toLowerCase()) ||
      (produto.id_produto?.toString() || "").includes(searchTerm || "")
    const isNotEnvioProduct = produto.id_produto !== 999 // Exclude special Envio product
    return matchesCategory && matchesSearch && isNotEnvioProduct
  })

  return {
    produtos,
    categorias,
    selectedCategory,
    setSelectedCategory,
    searchTerm,
    setSearchTerm,
    filteredProducts,
    deliveryCost,
    isRefreshing,
    handleManualRefresh,
  }
}
