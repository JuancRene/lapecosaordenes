"use client"

import { useEffect } from "react"

type TicketClientProps = {
  orderId: number
}

export function TicketClient({ orderId }: TicketClientProps) {
  useEffect(() => {
    console.log("[v0] Ticket Client: Auto-printing ticket for order", orderId)
    const timer = setTimeout(() => {
      window.print()
    }, 500)

    return () => clearTimeout(timer)
  }, [orderId])

  return (
    <div className="text-center mt-3 print:hidden">
      <button
        onClick={() => window.print()}
        className="bg-black text-white px-4 py-2 text-xs font-semibold rounded hover:bg-gray-800 transition-colors"
      >
        Imprimir Ticket
      </button>
    </div>
  )
}
