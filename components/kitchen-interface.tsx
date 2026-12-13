"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Input } from "@/components/ui/input"
import { Clock, User, Phone, MapPin, ChefHat, Trash2, LogOut, Search, ArrowLeft, Volume2, VolumeX } from "lucide-react"
import { cn } from "@/lib/utils"
import { isAdminRole } from "@/lib/pin"
import {
  compareKitchenOrders,
  elapsedMs,
  formatElapsed,
  kitchenPace,
  type KitchenPace,
} from "@/lib/kitchen-live"
import { playNewOrderChime, primeKitchenSound, readKitchenMuted, writeKitchenMuted } from "@/lib/kitchen-sound"
import { useKitchenFeed, type KitchenOrder } from "@/hooks/use-kitchen-feed"
import { useWakeLock } from "@/hooks/use-wake-lock"

interface KitchenInterfaceProps {
  onLogout?: () => void
  onBack?: () => void
}

const KITCHEN_STATUSES = [
  { value: "pendiente_confirmar", label: "Pendiente de confirmar" },
  { value: "pendiente", label: "Pendiente" },
  { value: "en_cocina", label: "En cocina" },
  { value: "para_retirar", label: "Para retirar" },
  { value: "para_enviar", label: "Para enviar" },
  { value: "completado", label: "Completado" },
  { value: "cancelado", label: "Cancelado" },
]

const PACE_LABEL: Record<KitchenPace, string> = {
  ok: "",
  demorado: "DEMORADO",
  tarde: "TARDE",
}

