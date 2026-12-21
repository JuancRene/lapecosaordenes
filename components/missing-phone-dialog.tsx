"use client"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

interface MissingPhoneDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onBack: () => void
  onConfirm: () => void
}

export function MissingPhoneDialog({ open, onOpenChange, onBack, onConfirm }: MissingPhoneDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Falta el número de teléfono</AlertDialogTitle>
          <AlertDialogDescription>
            Te falta el número de teléfono. ¿Querés guardar el pedido igual sin teléfono?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onBack}>Volver a completar</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Guardar sin teléfono</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
