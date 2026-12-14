"use client"

import { useEffect, useState } from "react"
import { ArrowLeft, Download, Search } from "lucide-react"
import { HoursChart, ProductRevenueChart, SalesByDayChart } from "@/components/admin/stats-charts"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useToast } from "@/hooks/use-toast"
import {
  addDays,
  cordobaToday,
  formatDisplayDate,
  formatMoney,
  formatQuantity,
  HISTORY_PAGE_SIZE,
  ORDER_STATUSES,
  tipoLabel,
  turnoLabel,
  type Turno,
} from "@/lib/stats-format"

type DayPoint = {
  fecha: string
  manana: number
  tarde: number
  pedidosManana: number
  pedidosTarde: number
}

type ProductPoint = { id: number; nombre: string; unidad: string; cantidad: number; ventas: number }

type StatsReport = {
  resumen: { pedidos: number; ventas: number; ticketPromedio: number }
  porDia: DayPoint[]
  porTurno: Array<{ turno: Turno; pedidos: number; ventas: number }>
  porTipo: Array<{ tipo: string; pedidos: number; ventas: number }>
  porHora: Array<{ hora: number; pedidos: number; ventas: number }>
  topCantidad: ProductPoint[]
  topVentas: ProductPoint[]
  clientes: Array<{ nombre: string; telefono: string; pedidos: number; ventas: number; ultima: string }>
}

type HistoryRow = {
  id: number
  numero: string
  cliente: string
  telefono: string
  tipo: string
  estado: string
  total: number
  fecha: string
  hora: string
  turno: Turno
}

type HistoryPage = { total: number; pedidos: HistoryRow[] }

type OrderDetail = HistoryRow & {
  observaciones: string
  metodoPago: string
  costoEnvio: number
  tomadoPorTelefono: boolean
  direccion: string
  empleado: string
  vendedor: string
  items: Array<{ nombre: string; cantidad: number; unidad: string; subtotal: number; observaciones: string }>
}

const fieldClass = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm"