export function KitchenInterface({ onLogout, onBack }: KitchenInterfaceProps) {
  const [searchTerm, setSearchTerm] = useState("")
  const [now, setNow] = useState(() => Date.now())
  const [muted, setMuted] = useState(false)
  const [soundReady, setSoundReady] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [announce, setAnnounce] = useState("")
  const [canDeleteOrders, setCanDeleteOrders] = useState(false)
  const mutedRef = useRef(muted)
  const soundReadyRef = useRef(soundReady)
  const titleTimerRef = useRef<number | null>(null)
  const baseTitleRef = useRef("")
  const wake = useWakeLock()

  mutedRef.current = muted
  soundReadyRef.current = soundReady

  const onNewOrders = useCallback((ids: number[]) => {
    setNow(Date.now())
    setAnnounce(ids.length === 1 ? `Nuevo pedido ${ids[0]}` : `${ids.length} pedidos nuevos`)
    if (!baseTitleRef.current) baseTitleRef.current = document.title || "Cocina"
    document.title = ids.length === 1 ? `Nuevo pedido ${ids[0]}` : `${ids.length} pedidos nuevos`
    if (titleTimerRef.current != null) window.clearTimeout(titleTimerRef.current)
    titleTimerRef.current = window.setTimeout(() => {
      document.title = baseTitleRef.current
    }, 8000)
    if (!mutedRef.current && soundReadyRef.current) playNewOrderChime()
  }, [])

  const feed = useKitchenFeed(onNewOrders)

  useEffect(() => {
    fetch("/api/auth/session")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setCanDeleteOrders(isAdminRole(data?.employee?.rol)))
      .catch(() => setCanDeleteOrders(false))
    setMuted(readKitchenMuted())
    const tick = window.setInterval(() => setNow(Date.now()), 5000)
    return () => {
      window.clearInterval(tick)
      if (titleTimerRef.current != null) window.clearTimeout(titleTimerRef.current)
      if (baseTitleRef.current) document.title = baseTitleRef.current
    }
  }, [])

  const enableSound = async () => {
    setActionError(null)
    void wake.acquire()
    const ok = await primeKitchenSound()
    if (!ok) {
      setActionError("No se pudo activar el sonido. Tocá de nuevo el botón rojo.")
      return
    }
    soundReadyRef.current = true
    mutedRef.current = false
    setSoundReady(true)
    setMuted(false)
    writeKitchenMuted(false)
  }

  const muteSound = () => {
    mutedRef.current = true
    setMuted(true)
    writeKitchenMuted(true)
  }

  const updateOrderStatus = async (orderId: number, newStatus: string) => {
    setActionError(null)
    const result = await feed.updateStatus(orderId, newStatus)
    if (!result.ok && result.message) setActionError(result.message)
  }

  const deleteOrder = async (orderId: number) => {
    if (!confirm("¿Estás seguro de que quieres eliminar este pedido? Esta acción no se puede deshacer.")) {
      return
    }
    setActionError(null)
    const result = await feed.deleteOrder(orderId)
    if (!result.ok) alert(result.message)
  }

  const formatTime = (dateString: string) => {
    if (!dateString) return ""
    const date = new Date(dateString)
    if (Number.isNaN(date.getTime())) return ""

    let hours = date.getUTCHours() - 3
    if (hours < 0) hours += 24
    const minutes = date.getUTCMinutes()

    return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`
  }

  const formatClientName = (order: KitchenOrder) => {
    if (order.apellido_cliente) {
      return `${order.apellido_cliente}, ${order.nombre_cliente}`
    }
    return order.nombre_cliente
  }

  const getStatusColor = (status: string) => {
    switch ((status || "").toLowerCase()) {
      case "pendiente_confirmar":
        return "bg-amber-600"
      case "pendiente":
        return "bg-yellow-500"
      case "en_cocina":
        return "bg-orange-600"
      case "para_retirar":
        return "bg-green-700"
      case "para_enviar":
        return "bg-blue-700"
      case "completado":
        return "bg-emerald-700"
      case "cancelado":
        return "bg-gray-500"
      default:
        return "bg-red-600"
    }
  }

  const filteredOrders = feed.orders
    .filter((order) => {
      if (!searchTerm) return true
      const searchLower = searchTerm.toLowerCase()
      return (
        formatClientName(order).toLowerCase().includes(searchLower) ||
        order.telefono_cliente.includes(searchTerm) ||
        order.id_pedido.toString().includes(searchTerm)
      )
    })
    .slice()
    .sort((a, b) => {
      const aNeedsConfirm = a.estado === "pendiente_confirmar" ? 0 : 1
      const bNeedsConfirm = b.estado === "pendiente_confirmar" ? 0 : 1
      if (aNeedsConfirm !== bNeedsConfirm) return aNeedsConfirm - bNeedsConfirm
      return compareKitchenOrders(
        {
          id: a.id_pedido,
          elapsed: elapsedMs(a.hora_creacion, now) ?? 0,
          isNew: (feed.freshUntil.get(a.id_pedido) ?? 0) > now,
        },
        {
          id: b.id_pedido,
          elapsed: elapsedMs(b.hora_creacion, now) ?? 0,
          isNew: (feed.freshUntil.get(b.id_pedido) ?? 0) > now,
        },
      )
    })

  const connectionLabel =
    feed.connection === "live" ? "En vivo" : feed.connection === "offline" ? "Sin conexión" : "Reconectando"
  const updatedLabel =
    feed.lastUpdated == null
      ? ""
      : new Date(feed.lastUpdated).toLocaleTimeString("es-AR", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          timeZone: "America/Argentina/Buenos_Aires",
        })

  if (feed.loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <div className="text-center max-w-md">
          <ChefHat className="h-12 w-12 text-red-600 mx-auto mb-4" />
          <p className="text-lg mb-6">Cargando pedidos...</p>
          {!soundReady && !muted && (
            <button
              type="button"
              onClick={enableSound}
              className="w-full rounded-lg bg-red-600 px-4 py-4 text-white shadow-sm hover:bg-red-700"
            >
              <span className="block text-lg font-semibold">Activar sonido</span>
              <span className="block text-sm font-normal text-red-50">
                Tocá una vez. El navegador no deja sonar solo.
              </span>
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="sr-only" aria-live="assertive">
        {announce}
      </div>
      <div className="max-w-7xl mx-auto">
        <div className="bg-card rounded-lg shadow-sm p-6 mb-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {onBack && (
                <Button variant="ghost" size="icon" onClick={onBack} className="text-red-600 hover:bg-red-50">
                  <ArrowLeft className="h-5 w-5" />
                </Button>
              )}
              <ChefHat className="h-8 w-8 text-red-600" />
              <div>
                <h1 className="text-2xl font-bold text-red-600">Panel de Cocina</h1>
                <p className="text-muted-foreground">
                  {feed.orders.length === 1 ? "1 pedido en curso" : `${feed.orders.length} pedidos en curso`}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 text-sm text-foreground mr-1">
                <span
                  className={cn(
                    "h-2.5 w-2.5 rounded-full",
                    feed.connection === "live" && "bg-green-600",
                    feed.connection === "reconnecting" && "bg-amber-500",
                    feed.connection === "offline" && "bg-red-600",
                  )}
                />
                {connectionLabel}
                {updatedLabel ? ` · ${updatedLabel}` : ""}
              </span>
              {wake.held && <span className="text-sm text-muted-foreground">Pantalla despierta</span>}
              {soundReady && !muted ? (
                <Button
                  onClick={muteSound}
                  variant="outline"
                  className="border-red-600 text-red-600 hover:bg-red-50 bg-transparent"
                  aria-pressed="true"
                >
                  <VolumeX className="h-4 w-4 mr-2" />
                  Silenciar
                </Button>
              ) : (
                <Button onClick={enableSound} className="bg-red-600 text-white hover:bg-red-700" aria-pressed="false">
                  <Volume2 className="h-4 w-4 mr-2" />
                  Activar sonido
                </Button>
              )}
              <Button
                onClick={feed.refresh}
                variant="outline"
                className="border-red-600 text-red-600 hover:bg-red-50 bg-transparent"
              >
                Actualizar
              </Button>
              {onLogout && (
                <Button
                  onClick={onLogout}
                  variant="outline"
                  className="border-red-600 text-red-600 hover:bg-red-50 bg-transparent"
                >
                  <LogOut className="h-4 w-4 mr-2" />
                  Cerrar Sesión
                </Button>
              )}
            </div>
          </div>
        </div>

        {!soundReady && !muted && (
          <button
            type="button"
            onClick={enableSound}
            className="w-full mb-6 rounded-lg bg-red-600 px-4 py-4 text-left text-white shadow-sm hover:bg-red-700"
          >
            <span className="block text-lg font-semibold">Activar sonido</span>
            <span className="block text-sm font-normal text-red-50">
              Tocá una vez. El navegador no deja sonar solo, y así te avisa cuando entra un pedido.
            </span>
          </button>
        )}

        {actionError && (
          <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{actionError}</p>
        )}

        {feed.loadError && feed.orders.length > 0 && (
          <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {feed.loadError}
          </p>
        )}

        <div className="mb-6">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por nombre, teléfono o número de pedido..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        {feed.loadError && feed.orders.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center">
              <ChefHat className="h-16 w-16 text-red-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-foreground mb-2">No se pudieron cargar los pedidos</h3>
              <p className="text-muted-foreground">{feed.loadError}</p>
            </CardContent>
          </Card>
        ) : filteredOrders.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center">
              <ChefHat className="h-16 w-16 text-red-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-foreground mb-2">
                {searchTerm ? "No se encontraron pedidos" : "No hay pedidos activos"}
              </h3>
              <p className="text-muted-foreground">
                {searchTerm
                  ? "Intenta con otros términos de búsqueda"
                  : "Los nuevos pedidos aparecen solos y suenan si el audio está activo"}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredOrders.map((order) => {
              const elapsed = elapsedMs(order.hora_creacion, now)
              const pace = kitchenPace(elapsed)
              const isNew = (feed.freshUntil.get(order.id_pedido) ?? 0) > now
              const paceLabel = PACE_LABEL[pace]
              return (
                <Card
                  key={order.id_pedido}
                  className={cn(
                    "border-l-4",
                    isNew && "kitchen-order-new border-l-red-600 bg-red-50",
                    !isNew && order.estado === "pendiente_confirmar" && "border-l-amber-500 bg-amber-50",
                    !isNew && order.estado !== "pendiente_confirmar" && pace === "tarde" && "border-l-red-700 bg-red-50",
                    !isNew && order.estado !== "pendiente_confirmar" && pace === "demorado" && "border-l-amber-500",
                    !isNew && order.estado !== "pendiente_confirmar" && pace === "ok" && "border-l-red-600",
                  )}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-lg">Pedido #{order.id_pedido}</CardTitle>
                      <div className="flex items-center gap-2">
                        {isNew && <Badge className="bg-red-600 text-white">NUEVO</Badge>}
                        {order.origen === "online" && (
                          <Badge variant="outline" className="border-amber-500 text-amber-800">
                            Online
                          </Badge>
                        )}
                        <Badge className={`${getStatusColor(order.estado)} text-white`}>
                          {KITCHEN_STATUSES.find((status) => status.value === order.estado)?.label || order.estado}
                        </Badge>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                      <Clock className="h-4 w-4" />
                      <span>{formatTime(order.hora_creacion)}</span>
                      {elapsed != null && (
                        <span
                          className={cn(
                            "font-semibold",
                            pace === "tarde" && "text-red-700",
                            pace === "demorado" && "text-amber-700",
                            pace === "ok" && "text-foreground",
                          )}
                        >
                          · {elapsed < 60_000 ? "recién entró" : `hace ${formatElapsed(elapsed)}`}
                          {paceLabel ? ` · ${paceLabel}` : ""}
                        </span>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm">
                        <User className="h-4 w-4 text-red-500" />
                        <span className="font-medium">{formatClientName(order)}</span>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-red-600">
                        <Phone className="h-4 w-4" />
                        {order.telefono_cliente}
                      </div>
                      {order.direccion_cliente && (
                        <div className="flex items-start gap-2 text-sm text-red-600">
                          <MapPin className="h-4 w-4 mt-0.5" />
                          <span className="text-xs">{order.direccion_cliente}</span>
                        </div>
                      )}
                    </div>

                    <Separator />

                    <div className="space-y-2">
                      <h4 className="font-medium text-sm">Productos:</h4>
                      {(order.detalles || []).map((item) => (
                        <div key={item.id_detalle} className="bg-red-50 p-3 rounded-lg">
                          <div className="flex justify-between items-start mb-1">
                            <span className="font-medium text-sm">{item.producto_nombre}</span>
                            <span className="text-sm font-medium">x{item.cantidad}</span>
                          </div>
                          {item.observaciones && (
                            <p className="text-xs text-red-600 italic">Obs: {item.observaciones}</p>
                          )}
                          <div className="text-xs text-red-500 mt-1">${Math.round(Number(item.precio || 0))} c/u</div>
                        </div>
                      ))}
                    </div>

                    {order.tipo_pedido === "envio" && Number(order.costo_envio || 0) > 0 && (
                      <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
                        <div className="flex justify-between items-start mb-1">
                          <span className="font-medium text-sm">Costo de Envío</span>
                          <span className="text-sm font-medium">x1</span>
                        </div>
                        <div className="text-xs text-blue-600 mt-1">${Math.round(Number(order.costo_envio))} c/u</div>
                      </div>
                    )}

                    {order.observaciones && (
                      <>
                        <Separator />
                        <div>
                          <h4 className="font-medium text-sm mb-1">Observaciones del pedido:</h4>
                          <p className="text-sm text-red-600 italic">{order.observaciones}</p>
                        </div>
                      </>
                    )}

                    <Separator />

                    {order.estado === "pendiente_confirmar" && (
                      <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 space-y-2">
                        <p className="text-sm font-medium text-amber-900">
                          Hay que confirmar este pedido online antes de prepararlo.
                        </p>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            className="bg-amber-700 hover:bg-amber-800"
                            onClick={() => updateOrderStatus(order.id_pedido, "pendiente")}
                          >
                            Confirmar
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => updateOrderStatus(order.id_pedido, "cancelado")}>
                            Rechazar
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      <label className="text-sm font-medium">Cambiar estado:</label>
                      <Select value={order.estado} onValueChange={(value) => updateOrderStatus(order.id_pedido, value)}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {KITCHEN_STATUSES.map((status) => (
                            <SelectItem key={status.value} value={status.value}>
                              {status.label}
                            </SelectItem>
                          ))}
                          {!KITCHEN_STATUSES.some((status) => status.value === order.estado) && order.estado ? (
                            <SelectItem value={order.estado}>{order.estado}</SelectItem>
                          ) : null}
                        </SelectContent>
                      </Select>
                    </div>

                    {canDeleteOrders && (
                      <div className="pt-2">
                        <Button
                          onClick={() => deleteOrder(order.id_pedido)}
                          variant="outline"
                          size="sm"
                          className="w-full border-red-600 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4 mr-2" />
                          Eliminar Pedido
                        </Button>
                      </div>
                    )}

                    <Separator />

                    <div className="bg-red-50 p-3 rounded-lg">
                      <div className="flex justify-between items-center">
                        <span className="font-medium">Total:</span>
                        <span className="text-lg font-bold text-red-600">${Math.round(Number(order.total || 0))}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
