"use client"

import { useState } from "react"
import { History } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

interface HistoryEntry {
  id: number
  texto: string
}

export function OrderHistoryButton({
  orderId,
  showLabel = false,
}: {
  orderId: number
  showLabel?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const load = async () => {
    setLoading(true)
    setError("")
    try {
      const response = await fetch(`/api/orders/${orderId}/history`, { cache: "no-store" })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "No se pudo cargar el historial")
      setEntries(Array.isArray(data.entries) ? data.entries : [])
    } catch (err) {
      setEntries([])
      setError(err instanceof Error ? err.message : "No se pudo cargar el historial")
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        title="Historial"
        aria-label={`Historial del pedido ${orderId}`}
        onClick={() => {
          setOpen(true)
          void load()
        }}
      >
        <History className="h-4 w-4" />
        {showLabel ? <span className="ml-2">Historial</span> : <span className="sr-only">Historial</span>}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Historial del pedido #{String(orderId).padStart(4, "0")}</DialogTitle>
            <DialogDescription>Qué cambió y cuándo, de lo más nuevo a lo más viejo.</DialogDescription>
          </DialogHeader>
          {loading ? <p className="text-sm text-muted-foreground">Cargando historial...</p> : null}
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          {!loading && !error && entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">Este pedido todavía no tiene movimientos registrados.</p>
          ) : null}
          {!loading && !error && entries.length > 0 ? (
            <ul className="space-y-3">
              {entries.map((entry) => (
                <li key={entry.id} className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
                  {entry.texto}
                </li>
              ))}
            </ul>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  )
}
