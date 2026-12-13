"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  KITCHEN_HIGHLIGHT_MS,
  KITCHEN_OFFLINE_POLL_MS,
  findNewOrderIds,
  isOpenKitchenOrder,
  isUnchangedKitchenPayload,
  nextPollDelay,
  normalizePresentedRevision,
  pruneFreshUntil,
} from "@/lib/kitchen-live"

export interface KitchenOrderDetail {
  id_detalle: number
  id_producto: number
  cantidad: number
  observaciones: string
  precio: number
  subtotal: number
  producto_nombre: string
}

export interface KitchenOrder {
  id_pedido: number
  nombre_cliente: string
  apellido_cliente?: string
  telefono_cliente: string
  direccion_cliente: string
  estado: string
  hora_creacion: string
  total: number
  observaciones: string
  empleado_nombre: string
  detalles: KitchenOrderDetail[]
  costo_envio?: number | string
  tipo_pedido?: string
  origen?: string
}

export type KitchenConnection = "live" | "reconnecting" | "offline"

type MutationResult = { ok: true } | { ok: false; message: string }

const REQUEST_TIMEOUT_MS = 12_000

function redirectToLogin() {
  window.location.replace("/")
}

function readRevision(response: Response, body: unknown): string | null {
  return (
    normalizePresentedRevision(response.headers.get("x-kitchen-revision")) ||
    normalizePresentedRevision(response.headers.get("etag")) ||
    (isUnchangedKitchenPayload(body) ? normalizePresentedRevision(body.revision) : null)
  )
}

function parseOrders(body: unknown): KitchenOrder[] | null {
  if (!Array.isArray(body)) return null
  const orders: KitchenOrder[] = []
  for (const item of body) {
    if (!item || typeof item !== "object") continue
    const id = (item as { id_pedido?: unknown }).id_pedido
    if (typeof id !== "number" || !Number.isFinite(id)) continue
    const order = item as KitchenOrder
    if (!isOpenKitchenOrder(order.estado)) continue
    orders.push(order)
  }
  return orders
}

