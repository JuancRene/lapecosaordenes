"use client"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { CheckCircle, Printer, RotateCcw, User } from "lucide-react"

interface OrderSuccessDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  orderId: number
  overflow?: boolean
  onNewOrder: () => void
  onPrintTicket: (copies?: number, forClient?: boolean) => void
}

export function OrderSuccessDialog({
  open,
  onOpenChange,
  orderId,
  overflow = false,
  onNewOrder,
  onPrintTicket,
}: OrderSuccessDialogProps) {
  const handleNewOrder = () => {
    onOpenChange(false)
    onNewOrder()
  }

  const handlePrint = (forClient = false) => {
    onPrintTicket(1, forClient)
    // Dialog stays open so employee can print both tickets if needed
  }

  const handleDialogChange = (open: boolean) => {
    if (!open) {
      onOpenChange(false)
    } else {
      onOpenChange(open)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleDialogChange}>
      <DialogContent className="max-w-md">
        <DialogHeader className="text-center">
          <div className="flex justify-center mb-4">
            <div className="bg-green-100 rounded-full p-3">
              <CheckCircle className="h-8 w-8 text-green-600" />
            </div>
          </div>
          <DialogTitle className="text-xl">¡Pedido Confirmado!</DialogTitle>
          <DialogDescription>
            El pedido #{orderId.toString().padStart(4, "0")} ha sido creado exitosamente y enviado a cocina.
          </DialogDescription>
        </DialogHeader>

        <div className="bg-muted/50 p-4 rounded-lg text-center">
          <p className="text-2xl font-bold text-primary">#{orderId.toString().padStart(4, "0")}</p>
          <p className="text-sm text-muted-foreground">Número de Pedido</p>
        </div>

        {overflow ? (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950" role="status">
            Turno completo: se asignó el número extra #{orderId}.
          </div>
        ) : null}

        <DialogFooter className="flex-col gap-2 sm:flex-col">
          <Button onClick={() => handlePrint(false)} className="w-full gap-2">
            <Printer className="h-4 w-4" />
            Imprimir Ticket
          </Button>
          <Button onClick={() => handlePrint(true)} variant="secondary" className="w-full gap-2">
            <User className="h-4 w-4" />
            Ticket Cliente
          </Button>
          <Button variant="outline" onClick={handleNewOrder} className="w-full gap-2 bg-transparent">
            <RotateCcw className="h-4 w-4" />
            Nuevo Pedido
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
