"use client"

import { useEffect, useState } from "react"
import type { Cliente } from "@/lib/database"
import type { CustomerData } from "@/components/order/types"

export function useCustomerSearch(setCustomer: (customer: CustomerData) => void) {
  const [customerSearchTerm, setCustomerSearchTerm] = useState("")
  const [customerSearchResults, setCustomerSearchResults] = useState<Cliente[]>([])
  const [showCustomerResults, setShowCustomerResults] = useState(false)
  const [isSearchingCustomers, setIsSearchingCustomers] = useState(false)

  useEffect(() => {
    const searchCustomers = async () => {
      if (customerSearchTerm.length >= 2) {
        setIsSearchingCustomers(true)
        try {
          const response = await fetch(
            `/api/customers/search?q=${encodeURIComponent(customerSearchTerm)}&type=both`,
          )
          if (!response.ok) throw new Error("Error al buscar clientes")
          const customers = await response.json()
          setCustomerSearchResults(Array.isArray(customers) ? customers : [])
          setShowCustomerResults(true)
        } catch (error) {
          console.error("Error searching customers:", error)
        } finally {
          setIsSearchingCustomers(false)
        }
      } else {
        setCustomerSearchResults([])
        setShowCustomerResults(false)
      }
    }

    const debounceTimer = setTimeout(searchCustomers, 300)
    return () => clearTimeout(debounceTimer)
  }, [customerSearchTerm])

  const handleSelectCustomer = async (selectedCustomer: Cliente) => {
    const nombre = selectedCustomer.nombre || ""
    const apellido = selectedCustomer.apellido || ""

    setCustomer({
      nombre,
      apellido,
      telefono: selectedCustomer.telefono,
      direccion: selectedCustomer.direccion || "",
      numero_calle: selectedCustomer.numero_calle || "", // Cargar desde DB
      tipoEntrega: selectedCustomer.direccion ? "envio" : "retiro",
      fechaRetiro: "",
      fechaEnvio: "",
      metodoPago: undefined,
      piso: selectedCustomer.piso || "",
      departamento: selectedCustomer.departamento || "",
      tomadoPorTelefono: undefined,
      calle: selectedCustomer.calle || "",
    })
    // </CHANGE> Limpiar búsqueda y ocultar resultados después de seleccionar cliente
    setCustomerSearchTerm("")
    setShowCustomerResults(false)
    setCustomerSearchResults([])

    // Save/update customer in database
    try {
      await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre,
          apellido,
          telefono: selectedCustomer.telefono,
          direccion: selectedCustomer.direccion || "",
          numero_calle: selectedCustomer.numero_calle || "", // Enviar numero_calle
          piso: selectedCustomer.piso || "",
          departamento: selectedCustomer.departamento || "",
          calle: selectedCustomer.calle || "",
        }),
      })
    } catch (error) {
      console.error("Error updating customer:", error)
    }
  }

  const clearSearch = () => {
    setCustomerSearchTerm("")
    setCustomerSearchResults([])
    setShowCustomerResults(false)
  }

  return {
    customerSearchTerm,
    setCustomerSearchTerm,
    customerSearchResults,
    showCustomerResults,
    isSearchingCustomers,
    handleSelectCustomer,
    clearSearch,
  }
}
