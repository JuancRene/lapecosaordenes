"use client"

import { useEffect, useRef, useState } from "react"
import { Mic, Send, Sparkles } from "lucide-react"
import { formatPrice } from "@/lib/utils"
import { draftToOrderBody, vendorNumberOk, type OrderDraft } from "@/lib/order-draft"
import { formatCustomerChoice, visibleCandidates, type ScoredCustomer } from "@/lib/customer-match"
import type { Empleado } from "@/lib/database"

type Turn = {
  rol: "user" | "assistant"
  texto: string
  borrador?: OrderDraft | null
  candidatos?: ScoredCustomer[]
}

type SpeechCtor = new () => {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}

function speechCtor(): SpeechCtor | null {
  if (typeof window === "undefined") return null
  const host = window as Window & { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor }
  return host.SpeechRecognition || host.webkitSpeechRecognition || null
}

export function OrderChat(props: {
  employee: Empleado
  vendedorNumero: string
  onEditDraft: (draft: OrderDraft) => void
  dock?: "catalog" | "inline"
}) {
  const [open, setOpen] = useState(false)
  const [configurada, setConfigurada] = useState<boolean | null>(null)
  const [aviso, setAviso] = useState("")
  const [turns, setTurns] = useState<Turn[]>([])
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
  const [listening, setListening] = useState(false)
  const [vendor, setVendor] = useState(props.vendedorNumero)
  const [clienteFijado, setClienteFijado] = useState(false)
  const clienteRef = useRef<{ nuevo?: boolean; nombre?: string; apellido?: string; telefono?: string } | null>(null)
  const recognition = useRef<InstanceType<SpeechCtor> | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const startedAt = useRef(0)
  const finalText = useRef("")
  const baseText = useRef("")
  const sendRef = useRef<(value: string) => void>(() => {})

  useEffect(() => setVendor(props.vendedorNumero), [props.vendedorNumero])

  useEffect(() => {
    if (!open || configurada !== null) return
    void fetch("/api/order-chat")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setConfigurada(Boolean(data?.configurada)))
      .catch(() => setConfigurada(false))
  }, [open, configurada])

  async function send(value: string) {
    const texto = value.trim()
    if (!texto || sending) return
    if (configurada === false) {
      setAviso("IA no configurada")
      return
    }
    const next = [...turns, { rol: "user" as const, texto }]
    setTurns(next)
    setText("")
    setSending(true)
    setAviso("")
    try {
      const response = await fetch("/api/order-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mensajes: next.map((item) => ({ rol: item.rol, texto: item.texto })),
          cliente: clienteRef.current,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (response.status === 503 || data.codigo === "sin-ia") {
        setConfigurada(false)
        setAviso("IA no configurada")
        return
      }
      if (!response.ok) throw new Error(data.error || "No pude armar el pedido.")
      setTurns((current) => [
        ...current,
        {
          rol: "assistant",
          texto: data.texto || "Listo.",
          borrador: data.borrador || null,
          candidatos: visibleCandidates(Boolean(clienteRef.current), data.candidatos || []),
        },
      ])
    } catch (error) {
      setAviso(error instanceof Error ? error.message : "No pude armar el pedido.")
    } finally {
      setSending(false)
    }
  }
  sendRef.current = (value: string) => void send(value)

  function stopListening(autoSend: boolean) {
    const recording = Boolean(recorder.current && recorder.current.state !== "inactive")
    recognition.current?.stop()
    recognition.current = null
    if (recording) recorder.current?.stop()
    setListening(false)
    if (autoSend && !recording && finalText.current.trim()) sendRef.current(finalText.current)
  }

  async function startListening() {
    setAviso("")
    finalText.current = text
    baseText.current = text
    const Ctor = speechCtor()
    if (Ctor) {
      const rec = new Ctor()
      rec.lang = "es-AR"
      rec.continuous = true
      rec.interimResults = true
      rec.onresult = (event) => {
        let said = ""
        for (let index = 0; index < event.results.length; index += 1) {
          said += event.results[index][0]?.transcript || ""
        }
        const next = `${baseText.current} ${said}`.trim()
        setText(next)
        finalText.current = next
      }
      rec.onerror = (event) => {
        if (event.error === "not-allowed") setAviso("Necesitamos el micrófono para dictar.")
        setListening(false)
      }
      rec.onend = () => setListening(false)
      recognition.current = rec
      rec.start()
      setListening(true)
      return
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setAviso("Tu navegador no soporta dictado")
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const media = new MediaRecorder(stream)
      const chunks: Blob[] = []
      media.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data)
      }
      media.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        const blob = new Blob(chunks, { type: media.mimeType || "audio/webm" })
        void transcribe(blob)
      }
      recorder.current = media
      media.start()
      setListening(true)
    } catch {
      setAviso("Necesitamos el micrófono para dictar.")
    }
  }

  async function transcribe(blob: Blob) {
    const form = new FormData()
    form.set("audio", blob, "pedido.webm")
    const response = await fetch("/api/order-chat/transcribe", { method: "POST", body: form })
    const data = await response.json().catch(() => ({}))
    if (!response.ok || data.codigo === "sin-dictado") {
      setAviso(data.error || "Tu navegador no soporta dictado")
      return
    }
    const next = `${text} ${data.texto || ""}`.trim()
    setText(next)
    finalText.current = next
    if (next) void send(next)
  }

  function onPointerDown() {
    startedAt.current = Date.now()
    if (listening) {
      stopListening(true)
      return
    }
    void startListening()
  }

  function onPointerUp() {
    if (!listening) return
    if (Date.now() - startedAt.current > 450) stopListening(true)
  }

  async function confirm(draft: OrderDraft) {
    if (!vendorNumberOk(vendor)) {
      setAviso("Poné el número de vendedor, de uno o dos dígitos, como en el mostrador.")
      return
    }
    setSending(true)
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          draftToOrderBody(draft, {
            employeeId: props.employee.id_empleado || props.employee.id || 0,
            vendedorNumero: vendor.trim(),
          }),
        ),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || "No se pudo guardar el pedido.")
      setTurns((current) => [...current, { rol: "assistant", texto: `Pedido #${data.orderId || ""} guardado.` }])
    } catch (error) {
      setAviso(error instanceof Error ? error.message : "No se pudo guardar el pedido.")
    } finally {
      setSending(false)
    }
  }

  const dock = props.dock || "inline"
  const shell =
    dock === "catalog"
      ? "pecosa pointer-events-none fixed right-4 top-auto bottom-[5.75rem] z-30 flex flex-col items-end lg:bottom-auto lg:top-4"
      : "pecosa pointer-events-none relative z-30 flex flex-col items-end"
  const panel =
    dock === "catalog"
      ? "pointer-events-auto fixed bottom-44 right-4 top-20 z-40 flex w-[min(320px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl bg-[#fffdf8] shadow-[0_24px_60px_rgba(28,22,18,0.18)] ring-1 ring-[#eadfce]"
      : "pointer-events-auto fixed right-4 top-16 z-40 flex h-[min(680px,calc(100dvh-6rem))] w-[min(420px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl bg-[#fffdf8] shadow-[0_24px_60px_rgba(28,22,18,0.18)] ring-1 ring-[#eadfce]"

  return (
    <div className={shell}>
      {open && (
        <section className={panel}>
          <header className="flex items-center gap-3 border-b border-[#eadfce] px-4 py-3">
            <Sparkles className="h-5 w-5 text-[#c23b2e]" />
            <div>
              <p className="font-display text-2xl leading-none">Cargar pedido</p>
              <p className="text-xs text-[#5c534c]">Escribilo o dictalo. No se guarda solo.</p>
            </div>
          </header>
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
            {configurada === false && <p className="rounded-2xl bg-[#f8ebe6] px-3 py-2 text-sm">IA no configurada</p>}
            {turns.length === 0 && configurada !== false && (
              <p className="text-sm text-[#5c534c]">
                Por ejemplo: Pérez Juan 3511234567, 2 pollos enteros y 1 papas grandes, retira el 24 a la tarde.
              </p>
            )}
            {turns.map((turn, index) => (
              <div key={`${turn.rol}-${index}`} className={turn.rol === "user" ? "self-end" : "self-start"}>
                <p className={`max-w-[320px] rounded-2xl px-3 py-2 text-sm ${turn.rol === "user" ? "bg-[#241c17] text-[#f6f1e7]" : "bg-[#f6f1e7] text-[#1c1612]"}`}>
                  {turn.texto}
                </p>
                {!clienteFijado && turn.candidatos && turn.candidatos.length > 0 && (
                  <div className="mt-2 flex flex-col gap-2">
                    {turn.candidatos.map((person) => {
                      const choice = formatCustomerChoice(person)
                      return (
                        <button
                          key={person.id}
                          type="button"
                          className="min-h-12 rounded-2xl border border-[#eadfce] bg-white px-3 text-left text-sm"
                          onClick={() => {
                            clienteRef.current = {
                              nuevo: false,
                              nombre: person.nombre,
                              apellido: person.apellido || "",
                              telefono: choice.telefono === "sin teléfono" ? "" : person.telefono,
                            }
                            setClienteFijado(true)
                            void send(choice.frase)
                          }}
                        >
                          <span className="font-semibold">{choice.titulo}</span>
                          <span className="mt-0.5 block text-xs text-[#5c534c]">
                            {choice.telefono}
                            {person.ultimoPedido ? ` · último pedido ${person.ultimoPedido}` : ""}
                          </span>
                        </button>
                      )
                    })}
                    <button
                      type="button"
                      className="min-h-12 rounded-2xl bg-[#f6f1e7] px-3 text-sm font-semibold"
                      onClick={() => {
                        clienteRef.current = { nuevo: true, nombre: "", apellido: "", telefono: "" }
                        setClienteFijado(true)
                        void send("Es un cliente nuevo")
                      }}
                    >
                      Es un cliente nuevo
                    </button>
                  </div>
                )}
                {turn.borrador?.items.length ? <DraftCard draft={turn.borrador} vendor={vendor} setVendor={setVendor} busy={sending} onConfirm={() => void confirm(turn.borrador as OrderDraft)} onEdit={() => props.onEditDraft(turn.borrador as OrderDraft)} /> : null}
              </div>
            ))}
            {aviso && <p className="text-sm text-[#c23b2e]">{aviso}</p>}
          </div>
          <form
            className="flex items-end gap-2 border-t border-[#eadfce] p-3"
            onSubmit={(event) => {
              event.preventDefault()
              void send(text)
            }}
          >
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={2}
              placeholder={listening ? "Escuchando…" : "El pedido"}
              className="min-h-12 flex-1 resize-none rounded-2xl border border-[#eadfce] bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#c23b2e]"
            />
            <button
              type="button"
              aria-pressed={listening}
              aria-label={listening ? "Parar dictado" : "Dictar pedido"}
              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full ${listening ? "bg-[#241c17] text-white" : "bg-[#f8ebe6] text-[#c23b2e]"}`}
              onPointerDown={onPointerDown}
              onPointerUp={onPointerUp}
              onPointerLeave={onPointerUp}
            >
              <Mic className="h-6 w-6" />
            </button>
            <button type="submit" aria-label="Enviar" disabled={sending || !text.trim()} className="flex h-14 w-14 items-center justify-center rounded-full bg-[#c23b2e] text-white disabled:opacity-40">
              <Send className="h-5 w-5" />
            </button>
          </form>
        </section>
      )}
      <button
        type="button"
        className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#c23b2e] text-white shadow-[0_12px_30px_rgba(194,59,46,0.35)]"
        aria-label={open ? "Cerrar chat de pedidos" : "Abrir chat de pedidos"}
        onClick={() => setOpen((value) => !value)}
      >
        <Sparkles className="h-7 w-7" />
      </button>
    </div>
  )
}

function DraftCard(props: {
  draft: OrderDraft
  vendor: string
  setVendor: (value: string) => void
  busy: boolean
  onConfirm: () => void
  onEdit: () => void
}) {
  const { draft } = props
  const customer = draft.customer
  return (
    <article className="mt-2 w-[320px] rounded-3xl bg-white p-4 ring-1 ring-[#eadfce]">
      <p className="text-xs font-semibold uppercase tracking-wide text-[#c23b2e]">Borrador</p>
      <p className="mt-1 font-display text-2xl leading-tight">
        {customer.apellido}, {customer.nombre}
      </p>
      <p className="text-sm text-[#5c534c]">
        {customer.telefono || "Sin teléfono"} · {customer.nuevo ? "cliente nuevo" : `elegido por ${customer.elegidoPor}`}
      </p>
      <ul className="mt-3 space-y-1 text-sm">
        {draft.items.map((item) => (
          <li key={`${item.productId}-${item.unidad}`} className="flex justify-between gap-3">
            <span>
              {item.cantidad} {item.unidad === "kg" ? "kg" : item.unidad === "porcion" ? "porción" : "u"} {item.nombre}
              {item.nota ? <span className="mt-0.5 block text-xs text-[#5c534c]">{item.nota}</span> : null}
            </span>
            <span>${item.subtotal ? formatPrice(item.subtotal) : "al pesar"}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm">
        {draft.tipoEntrega === "envio" ? "Envío" : "Retiro"}
        {draft.fecha ? ` · ${draft.fecha.slice(0, 10)} · ${draft.turno || ""}` : ""}
      </p>
      <p className="font-display text-3xl">${formatPrice(draft.total)}</p>
      {draft.preguntas.length > 0 && <p className="mt-1 text-sm text-[#c23b2e]">{draft.preguntas[0]}</p>}
      <label className="mt-3 block text-xs font-semibold text-[#5c534c]">
        Vendedor
        <input
          value={props.vendor}
          onChange={(event) => props.setVendor(event.target.value.replace(/\D/g, "").slice(0, 2))}
          inputMode="numeric"
          className="mt-1 h-12 w-full rounded-2xl border border-[#eadfce] px-3 text-base"
        />
      </label>
      <div className="mt-3 flex flex-col gap-2">
        <button type="button" disabled={props.busy || !draft.listo} className="h-12 rounded-2xl bg-[#c23b2e] text-sm font-semibold text-white disabled:opacity-40" onClick={props.onConfirm}>
          Confirmar y guardar
        </button>
        <button type="button" className="h-12 rounded-2xl border border-[#eadfce] text-sm font-semibold" onClick={props.onEdit}>
          Editar en el mostrador
        </button>
      </div>
    </article>
  )
}
