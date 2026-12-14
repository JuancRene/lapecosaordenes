"use client"

import { useEffect, useMemo, useState } from "react"
import { Minus, Plus, ShoppingBag, ArrowLeft } from "lucide-react"

type ShiftId = "mañana" | "tarde"

type Product = {
  id: number
  nombre: string
  descripcion: string | null
  imagen: string | null
  precio: number
  tipoPrecio: string
  categoria: string
}

type Shift = { id: ShiftId; activo: boolean; desde: string; hasta: string }

type Menu = {
  abierto: boolean
  costoEnvio: number | null
  turnos: { fecha: string; turnos: Shift[] }[]
  categorias: { nombre: string; productos: Product[] }[]
  pagos: { id: string; titulo: string; detalle: string; disponible: boolean }[]
}

type CartLine = { id: number; cantidad: number }

const CART_KEY = "pecosa-cart"

function pesos(value: number) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(value || 0)
}

function isWeight(tipo: string) {
  return tipo === "peso" || tipo === "kilo"
}

function fechaLabel(fecha: string) {
  const [year, month, day] = fecha.split("-").map(Number)
  const date = new Date(year, (month || 1) - 1, day || 1)
  const weekday = date.toLocaleDateString("es-AR", { weekday: "long" })
  return `${weekday} ${day}/12`
}