export function StatsSection({ onBack }: { onBack: () => void }) {
  const today = cordobaToday()
  const { toast } = useToast()
  const [desde, setDesde] = useState(() => addDays(today, -13))
  const [hasta, setHasta] = useState(today)
  const [turno, setTurno] = useState<"todos" | Turno>("todos")
  const [estado, setEstado] = useState("todos")
  const [draftQ, setDraftQ] = useState("")
  const [appliedQ, setAppliedQ] = useState("")
  const [page, setPage] = useState(1)
  const [report, setReport] = useState<StatsReport | null>(null)
  const [history, setHistory] = useState<HistoryPage | null>(null)
  const [statsError, setStatsError] = useState("")
  const [historyError, setHistoryError] = useState("")
  const [statsLoading, setStatsLoading] = useState(true)
  const [historyLoading, setHistoryLoading] = useState(true)
  const [detail, setDetail] = useState<OrderDetail | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState("")

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    const params = new URLSearchParams({ desde, hasta, turno })
    setStatsLoading(true)
    setStatsError("")
    fetch(`/api/admin/stats?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}))
        if (!active) return
        if (!response.ok) throw new Error(body.error || "No se pudieron cargar las estadísticas")
        setReport(body as StatsReport)
      })
      .catch((error: unknown) => {
        if (!active || (error instanceof DOMException && error.name === "AbortError")) return
        setReport(null)
        setStatsError(error instanceof Error ? error.message : "No se pudieron cargar las estadísticas")
      })
      .finally(() => {
        if (active) setStatsLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [desde, hasta, turno])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    setHistoryLoading(true)
    setHistoryError("")
    fetch("/api/admin/history", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({ desde, hasta, turno, estado, q: appliedQ, pagina: page }),
    })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}))
        if (!active) return
        if (!response.ok) throw new Error(body.error || "No se pudo cargar el historial")
        setHistory({ total: Number(body.total) || 0, pedidos: body.pedidos ?? [] })
      })
      .catch((error: unknown) => {
        if (!active || (error instanceof DOMException && error.name === "AbortError")) return
        setHistory(null)
        setHistoryError(error instanceof Error ? error.message : "No se pudo cargar el historial")
      })
      .finally(() => {
        if (active) setHistoryLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [desde, hasta, turno, estado, appliedQ, page])

  function applyDates(nextFrom: string, nextTo: string) {
    setDesde(nextFrom)
    setHasta(nextTo)
    setPage(1)
  }

  async function download(vista: "ventas" | "historial") {
    const response =
      vista === "ventas"
        ? await fetch(`/api/admin/stats/export?vista=ventas&desde=${desde}&hasta=${hasta}&turno=${turno}`)
        : await fetch("/api/admin/stats/export", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ vista, desde, hasta, turno, estado, q: appliedQ }),
          })
    if (!response.ok) {
      const body = await response.json().catch(() => ({}))
      toast({
        title: "No se pudo descargar",
        description: body.error || "Probá de nuevo",
        variant: "destructive",
      })
      return
    }
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = vista === "ventas" ? `ventas-${desde}-a-${hasta}.csv` : `historial-${desde}-a-${hasta}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  async function openDetail(id: number) {
    setDetailOpen(true)
    setDetail(null)
    setDetailError("")
    setDetailLoading(true)
    try {
      const response = await fetch(`/api/admin/history/${id}`)
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || "No se pudo abrir el pedido")
      setDetail(body as OrderDetail)
    } catch (error) {
      setDetailError(error instanceof Error ? error.message : "No se pudo abrir el pedido")
    } finally {
      setDetailLoading(false)
    }
  }

  const pages = Math.max(1, Math.ceil((history?.total ?? 0) / HISTORY_PAGE_SIZE))
  const retiro = report?.porTipo.find((item) => item.tipo === "retiro")
  const envio = report?.porTipo.find((item) => item.tipo === "envio")
  const tipoTotal = (retiro?.pedidos ?? 0) + (envio?.pedidos ?? 0)
  const retiroPct = tipoTotal > 0 ? Math.round(((retiro?.pedidos ?? 0) / tipoTotal) * 100) : 0

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-5 sm:px-6">
          <Button variant="outline" className="h-11" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" />
            Volver
          </Button>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">Resúmenes</p>
            <h1 className="text-3xl font-bold tracking-tight">Estadísticas</h1>
            <p className="text-sm text-muted-foreground">Ventas, turnos e historial, en hora de Córdoba.</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
        <Card>
          <CardContent className="grid gap-3 pt-6 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="stats-desde">Desde</Label>
              <Input id="stats-desde" type="date" value={desde} onChange={(event) => { if (event.target.value) applyDates(event.target.value, hasta) }} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="stats-hasta">Hasta</Label>
              <Input id="stats-hasta" type="date" value={hasta} onChange={(event) => { if (event.target.value) applyDates(desde, event.target.value) }} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="stats-turno">Turno</Label>
              <select
                id="stats-turno"
                className={fieldClass}
                value={turno}
                onChange={(event) => {
                  setTurno(event.target.value as "todos" | Turno)
                  setPage(1)
                }}
              >
                <option value="todos">Todos los turnos</option>
                <option value="manana">Mañana (antes de las 14)</option>
                <option value="tarde">Tarde (desde las 14)</option>
              </select>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <Button type="button" variant="outline" onClick={() => applyDates(today, today)}>
                Hoy
              </Button>
              <Button type="button" variant="outline" onClick={() => applyDates(addDays(today, -6), today)}>
                7 días
              </Button>
              <Button type="button" variant="outline" onClick={() => applyDates(addDays(today, -29), today)}>
                30 días
              </Button>
            </div>
          </CardContent>
        </Card>

        <p className="text-sm text-muted-foreground">
          El día y el turno usan la hora de retiro o envío en Córdoba. Mañana es antes de las 14:00. Los pedidos
          cancelados no entran en las ventas. El total es el que quedó guardado en el pedido.
        </p>

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => void download("ventas")}>
            <Download className="h-4 w-4" />
            Descargar ventas (CSV)
          </Button>
          <Button type="button" variant="outline" onClick={() => void download("historial")}>
            <Download className="h-4 w-4" />
            Descargar historial (CSV)
          </Button>
        </div>

        <Tabs defaultValue="resumen">
          <TabsList className="grid h-auto w-full grid-cols-2 sm:w-auto">
            <TabsTrigger value="resumen">Resumen</TabsTrigger>
            <TabsTrigger value="historial">Historial</TabsTrigger>
          </TabsList>

          <TabsContent value="resumen" className="space-y-4">
            {statsError ? (
              <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
                {statsError}
              </p>
            ) : null}
            {statsLoading && !report ? <p className="text-sm text-muted-foreground">Cargando estadísticas…</p> : null}
            {report ? (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Kpi title="Ventas" value={formatMoney(report.resumen.ventas)} />
                  <Kpi title="Pedidos" value={String(report.resumen.pedidos)} />
                  <Kpi title="Ticket promedio" value={formatMoney(report.resumen.ticketPromedio)} />
                </div>

                <Card>
                  <CardHeader>
                    <CardTitle>Ventas por día</CardTitle>
                    <p className="text-sm text-muted-foreground">Rojo: mañana. Ámbar: tarde. Podés deslizar el gráfico si hay muchos días.</p>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {report.resumen.pedidos === 0 ? (
                      <div className="rounded-xl border border-dashed bg-muted/40 px-6 py-10 text-center">
                        <p className="text-base font-medium text-foreground">No hay pedidos en este período.</p>
                        <p className="mt-1 text-sm text-muted-foreground">Probá otro rango o el turno de la tarde.</p>
                      </div>
                    ) : (
                      <SalesByDayChart days={report.porDia} />
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                      {report.porTurno.map((item) => (
                        <div key={item.turno} className="rounded-md border p-3">
                          <p className="text-sm text-muted-foreground">{turnoLabel(item.turno)}</p>
                          <p className="text-lg font-semibold">{formatMoney(item.ventas)}</p>
                          <p className="text-sm">{item.pedidos} pedidos</p>
                        </div>
                      ))}
                    </div>
                    <div className="max-h-96 overflow-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Fecha</TableHead>
                            <TableHead>Mañana</TableHead>
                            <TableHead>Tarde</TableHead>
                            <TableHead>Total</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {report.porDia.map((day) => (
                            <TableRow key={day.fecha}>
                              <TableCell>{formatDisplayDate(day.fecha)}</TableCell>
                              <TableCell>
                                {formatMoney(day.manana)}
                                <span className="block text-xs text-muted-foreground">{day.pedidosManana} ped.</span>
                              </TableCell>
                              <TableCell>
                                {formatMoney(day.tarde)}
                                <span className="block text-xs text-muted-foreground">{day.pedidosTarde} ped.</span>
                              </TableCell>
                              <TableCell>{formatMoney(day.manana + day.tarde)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>

                <div className="grid gap-4 lg:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle>Retiro y envío</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {tipoTotal === 0 ? (
                        <p className="text-sm text-muted-foreground">Sin pedidos en este período.</p>
                      ) : (
                        <div
                          className="flex h-4 overflow-hidden rounded-full bg-muted"
                          role="img"
                          aria-label={`Retiro ${retiroPct} por ciento, envío ${100 - retiroPct} por ciento`}
                        >
                          <div className="bg-rose-800" style={{ width: `${retiroPct}%` }} />
                          <div className="bg-amber-700" style={{ width: `${100 - retiroPct}%` }} />
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-3 text-sm">
                        <TipoStat label="Retiro" pedidos={retiro?.pedidos ?? 0} ventas={retiro?.ventas ?? 0} />
                        <TipoStat label="Envío" pedidos={envio?.pedidos ?? 0} ventas={envio?.ventas ?? 0} />
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Horas con más pedidos</CardTitle>
                      <p className="text-sm text-muted-foreground">Según la hora de retiro o envío.</p>
                    </CardHeader>
                    <CardContent>
                      <HoursChart hours={report.porHora} />
                    </CardContent>
                  </Card>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle>Productos por plata</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {report.topVentas.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Sin productos en este período.</p>
                      ) : (
                        <ProductRevenueChart products={report.topVentas} />
                      )}
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader>
                      <CardTitle>Productos por cantidad</CardTitle>
                      <p className="text-sm text-muted-foreground">Kilos y unidades van separados, no se suman entre sí.</p>
                    </CardHeader>
                    <CardContent>
                      <ProductTable products={report.topCantidad} />
                    </CardContent>
                  </Card>
                </div>

                <Card>
                  <CardHeader>
                    <CardTitle>Clientes frecuentes</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      Solo lo ve un administrador. El teléfono queda enmascarado y no se escribe en los logs.
                    </p>
                  </CardHeader>
                  <CardContent>
                    {report.clientes.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No hay clientes con teléfono en este período.</p>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Cliente</TableHead>
                            <TableHead>Teléfono</TableHead>
                            <TableHead>Pedidos</TableHead>
                            <TableHead>Gastó</TableHead>
                            <TableHead>Última</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {report.clientes.map((customer) => (
                            <TableRow key={`${customer.nombre}-${customer.telefono}-${customer.ultima}`}>
                              <TableCell>{customer.nombre}</TableCell>
                              <TableCell>{customer.telefono}</TableCell>
                              <TableCell>{customer.pedidos}</TableCell>
                              <TableCell>{formatMoney(customer.ventas)}</TableCell>
                              <TableCell>{customer.ultima ? formatDisplayDate(customer.ultima) : "-"}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                </Card>
              </>
            ) : null}
          </TabsContent>

          <TabsContent value="historial" className="space-y-4">
            <form
              className="grid gap-3 sm:grid-cols-[1fr_180px_auto]"
              onSubmit={(event) => {
                event.preventDefault()
                setAppliedQ(draftQ.trim())
                setPage(1)
              }}
            >
              <div className="space-y-1">
                <Label htmlFor="stats-q">Cliente, teléfono o número</Label>
                <Input
                  id="stats-q"
                  value={draftQ}
                  onChange={(event) => setDraftQ(event.target.value)}
                  placeholder="Pérez, 351… o 012"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="stats-estado">Estado</Label>
                <select
                  id="stats-estado"
                  className={fieldClass}
                  value={estado}
                  onChange={(event) => {
                    setEstado(event.target.value)
                    setPage(1)
                  }}
                >
                  <option value="todos">Todos</option>
                  {ORDER_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status.charAt(0).toUpperCase() + status.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <Button type="submit" className="w-full sm:w-auto">
                  <Search className="h-4 w-4" />
                  Buscar
                </Button>
              </div>
            </form>

            {historyError ? (
              <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
                {historyError}
              </p>
            ) : null}
            {historyLoading && !history ? <p className="text-sm text-muted-foreground">Cargando historial…</p> : null}
            {history ? (
              <>
                <p className="text-sm text-muted-foreground">{history.total} pedidos</p>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nº</TableHead>
                      <TableHead className="hidden sm:table-cell">Fecha</TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead className="hidden md:table-cell">Turno</TableHead>
                      <TableHead className="hidden lg:table-cell">Tipo</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Total</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.pedidos.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-muted-foreground">
                          No hay pedidos con esos filtros.
                        </TableCell>
                      </TableRow>
                    ) : (
                      history.pedidos.map((order) => (
                        <TableRow key={order.id}>
                          <TableCell className="font-medium">{order.numero}</TableCell>
                          <TableCell className="hidden sm:table-cell">
                            {formatDisplayDate(order.fecha)} {order.hora}
                          </TableCell>
                          <TableCell>{order.cliente}</TableCell>
                          <TableCell className="hidden md:table-cell">{turnoLabel(order.turno)}</TableCell>
                          <TableCell className="hidden lg:table-cell">{tipoLabel(order.tipo)}</TableCell>
                          <TableCell>
                            <Badge variant="outline">{order.estado || "Sin estado"}</Badge>
                          </TableCell>
                          <TableCell>{formatMoney(order.total)}</TableCell>
                          <TableCell>
                            <Button type="button" variant="outline" size="sm" onClick={() => void openDetail(order.id)}>
                              Ver
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
                <div className="flex items-center justify-between gap-3">
                  <Button type="button" variant="outline" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
                    Anterior
                  </Button>
                  <p className="text-sm text-muted-foreground">
                    Página {page} de {pages}
                  </p>
                  <Button type="button" variant="outline" disabled={page >= pages} onClick={() => setPage((current) => current + 1)}>
                    Siguiente
                  </Button>
                </div>
              </>
            ) : null}
          </TabsContent>
        </Tabs>
      </main>

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-h-[85vh] w-[calc(100%-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{detail ? `Pedido ${detail.numero}` : "Pedido"}</DialogTitle>
            <DialogDescription>
              {detail ? `${formatDisplayDate(detail.fecha)} ${detail.hora} · ${turnoLabel(detail.turno)}` : "Detalle del pedido"}
            </DialogDescription>
          </DialogHeader>
          {detailLoading ? <p className="text-sm text-muted-foreground">Cargando pedido…</p> : null}
          {detailError ? (
            <p role="alert" className="text-sm text-destructive">
              {detailError}
            </p>
          ) : null}
          {detail ? (
            <div className="space-y-3 text-sm">
              <p>
                <span className="text-muted-foreground">Cliente: </span>
                {detail.cliente}
              </p>
              <p>
                <span className="text-muted-foreground">Teléfono: </span>
                {detail.telefono || "-"}
              </p>
              <p>
                <span className="text-muted-foreground">Tipo: </span>
                {tipoLabel(detail.tipo)} · {detail.estado || "Sin estado"}
              </p>
              {detail.direccion ? (
                <p>
                  <span className="text-muted-foreground">Dirección: </span>
                  {detail.direccion}
                </p>
              ) : null}
              <p>
                <span className="text-muted-foreground">Pago: </span>
                {detail.metodoPago || "-"}
                {detail.tomadoPorTelefono ? " · tomado por teléfono" : ""}
              </p>
              <p>
                <span className="text-muted-foreground">Total guardado: </span>
                {formatMoney(detail.total)}
                {detail.costoEnvio > 0 ? ` · envío registrado ${formatMoney(detail.costoEnvio)}` : ""}
              </p>
              {detail.empleado ? (
                <p>
                  <span className="text-muted-foreground">Tomó el pedido: </span>
                  {detail.empleado}
                  {detail.vendedor ? ` · vendedor ${detail.vendedor}` : ""}
                </p>
              ) : null}
              {detail.observaciones ? (
                <p>
                  <span className="text-muted-foreground">Notas: </span>
                  {detail.observaciones}
                </p>
              ) : null}
              <ul className="space-y-2 border-t pt-3">
                {detail.items.map((item, index) => (
                  <li key={`${item.nombre}-${index}`} className="flex items-start justify-between gap-3">
                    <span>
                      {item.nombre}
                      <span className="block text-xs text-muted-foreground">
                        {formatQuantity(item.cantidad, item.unidad)}
                        {item.observaciones ? ` · ${item.observaciones}` : ""}
                      </span>
                    </span>
                    <span>{formatMoney(item.subtotal)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Kpi({ title, value }: { title: string; value: string }) {
  return (
    <Card className="border-primary/15 shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-3xl font-bold tracking-tight text-primary">{value}</p>
      </CardContent>
    </Card>
  )
}

function TipoStat({ label, pedidos, ventas }: { label: string; pedidos: number; ventas: number }) {
  return (
    <div>
      <p className="font-medium">{label}</p>
      <p>{pedidos} pedidos</p>
      <p className="text-muted-foreground">{formatMoney(ventas)}</p>
    </div>
  )
}

function ProductTable({ products }: { products: ProductPoint[] }) {
  if (products.length === 0) return <p className="text-sm text-muted-foreground">Sin productos en este período.</p>
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Producto</TableHead>
          <TableHead>Cantidad</TableHead>
          <TableHead>Ventas</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {products.map((product) => (
          <TableRow key={`${product.id}-${product.unidad}`}>
            <TableCell>{product.nombre}</TableCell>
            <TableCell>{formatQuantity(product.cantidad, product.unidad)}</TableCell>
            <TableCell>{formatMoney(product.ventas)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
