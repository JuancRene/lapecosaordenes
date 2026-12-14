"use client"

import { useEffect, useState } from "react"

type StatusItem = { nombre: string; cantidad: number; subtotal: number; unidad: string }

type StatusOrder = {
  numero: number
  titulo: string
  detalle: string
  tono: "espera" | "ok" | "listo" | "mal"
  tipo: "retiro" | "envio"
  fecha: string
  turno: string
  nombre: string
  total: number
  costoEnvio: number
  pago: string
  notas: string
  direccion: string
  items: StatusItem[]
}

function pesos(value: number) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(value || 0)
}

const TONE: Record<StatusOrder["tono"], string> = {
  espera: "bg-amber-100 text-amber-950",
  ok: "bg-emerald-100 text-emerald-950",
  listo: "bg-sky-100 text-sky-950",
  mal: "bg-stone-200 text-stone-800",
}

export function OnlineStatus({ token }: { token: string }) {
  const [order, setOrder] = useState<StatusOrder | null>(null)
  const [error, setError] = useState("")
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const response = await fetch(`/api/public/orders/${token}`, { cache: "no-store" })
        const data = await response.json().catch(() => null)
        if (cancelled) return
        if (!response.ok) {
          setError(data?.error || "No encontramos ese pedido.")
          return
        }
        setOrder(data)
        setError("")
      } catch {
        if (!cancelled) setError("No se pudo consultar el pedido.")
      }
    }

    void load()
    const timer = window.setInterval(load, 15000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [token])

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#fff7f2] px-4 py-8 text-stone-900">
      <div className="mx-auto max-w-5xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-red-700">La Pecosa</p>
        <h1 className="mt-1 text-3xl font-semibold">Tu pedido</h1>

        {error && !order && <p className="mt-6 rounded-3xl bg-white p-5 text-stone-700 shadow-sm">{error}</p>}
        {!error && !order && <p className="mt-6 text-stone-600">Buscando el pedido…</p>}

        {order && (
          <div className="mt-6 grid gap-4 lg:grid-cols-2 lg:items-start">
            <section className={`rounded-3xl px-5 py-6 ${TONE[order.tono] || TONE.ok}`}>
              <p className="text-sm font-medium">Número</p>
              <p className="text-5xl font-semibold tracking-tight">#{String(order.numero).padStart(4, "0")}</p>
              <h2 className="mt-4 text-2xl font-semibold">{order.titulo}</h2>
              <p className="mt-1">{order.detalle}</p>
            </section>

            <section className="rounded-3xl bg-white p-5 shadow-sm">
              <p className="font-medium">{order.nombre}</p>
              <p className="mt-1 text-sm text-stone-600">
                {order.tipo === "envio" ? "Envío" : "Retiro"} · {order.fecha} · {order.turno}
              </p>
              {order.direccion && <p className="mt-1 text-sm text-stone-600">{order.direccion}</p>}
              <p className="mt-1 text-sm text-stone-600">{order.pago}</p>
              {order.notas && <p className="mt-3 text-sm text-stone-700">Nota: {order.notas}</p>}
              <ul className="mt-4 space-y-2 border-t border-stone-100 pt-4">
                {order.items.map((item) => (
                  <li key={`${item.nombre}-${item.cantidad}`} className="flex justify-between gap-3 text-sm">
                    <span>
                      {item.cantidad} {item.unidad === "kg" ? "kg" : "u"} · {item.nombre}
                    </span>
                    <span>{pesos(item.subtotal)}</span>
                  </li>
                ))}
              </ul>
              {order.costoEnvio > 0 && (
                <div className="mt-2 flex justify-between text-sm">
                  <span>Envío</span>
                  <span>{pesos(order.costoEnvio)}</span>
                </div>
              )}
              <div className="mt-3 flex justify-between text-lg font-semibold">
                <span>Total</span>
                <span>{pesos(order.total)}</span>
              </div>
            </section>

            <button type="button" onClick={() => void copyLink()} className="h-12 w-full rounded-full bg-stone-900 text-sm font-semibold text-white lg:col-span-2">
              {copied ? "Link copiado" : "Copiar el link para seguir el pedido"}
            </button>
            <p className="text-center text-sm text-stone-500 lg:col-span-2">Guardá este link. Con eso ves si el local lo confirmó. Esta página se actualiza sola.</p>
            <a href="/pedir" className="block text-center text-sm font-medium text-red-800 lg:col-span-2">
              Volver al menú
            </a>
          </div>
        )}
      </div>
    </main>
  )
}