export function OnlineMenu() {
  const [menu, setMenu] = useState<Menu | null>(null)
  const [loadError, setLoadError] = useState("")
  const [cart, setCart] = useState<CartLine[]>([])
  const [step, setStep] = useState<"menu" | "datos">("menu")
  const [category, setCategory] = useState("")
  const [sending, setSending] = useState(false)
  const [formError, setFormError] = useState("")
  const [startedAt] = useState(() => Date.now())
  const [empresa, setEmpresa] = useState("")
  const [nombre, setNombre] = useState("")
  const [apellido, setApellido] = useState("")
  const [telefono, setTelefono] = useState("")
  const [tipo, setTipo] = useState<"retiro" | "envio">("retiro")
  const [calle, setCalle] = useState("")
  const [numero, setNumero] = useState("")
  const [piso, setPiso] = useState("")
  const [departamento, setDepartamento] = useState("")
  const [fecha, setFecha] = useState("")
  const [turno, setTurno] = useState<ShiftId | "">("")
  const [notas, setNotas] = useState("")
  const [pago, setPago] = useState("efectivo")

  useEffect(() => {
    const saved = sessionStorage.getItem(CART_KEY)
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as CartLine[]
        if (Array.isArray(parsed)) setCart(parsed.filter((line) => line && Number(line.id) > 0 && Number(line.cantidad) > 0))
      } catch {
        sessionStorage.removeItem(CART_KEY)
      }
    }

    fetch("/api/public/menu")
      .then(async (response) => {
        const data = await response.json().catch(() => null)
        if (!response.ok) throw new Error(data?.error || "No se pudo cargar el menú.")
        setMenu(data)
        const firstDay = data.turnos?.find((day: { turnos: Shift[] }) => day.turnos.some((shift) => shift.activo))
        if (firstDay) {
          setFecha(firstDay.fecha)
          const firstShift = firstDay.turnos.find((shift: Shift) => shift.activo)
          if (firstShift) setTurno(firstShift.id)
        }
        if (data.pagos?.[0]?.id) setPago(data.pagos[0].id)
      })
      .catch((error) => setLoadError(error instanceof Error ? error.message : "No se pudo cargar el menú."))
  }, [])

  useEffect(() => {
    sessionStorage.setItem(CART_KEY, JSON.stringify(cart))
  }, [cart])

  const products = useMemo(() => new Map((menu?.categorias ?? []).flatMap((group) => group.productos).map((product) => [product.id, product])), [menu])

  const countFor = (id: number) => cart.find((line) => line.id === id)?.cantidad ?? 0

  const setQuantity = (id: number, cantidad: number) => {
    setCart((current) => {
      const product = products.get(id)
      if (!product) return current
      const next = isWeight(product.tipoPrecio) ? Math.round(cantidad * 1000) / 1000 : Math.round(cantidad)
      if (next <= 0) return current.filter((line) => line.id !== id)
      const max = isWeight(product.tipoPrecio) ? 20 : 40
      const capped = Math.min(next, max)
      const exists = current.some((line) => line.id === id)
      if (!exists) return [...current, { id, cantidad: capped }]
      return current.map((line) => (line.id === id ? { ...line, cantidad: capped } : line))
    })
  }

  const stepOf = (product: Product) => (isWeight(product.tipoPrecio) ? 0.25 : 1)

  const subtotal = cart.reduce((sum, line) => {
    const product = products.get(line.id)
    if (!product) return sum
    return sum + Math.round(line.cantidad * product.precio)
  }, 0)
  const envio = tipo === "envio" ? Math.round(menu?.costoEnvio || 0) : 0
  const total = subtotal + envio
  const unidades = cart.reduce((sum, line) => sum + (Number.isInteger(line.cantidad) ? line.cantidad : 1), 0)

  const selectedDay = menu?.turnos.find((day) => day.fecha === fecha)
  const openShifts = selectedDay?.turnos.filter((shift) => shift.activo) ?? []

  async function submitOrder() {
    if (!menu?.abierto) {
      setFormError("En este momento el local no toma pedidos online.")
      return
    }
    setSending(true)
    setFormError("")
    try {
      const response = await fetch("/api/public/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre,
          apellido,
          telefono,
          tipo,
          calle,
          numero,
          piso,
          departamento,
          fecha,
          turno,
          notas,
          pago,
          items: cart.map((line) => ({ id: line.id, cantidad: line.cantidad })),
          empresa,
          formulario_en: startedAt,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || !data.token) {
        setFormError(data.error || "No se pudo enviar el pedido.")
        return
      }
      sessionStorage.removeItem(CART_KEY)
      window.location.assign(`/pedido/${data.token}`)
    } catch {
      setFormError("No se pudo enviar el pedido. Revisá tu conexión.")
    } finally {
      setSending(false)
    }
  }

  if (loadError || !menu) {
    return (
      <div className="min-h-screen bg-[#fff7f2] text-stone-900">
        <header className="border-b border-orange-100">
          <div className="mx-auto max-w-6xl px-4 py-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-red-700">La Pecosa</p>
            <h1 className="text-2xl font-semibold">Pedí online</h1>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8">
          <div className="rounded-3xl bg-white p-5 shadow-sm">
            <p className="text-stone-700">{loadError || "Cargando el menú…"}</p>
            {loadError && (
              <button type="button" onClick={() => window.location.reload()} className="mt-4 h-11 rounded-full bg-red-700 px-5 text-sm font-semibold text-white">
                Reintentar
              </button>
            )}
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="pecosa min-h-screen bg-[#f6f1e7] text-[#1c1612]">
      <header className="sticky top-0 z-20 border-b border-[#eadfce] bg-[#fffaf3]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-red-700">La Pecosa</p>
            <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Pedí online</h1>
          </div>
          <a href="/" className="text-sm text-stone-500 underline-offset-4 hover:underline">
            Soy del local
          </a>
        </div>
      </header>

      {step === "menu" ? (
        <main className="mx-auto max-w-6xl px-4 pb-28 pt-4">
          {!menu.abierto && (
            <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              Ahora podés mirar el menú, pero el local no está tomando pedidos online.
            </div>
          )}
          <p className="mb-4 text-sm text-stone-600">Retiro o envío. Pagás cuando lo recibís, en efectivo o por transferencia.</p>

          {menu.categorias.length === 0 ? (
            <div className="rounded-3xl bg-white px-5 py-10 text-center shadow-sm">
              <p className="text-lg font-medium">El menú online todavía no tiene productos.</p>
              <p className="mt-2 text-sm text-stone-600">El local los está cargando.</p>
            </div>
          ) : (
            <>
              <div className="sticky top-[69px] z-10 -mx-4 mb-4 flex gap-2 overflow-x-auto bg-[#fff7f2]/95 px-4 py-2">
                {menu.categorias.map((group) => (
                  <button
                    key={group.nombre}
                    type="button"
                    onClick={() => {
                      setCategory(group.nombre)
                      document.getElementById(`cat-${group.nombre}`)?.scrollIntoView({ behavior: "smooth", block: "start" })
                    }}
                    className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${category === group.nombre ? "bg-red-700 text-white" : "bg-white text-stone-700 shadow-sm"}`}
                  >
                    {group.nombre}
                  </button>
                ))}
              </div>

              <div className="space-y-8">
                {menu.categorias.map((group) => (
                  <section key={group.nombre} id={`cat-${group.nombre}`} className="scroll-mt-32">
                    <h2 className="mb-3 text-xl font-semibold">{group.nombre}</h2>
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                      {group.productos.map((product) => {
                        const cantidad = countFor(product.id)
                        const step = stepOf(product)
                        return (
                          <article key={product.id} className="flex gap-3 rounded-3xl bg-white p-3 shadow-sm">
                            {product.imagen ? (
                              <img src={product.imagen} alt="" className="h-24 w-24 shrink-0 rounded-2xl object-cover" />
                            ) : (
                              <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-orange-100 text-2xl font-semibold text-red-800">
                                {product.nombre.slice(0, 1)}
                              </div>
                            )}
                            <div className="flex min-w-0 flex-1 flex-col">
                              <h3 className="font-semibold leading-tight">{product.nombre}</h3>
                              {product.descripcion && <p className="mt-1 text-sm text-stone-600">{product.descripcion}</p>}
                              <p className="mt-1 text-sm font-medium text-red-800">
                                {pesos(product.precio)}
                                <span className="font-normal text-stone-500">{isWeight(product.tipoPrecio) ? " / kg" : ""}</span>
                              </p>
                              {isWeight(product.tipoPrecio) && (
                                <p className="text-xs text-stone-500">El precio final puede ajustarse con el peso real.</p>
                              )}
                              <div className="mt-auto flex justify-end pt-2">
                                {cantidad <= 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => setQuantity(product.id, step)}
                                    className="inline-flex h-11 items-center gap-1 rounded-full bg-red-700 px-4 text-sm font-semibold text-white"
                                  >
                                    <Plus className="h-4 w-4" />
                                    Sumar
                                  </button>
                                ) : (
                                  <div className="inline-flex h-11 items-center rounded-full bg-red-700 text-white">
                                    <button type="button" className="h-11 w-11" aria-label={`Sacar ${product.nombre}`} onClick={() => setQuantity(product.id, cantidad - step)}>
                                      <Minus className="mx-auto h-4 w-4" />
                                    </button>
                                    <span className="min-w-10 text-center text-sm font-semibold">
                                      {isWeight(product.tipoPrecio) ? `${cantidad} kg` : cantidad}
                                    </span>
                                    <button type="button" className="h-11 w-11" aria-label={`Sumar ${product.nombre}`} onClick={() => setQuantity(product.id, cantidad + step)}>
                                      <Plus className="mx-auto h-4 w-4" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </article>
                        )
                      })}
                    </div>
                  </section>
                ))}
              </div>
            </>
          )}
        </main>
      ) : (
        <main className="mx-auto max-w-6xl px-4 pb-10 pt-4">
          <button type="button" onClick={() => setStep("menu")} className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-red-800">
            <ArrowLeft className="h-4 w-4" />
            Volver al menú
          </button>
          <h2 className="mb-4 text-2xl font-semibold">Tu pedido</h2>
          <div className="space-y-3 rounded-3xl bg-white p-4 shadow-sm">
            {cart.map((line) => {
              const product = products.get(line.id)
              if (!product) return null
              const step = stepOf(product)
              return (
                <div key={line.id} className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">{product.nombre}</p>
                    <p className="text-sm text-stone-500">{pesos(Math.round(line.cantidad * product.precio))}</p>
                  </div>
                  <div className="inline-flex h-10 items-center rounded-full border border-stone-200">
                    <button type="button" className="h-10 w-10" aria-label={`Sacar ${product.nombre}`} onClick={() => setQuantity(product.id, line.cantidad - step)}>
                      <Minus className="mx-auto h-4 w-4" />
                    </button>
                    <span className="min-w-8 text-center text-sm">{isWeight(product.tipoPrecio) ? `${line.cantidad} kg` : line.cantidad}</span>
                    <button type="button" className="h-10 w-10" aria-label={`Sumar ${product.nombre}`} onClick={() => setQuantity(product.id, line.cantidad + step)}>
                      <Plus className="mx-auto h-4 w-4" />
                    </button>
                  </div>
                </div>
              )
            })}
            {cart.length === 0 && <p className="text-sm text-stone-600">El pedido quedó vacío.</p>}
          </div>

          <form
            className="mt-4 grid gap-4 lg:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault()
              void submitOrder()
            }}
          >
            <div className="absolute -left-[9999px] h-0 overflow-hidden" aria-hidden="true">
              <label htmlFor="empresa">Empresa</label>
              <input id="empresa" name="empresa" tabIndex={-1} autoComplete="off" value={empresa} onChange={(event) => setEmpresa(event.target.value)} />
            </div>

            <label className="block text-sm font-medium">
              Nombre
              <input required value={nombre} onChange={(event) => setNombre(event.target.value)} autoComplete="given-name" className="mt-1 h-12 w-full rounded-2xl border border-stone-200 bg-white px-4" />
            </label>
            <label className="block text-sm font-medium">
              Apellido
              <input value={apellido} onChange={(event) => setApellido(event.target.value)} autoComplete="family-name" className="mt-1 h-12 w-full rounded-2xl border border-stone-200 bg-white px-4" />
            </label>
            <label className="block text-sm font-medium">
              Teléfono
              <input required inputMode="tel" autoComplete="tel" value={telefono} onChange={(event) => setTelefono(event.target.value)} className="mt-1 h-12 w-full rounded-2xl border border-stone-200 bg-white px-4" />
            </label>

            <fieldset>
              <legend className="text-sm font-medium">¿Cómo lo querés?</legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(["retiro", "envio"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setTipo(option)}
                    className={`h-12 rounded-2xl text-sm font-semibold ${tipo === option ? "bg-red-700 text-white" : "bg-white text-stone-800 shadow-sm"}`}
                  >
                    {option === "retiro" ? "Retiro" : "Envío"}
                  </button>
                ))}
              </div>
            </fieldset>

            {tipo === "envio" && (
              <div className="space-y-3 rounded-3xl bg-white p-4 shadow-sm">
                <p className="text-sm text-stone-600">
                  Envío {menu.costoEnvio == null ? "sin costo cargado" : pesos(menu.costoEnvio)}
                </p>
                <label className="block text-sm font-medium">
                  Calle
                  <input required value={calle} onChange={(event) => setCalle(event.target.value)} autoComplete="address-line1" className="mt-1 h-12 w-full rounded-2xl border border-stone-200 px-4" />
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <label className="block text-sm font-medium">
                    Número
                    <input required value={numero} onChange={(event) => setNumero(event.target.value)} className="mt-1 h-12 w-full rounded-2xl border border-stone-200 px-3" />
                  </label>
                  <label className="block text-sm font-medium">
                    Piso
                    <input value={piso} onChange={(event) => setPiso(event.target.value)} className="mt-1 h-12 w-full rounded-2xl border border-stone-200 px-3" />
                  </label>
                  <label className="block text-sm font-medium">
                    Depto
                    <input value={departamento} onChange={(event) => setDepartamento(event.target.value)} className="mt-1 h-12 w-full rounded-2xl border border-stone-200 px-3" />
                  </label>
                </div>
              </div>
            )}

            <fieldset>
              <legend className="text-sm font-medium">¿Para cuándo?</legend>
              <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                {menu.turnos.filter((day) => day.turnos.some((shift) => shift.activo)).map((day) => (
                  <button
                    key={day.fecha}
                    type="button"
                    onClick={() => {
                      setFecha(day.fecha)
                      const first = day.turnos.find((shift) => shift.activo)
                      if (first) setTurno(first.id)
                    }}
                    className={`shrink-0 rounded-2xl px-4 py-3 text-left text-sm font-medium capitalize ${fecha === day.fecha ? "bg-red-700 text-white" : "bg-white shadow-sm"}`}
                  >
                    {fechaLabel(day.fecha)}
                  </button>
                ))}
              </div>
              {menu.turnos.every((day) => day.turnos.every((shift) => !shift.activo)) && (
                <p className="mt-2 text-sm text-stone-600">No hay turnos abiertos para pedir.</p>
              )}
              <div className="mt-2 grid grid-cols-2 gap-2">
                {openShifts.map((shift) => (
                  <button
                    key={shift.id}
                    type="button"
                    onClick={() => setTurno(shift.id)}
                    className={`rounded-2xl px-3 py-3 text-sm font-semibold ${turno === shift.id ? "bg-stone-900 text-white" : "bg-white shadow-sm"}`}
                  >
                    {shift.id === "mañana" ? "Mañana" : "Tarde"}
                    <span className="mt-1 block text-xs font-normal opacity-80">
                      {shift.desde} a {shift.hasta}
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="text-sm font-medium">¿Cómo pagás?</legend>
              <div className="mt-2 space-y-2">
                {menu.pagos.map((option) => (
                  <label key={option.id} className={`flex cursor-pointer gap-3 rounded-2xl border p-3 ${pago === option.id ? "border-red-700 bg-white" : "border-transparent bg-white shadow-sm"}`}>
                    <input type="radio" name="pago" value={option.id} checked={pago === option.id} onChange={() => setPago(option.id)} className="mt-1" />
                    <span>
                      <span className="block font-medium">{option.titulo}</span>
                      <span className="block text-sm text-stone-600">{option.detalle}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="block text-sm font-medium">
              Notas para el local
              <textarea value={notas} onChange={(event) => setNotas(event.target.value)} maxLength={400} rows={3} className="mt-1 w-full rounded-2xl border border-stone-200 bg-white px-4 py-3" />
            </label>

            <div className="rounded-3xl bg-white p-4 shadow-sm lg:col-span-2">
              {tipo === "envio" && <div className="flex justify-between text-sm"><span>Envío</span><span>{pesos(envio)}</span></div>}
              <div className="mt-1 flex justify-between text-lg font-semibold"><span>Total</span><span>{pesos(total)}</span></div>
              <p className="mt-1 text-xs text-stone-500">El local confirma el total. Si hay algo por kilo, puede cambiar con el peso.</p>
            </div>

            {formError && (
              <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800 lg:col-span-2" role="alert">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={sending || cart.length === 0 || !menu.abierto}
              className="h-14 w-full rounded-full bg-red-700 text-base font-semibold text-white disabled:bg-stone-300 lg:col-span-2"
            >
              {sending ? "Enviando…" : menu.abierto ? "Enviar pedido" : "Pedidos online pausados"}
            </button>
          </form>
        </main>
      )}

      {step === "menu" && cart.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-orange-100 bg-white/95 p-3 backdrop-blur">
          <div className="mx-auto max-w-6xl">
            <button
              type="button"
              onClick={() => {
                setStep("datos")
                window.scrollTo({ top: 0 })
              }}
              className="flex h-14 w-full items-center justify-between rounded-full bg-red-700 px-5 text-white"
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <ShoppingBag className="h-5 w-5" />
                Ver pedido · {unidades}
              </span>
              <span className="font-semibold">{pesos(subtotal)}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
