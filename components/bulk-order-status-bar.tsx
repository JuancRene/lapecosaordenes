"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

export const BULK_STATUS_OPTIONS = [
  { value: "completado", label: "Completado" },
  { value: "pendiente", label: "Pendiente" },
  { value: "cancelado", label: "Cancelado" },
] as const

export type BulkOrderStatus = (typeof BULK_STATUS_OPTIONS)[number]["value"]

interface BulkOrderStatusBarProps {
  selectedCount: number
  visibleCount: number
  allVisibleSelected: boolean
  applying?: boolean
  onToggleSelectAll: () => void
  onClear: () => void
  onApply: (estado: BulkOrderStatus) => Promise<void> | void
}

function statusLabel(estado: BulkOrderStatus): string {
  return BULK_STATUS_OPTIONS.find((option) => option.value === estado)?.label ?? estado
}

export function BulkOrderStatusBar({
  selectedCount,
  visibleCount,
  allVisibleSelected,
  applying = false,
  onToggleSelectAll,
  onClear,
  onApply,
}: BulkOrderStatusBarProps) {
  const [targetStatus, setTargetStatus] = useState<BulkOrderStatus>("completado")
  const [confirmOpen, setConfirmOpen] = useState(false)

  const handleConfirm = async () => {
    await onApply(targetStatus)
    setConfirmOpen(false)
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/40 p-3 sm:flex-row sm:flex-wrap sm:items-center">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={visibleCount > 0 && allVisibleSelected}
          disabled={visibleCount === 0}
          onChange={onToggleSelectAll}
          className="h-4 w-4 cursor-pointer"
        />
        Seleccionar todos
      </label>

      {selectedCount > 0 ? (
        <>
          <p className="text-sm font-medium">
            {selectedCount} pedido{selectedCount === 1 ? "" : "s"} seleccionado{selectedCount === 1 ? "" : "s"}
          </p>
          <select
            value={targetStatus}
            onChange={(event) => setTargetStatus(event.target.value as BulkOrderStatus)}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            aria-label="Estado destino"
          >
            {BULK_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <Button type="button" onClick={() => setConfirmOpen(true)} disabled={applying}>
            Aplicar
          </Button>
          <Button type="button" variant="outline" onClick={onClear} disabled={applying}>
            Limpiar selección
          </Button>
        </>
      ) : null}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirmar cambio de estado</DialogTitle>
            <DialogDescription>
              Se van a pasar {selectedCount} pedido{selectedCount === 1 ? "" : "s"} a {statusLabel(targetStatus)}.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)} disabled={applying}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => void handleConfirm()} disabled={applying}>
              {applying ? "Aplicando..." : "Confirmar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
