"use client"

import { useEffect, useState } from "react"
import { Search } from "lucide-react"
import { Input } from "@/components/ui/input"

export interface CustomerSearchResult {
  id: number
  nombre: string
  apellido?: string | null
  telefono: string
  direccion?: string | null
  calle?: string | null
  numero_calle?: string | null
  piso?: string | null
  departamento?: string | null
}

interface CustomerSearchProps {
  onSelect: (customer: CustomerSearchResult) => void
}

function readCustomerId(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null
}

async function readCustomerResults(response: Response): Promise<CustomerSearchResult[]> {
  if (!response.ok) return []
  const data = await response.json()
  if (!Array.isArray(data)) return []

  return data.flatMap((item) => {
    const id = readCustomerId(item?.id)
    if (!id || typeof item?.telefono !== "string") return []
    return [
      {
        id,
        nombre: typeof item.nombre === "string" ? item.nombre : "",
        apellido: typeof item.apellido === "string" ? item.apellido : "",
        telefono: item.telefono,
        direccion: typeof item.direccion === "string" ? item.direccion : "",
        calle: typeof item.calle === "string" ? item.calle : "",
        numero_calle: typeof item.numero_calle === "string" ? item.numero_calle : "",
        piso: typeof item.piso === "string" ? item.piso : "",
        departamento: typeof item.departamento === "string" ? item.departamento : "",
      },
    ]
  })
}

export function CustomerSearch({ onSelect }: CustomerSearchProps) {
  const [searchTerm, setSearchTerm] = useState("")
  const [results, setResults] = useState<CustomerSearchResult[]>([])
  const [showResults, setShowResults] = useState(false)
  const [isSearching, setIsSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)

  useEffect(() => {
    let cancelled = false

    const searchCustomers = async () => {
      if (searchTerm.trim().length < 2) {
        setResults([])
        setShowResults(false)
        setHasSearched(false)
        setIsSearching(false)
        return
      }

      setIsSearching(true)
      try {
        const query = encodeURIComponent(searchTerm.trim())
        const [phoneResponse, nameResponse] = await Promise.all([
          fetch(`/api/customers/search?q=${query}&type=phone`),
          fetch(`/api/customers/search?q=${query}&type=name`),
        ])
        const [phoneResults, nameResults] = await Promise.all([
          readCustomerResults(phoneResponse),
          readCustomerResults(nameResponse),
        ])
        const uniqueResults = [...phoneResults, ...nameResults].filter(
          (customer, index, all) => all.findIndex((item) => item.id === customer.id) === index,
        )

        if (!cancelled) {
          setResults(uniqueResults)
          setShowResults(true)
          setHasSearched(true)
        }
      } catch (error) {
        console.error("Error searching customers:", error)
        if (!cancelled) {
          setResults([])
          setShowResults(true)
          setHasSearched(true)
        }
      } finally {
        if (!cancelled) setIsSearching(false)
      }
    }

    const debounceTimer = setTimeout(searchCustomers, 300)
    return () => {
      cancelled = true
      clearTimeout(debounceTimer)
    }
  }, [searchTerm])

  const handleSelect = (customer: CustomerSearchResult) => {
    onSelect(customer)
    setSearchTerm("")
    setResults([])
    setShowResults(false)
    setHasSearched(false)
  }

  return (
    <div className="space-y-3">
      <label htmlFor="buscar-cliente" className="text-sm font-medium text-foreground">
        Buscar Cliente (Teléfono o Nombre)
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-6 w-6 -translate-y-1/2 text-muted-foreground" />
        <Input
          id="buscar-cliente"
          type="text"
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
          placeholder="Ingrese teléfono o nombre..."
          autoComplete="off"
          className="h-14 w-full rounded-xl border-2 border-primary bg-card pl-12 pr-12 text-lg focus:border-primary focus:outline-none md:text-lg"
        />
        {isSearching && (
          <div className="absolute right-4 top-1/2 -translate-y-1/2">
            <div className="h-5 w-5 animate-spin rounded-full border-b-2 border-primary"></div>
          </div>
        )}
      </div>

      {showResults && results.length > 0 && (
        <div className="max-h-72 overflow-y-auto rounded-xl border-2 border-border bg-card">
          {results.map((customer) => {
            const displayName = [customer.apellido, customer.nombre].filter(Boolean).join(", ")
            return (
              <button
                key={customer.id}
                type="button"
                onClick={() => handleSelect(customer)}
                className="w-full border-b border-border p-4 text-left transition-colors last:border-b-0 hover:bg-muted active:bg-muted"
              >
                <div className="text-base font-semibold">{displayName || "Cliente sin nombre"}</div>
                <div className="text-base text-muted-foreground">{customer.telefono}</div>
                {customer.direccion ? (
                  <div className="text-sm text-muted-foreground">{customer.direccion}</div>
                ) : null}
              </button>
            )
          })}
        </div>
      )}

      {hasSearched && !isSearching && results.length === 0 && (
        <p className="text-sm text-muted-foreground">No se encontraron clientes</p>
      )}
    </div>
  )
}