export function useKitchenFeed(onNewOrders: (ids: number[]) => void) {
  const onNewRef = useRef(onNewOrders)
  onNewRef.current = onNewOrders

  const [orders, setOrders] = useState<KitchenOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [connection, setConnection] = useState<KitchenConnection>("reconnecting")
  const [lastUpdated, setLastUpdated] = useState<number | null>(null)
  const [freshUntil, setFreshUntil] = useState<Map<number, number>>(() => new Map())

  const ordersRef = useRef(orders)
  ordersRef.current = orders

  const apiRef = useRef({
    refresh: () => {},
    updateStatus: async (_orderId: number, _estado: string): Promise<MutationResult> => ({
      ok: false,
      message: "La pantalla todavía se está conectando.",
    }),
    deleteOrder: async (_orderId: number): Promise<MutationResult> => ({
      ok: false,
      message: "La pantalla todavía se está conectando.",
    }),
  })

  useEffect(() => {
    let cancelled = false
    let redirecting = false
    let epoch = 0
    let mutations = 0
    let failures = 0
    let revision: string | null = null
    let knownIds: Set<number> | null = null
    let timer: number | null = null
    let watchdog: number | null = null
    let pruneTimer: number | null = null
    let abort: AbortController | null = null
    let inFlight = false

    const clearTimer = () => {
      if (timer != null) {
        window.clearTimeout(timer)
        timer = null
      }
    }

    const schedule = (delay: number) => {
      if (cancelled || redirecting) return
      clearTimer()
      timer = window.setTimeout(() => {
        timer = null
        void poll()
      }, delay)
    }

    const goToLogin = () => {
      if (redirecting) return
      redirecting = true
      cancelled = true
      clearTimer()
      abort?.abort()
      redirectToLogin()
    }

    const poll = async () => {
      if (cancelled || redirecting) return
      if (document.hidden) return
      if (!navigator.onLine) {
        setConnection("offline")
        setLoading(false)
        setLoadError(
          ordersRef.current.length === 0
            ? "No hay conexión. Se reintenta solo."
            : "Se cortó la conexión. Mostrando los últimos pedidos.",
        )
        schedule(KITCHEN_OFFLINE_POLL_MS)
        return
      }
      if (mutations > 0 || inFlight) return

      const myEpoch = epoch
      const controller = new AbortController()
      abort = controller
      const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
      inFlight = true

      const stillCurrent = () => !cancelled && !redirecting && myEpoch === epoch && mutations === 0

      try {
        const path = revision ? `/api/orders/list?rev=${encodeURIComponent(revision)}` : "/api/orders/list"
        const response = await fetch(path, {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        })

        if (!stillCurrent()) return

        if (response.status === 401) {
          goToLogin()
          return
        }

        if (!response.ok) {
          throw new Error(`status ${response.status}`)
        }

        const body: unknown = await response.json()
        if (!stillCurrent()) return

        const nextRevision = readRevision(response, body)
        if (nextRevision) revision = nextRevision

        if (isUnchangedKitchenPayload(body)) {
          failures = 0
          setConnection("live")
          setLastUpdated(Date.now())
          setLoadError(null)
          setLoading(false)
          return
        }

        const nextOrders = parseOrders(body)
        if (!nextOrders) throw new Error("respuesta inesperada")

        const nextIds = nextOrders.map((order) => order.id_pedido)
        const fresh = findNewOrderIds(knownIds, nextIds)
        knownIds = new Set(nextIds)
        failures = 0
        ordersRef.current = nextOrders
        setOrders(nextOrders)
        setConnection("live")
        setLastUpdated(Date.now())
        setLoadError(null)
        setLoading(false)

        if (fresh.length > 0) {
          const until = Date.now() + KITCHEN_HIGHLIGHT_MS
          setFreshUntil((prev) => {
            const map = new Map(prev)
            for (const id of fresh) map.set(id, until)
            return map
          })
          onNewRef.current(fresh)
        }
      } catch (error) {
        if (!stillCurrent()) return
        const aborted = error instanceof DOMException && error.name === "AbortError"
        if (aborted && mutations > 0) return
        failures += 1
        if (failures === 1) console.warn("Cocina: no se pudo actualizar, reintentando.")
        setConnection(navigator.onLine ? "reconnecting" : "offline")
        setLoadError(
          ordersRef.current.length === 0
            ? "No se pudieron cargar los pedidos. Se reintenta solo."
            : "Se cortó la conexión. Mostrando los últimos pedidos.",
        )
        setLoading(false)
      } finally {
        window.clearTimeout(timeout)
        inFlight = false
        if (abort === controller) abort = null
        if (cancelled || redirecting) return
        if (myEpoch !== epoch) return
        if (document.hidden) return
        const delay = navigator.onLine ? nextPollDelay(failures) : KITCHEN_OFFLINE_POLL_MS
        schedule(delay)
      }
    }

    const beginMutation = () => {
      mutations += 1
      epoch += 1
      abort?.abort()
      clearTimer()
    }

    const endMutation = () => {
      mutations = Math.max(0, mutations - 1)
      epoch += 1
      if (!cancelled && !redirecting) schedule(0)
    }

    apiRef.current = {
      refresh: () => {
        if (cancelled || redirecting) return
        epoch += 1
        failures = 0
        abort?.abort()
        schedule(0)
      },
      updateStatus: async (orderId, estado) => {
        if (redirecting) return { ok: false, message: "Hay que iniciar sesión." }
        beginMutation()
        const previous = ordersRef.current
        const next = previous
          .map((order) => (order.id_pedido === orderId ? { ...order, estado } : order))
          .filter((order) => isOpenKitchenOrder(order.estado))
        ordersRef.current = next
        setOrders(next)
        try {
          const response = await fetch(`/api/orders/${orderId}`, {
            method: "PATCH",
            credentials: "include",
            cache: "no-store",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ estado }),
          })
          if (response.status === 401) {
            goToLogin()
            return { ok: false, message: "Hay que iniciar sesión." }
          }
          if (!response.ok) {
            ordersRef.current = previous
            setOrders(previous)
            return { ok: false, message: "No se pudo cambiar el estado." }
          }
          return { ok: true }
        } catch {
          ordersRef.current = previous
          setOrders(previous)
          return { ok: false, message: "No se pudo cambiar el estado. Revisá la conexión." }
        } finally {
          endMutation()
        }
      },
      deleteOrder: async (orderId) => {
        if (redirecting) return { ok: false, message: "Hay que iniciar sesión." }
        beginMutation()
        try {
          const response = await fetch(`/api/orders/${orderId}`, {
            method: "DELETE",
            credentials: "include",
            cache: "no-store",
            headers: { Accept: "application/json" },
          })
          if (response.status === 401) {
            goToLogin()
            return { ok: false, message: "Hay que iniciar sesión." }
          }
          if (!response.ok) {
            const data = (await response.json().catch(() => null)) as { error?: string } | null
            return { ok: false, message: data?.error || "Error al eliminar el pedido" }
          }
          const next = ordersRef.current.filter((order) => order.id_pedido !== orderId)
          ordersRef.current = next
          setOrders(next)
          knownIds?.delete(orderId)
          return { ok: true }
        } catch {
          return { ok: false, message: "Error al eliminar el pedido" }
        } finally {
          endMutation()
        }
      },
    }

    const onVisible = () => {
      if (document.visibilityState !== "visible") {
        epoch += 1
        clearTimer()
        abort?.abort()
        return
      }
      failures = 0
      epoch += 1
      abort?.abort()
      schedule(0)
    }

    const onOnline = () => {
      failures = 0
      epoch += 1
      abort?.abort()
      setConnection("reconnecting")
      schedule(0)
    }

    const onOffline = () => {
      setConnection("offline")
    }

    document.addEventListener("visibilitychange", onVisible)
    window.addEventListener("online", onOnline)
    window.addEventListener("offline", onOffline)
    window.addEventListener("pageshow", onOnline)

    watchdog = window.setInterval(() => {
      if (cancelled || redirecting || document.hidden) return
      if (!inFlight && timer == null && mutations === 0) schedule(0)
    }, 20_000)

    pruneTimer = window.setInterval(() => {
      const now = Date.now()
      setFreshUntil((prev) => pruneFreshUntil(prev, now) ?? prev)
    }, 5000)

    schedule(0)

    return () => {
      cancelled = true
      clearTimer()
      abort?.abort()
      document.removeEventListener("visibilitychange", onVisible)
      window.removeEventListener("online", onOnline)
      window.removeEventListener("offline", onOffline)
      window.removeEventListener("pageshow", onOnline)
      if (watchdog != null) window.clearInterval(watchdog)
      if (pruneTimer != null) window.clearInterval(pruneTimer)
    }
  }, [])

  const refresh = useCallback(() => apiRef.current.refresh(), [])
  const updateStatus = useCallback((orderId: number, estado: string) => apiRef.current.updateStatus(orderId, estado), [])
  const deleteOrder = useCallback((orderId: number) => apiRef.current.deleteOrder(orderId), [])

  return {
    orders,
    loading,
    loadError,
    connection,
    lastUpdated,
    freshUntil,
    refresh,
    updateStatus,
    deleteOrder,
  }
}
