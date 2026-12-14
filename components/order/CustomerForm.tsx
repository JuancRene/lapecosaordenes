"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { Cliente } from "@/lib/database"
import { ALLOWED_PICKUP_DAYS, calculateDefaultPickupTime, getPickupShift } from "@/components/order/pickup-dates"
import type { CustomerData, ValidationErrors } from "@/components/order/types"

const capitalizeName = (name: string) =>
  name
    .toLowerCase()
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return <p className="mt-0.5 text-xs text-red-600">{message}</p>
}

function PickupSchedule(props: {
  label: string
  value?: string
  morningTime: string
  afternoonTime: string
  error?: string
  onChange: (next: string) => void
}) {
  const year = new Date().getFullYear()
  const selectedDay = props.value?.split("T")[0]
  const shift = getPickupShift(props.value)

  const chooseDay = (day: number) => {
    const iso = `${year}-12-${String(day).padStart(2, "0")}`
    const time = shift === "tarde" ? props.afternoonTime : props.morningTime
    props.onChange(`${iso}T${time}`)
  }

  const chooseShift = (time: string) => {
    const day = selectedDay || `${year}-12-${String(ALLOWED_PICKUP_DAYS[0]).padStart(2, "0")}`
    props.onChange(`${day}T${time}`)
  }

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold text-[#5c534c]">{props.label}</p>
      <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Día">
        {ALLOWED_PICKUP_DAYS.map((day) => {
          const iso = `${year}-12-${String(day).padStart(2, "0")}`
          const active = selectedDay === iso
          return (
            <button
              key={day}
              type="button"
              aria-pressed={active}
              onClick={() => chooseDay(day)}
              className={`h-11 rounded-xl text-sm font-semibold ${
                active ? "bg-[#c23b2e] text-white" : "border border-[#eadfce] bg-white text-[#1c1612]"
              }`}
            >
              {day}/12
            </button>
          )
        })}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          aria-pressed={shift === "mañana"}
          onClick={() => chooseShift(props.morningTime)}
          className={`h-11 rounded-xl text-sm font-semibold ${shift === "mañana" ? "bg-[#241c17] text-[#f6f1e7]" : "border border-[#eadfce] bg-white"}`}
        >
          Mañana
        </button>
        <button
          type="button"
          aria-pressed={shift === "tarde"}
          onClick={() => chooseShift(props.afternoonTime)}
          className={`h-11 rounded-xl text-sm font-semibold ${shift === "tarde" ? "bg-[#241c17] text-[#f6f1e7]" : "border border-[#eadfce] bg-white"}`}
        >
          Tarde
        </button>
      </div>
      <FieldError message={props.error} />
    </div>
  )
}

function Choice(props: {
  label: string
  error?: string
  options: { key: string; label: string; active: boolean; onClick: () => void }[]
}) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-xs font-semibold text-[#5c534c]">{props.label}</p>
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[#f6f1e7] p-1">
        {props.options.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={option.active}
            onClick={option.onClick}
            className={`h-11 rounded-xl px-1 text-sm font-semibold ${option.active ? "bg-[#c23b2e] text-white" : "text-[#1c1612]"}`}
          >
            {option.label}
          </button>
        ))}
      </div>
      <FieldError message={props.error} />
    </div>
  )
}

export function CustomerForm(props: {
  panel?: boolean
  customer: CustomerData
  setCustomer: (customer: CustomerData) => void
  validationErrors: ValidationErrors
  setValidationErrors: (value: ValidationErrors | ((prev: ValidationErrors) => ValidationErrors)) => void
  customerSearchTerm: string
  setCustomerSearchTerm: (value: string) => void
  isSearchingCustomers: boolean
  showCustomerResults: boolean
  customerSearchResults: Cliente[]
  handleSelectCustomer: (customer: Cliente) => void
  handleCustomerSubmit: () => void
  sellerNumber: string
  handleSellerNumberChange: (value: string) => void
}) {
  const {
    panel,
    customer,
    setCustomer,
    validationErrors,
    setValidationErrors,
    customerSearchTerm,
    setCustomerSearchTerm,
    isSearchingCustomers,
    showCustomerResults,
    customerSearchResults,
    handleSelectCustomer,
    handleCustomerSubmit,
    sellerNumber,
    handleSellerNumberChange,
  } = props

  const clear = (key: keyof ValidationErrors) => {
    if (validationErrors[key]) setValidationErrors((prev) => ({ ...prev, [key]: "" }))
  }

  return (
    <Card className={panel ? "customer-panel border-0 bg-transparent shadow-none" : "mx-auto w-full max-w-3xl rounded-3xl border-0 bg-white shadow-sm"}>
      <CardHeader className="space-y-0 px-0 pb-1 pt-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#c23b2e]">Nuevo pedido</p>
        <CardTitle className="font-display text-2xl leading-none">Cliente</CardTitle>
      </CardHeader>
      <CardContent className="space-y-1.5 px-0">
        <div>
          <Label className="text-xs font-semibold text-[#5c534c]">Buscar cliente</Label>
          <Input
            type="text"
            value={customerSearchTerm}
            onChange={(event) => setCustomerSearchTerm(event.target.value)}
            placeholder="Teléfono o nombre"
            className="mt-1 h-11 rounded-xl border-[#eadfce] bg-white text-base"
          />
          {isSearchingCustomers && <p className="mt-1 text-xs text-[#5c534c]">Buscando…</p>}
          {showCustomerResults && customerSearchResults.length > 0 && (
            <div className="mt-1 max-h-28 overflow-y-auto rounded-xl border border-[#eadfce] bg-white">
              {customerSearchResults.map((person) => (
                <button
                  key={person.id}
                  type="button"
                  onClick={() => handleSelectCustomer(person)}
                  className="block h-auto min-h-11 w-full border-b border-[#eadfce] px-3 py-1.5 text-left last:border-b-0"
                >
                  <span className="block text-sm font-semibold">{person.apellido ? `${person.apellido}, ${person.nombre}` : person.nombre}</span>
                  <span className="block text-xs text-[#5c534c]">{person.telefono}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label htmlFor="apellido" className="text-xs font-semibold text-[#5c534c]">Apellido *</Label>
            <Input
              id="apellido"
              value={customer?.apellido || ""}
              onChange={(event) => {
                setCustomer({ ...customer, apellido: capitalizeName(event.target.value) })
                clear("apellido")
              }}
              placeholder="Apellido"
              className={`mt-1 h-11 rounded-xl text-base ${validationErrors.apellido ? "border-red-500 bg-red-50" : "border-[#eadfce]"}`}
            />
            <FieldError message={validationErrors.apellido} />
          </div>
          <div>
            <Label htmlFor="nombre" className="text-xs font-semibold text-[#5c534c]">Nombre *</Label>
            <Input
              id="nombre"
              value={customer?.nombre || ""}
              onChange={(event) => {
                setCustomer({ ...customer, nombre: capitalizeName(event.target.value) })
                clear("nombre")
              }}
              placeholder="Nombre"
              className={`mt-1 h-11 rounded-xl text-base ${validationErrors.nombre ? "border-red-500 bg-red-50" : "border-[#eadfce]"}`}
            />
            <FieldError message={validationErrors.nombre} />
          </div>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_8.4rem] gap-2">
          <div>
            <Label htmlFor="telefono" className="text-xs font-semibold text-[#5c534c]">Teléfono *</Label>
            <Input
              id="telefono"
              type="tel"
              inputMode="numeric"
              value={customer?.telefono || ""}
              onChange={(event) => {
                setCustomer({ ...customer, telefono: event.target.value.replace(/[^0-9\s\-+]/g, "") })
                clear("telefono")
              }}
              placeholder="Teléfono"
              className={`mt-1 h-11 rounded-xl text-base ${validationErrors.telefono ? "border-red-500 bg-red-50" : "border-[#eadfce]"}`}
            />
            <FieldError message={validationErrors.telefono} />
          </div>
          <div>
            <Label htmlFor="seller-number" className="block whitespace-nowrap text-[10px] font-semibold leading-none text-[#5c534c]">NÚMERO DE VENDEDOR *</Label>
            <Input
              id="seller-number"
              inputMode="numeric"
              required
              value={sellerNumber}
              onChange={(event) => handleSellerNumberChange(event.target.value.replace(/\D/g, "").slice(0, 2))}
              placeholder="N.º"
              aria-invalid={Boolean(validationErrors.sellerNumber)}
              className={`mt-1 h-11 rounded-xl px-2 text-center text-base ${validationErrors.sellerNumber ? "border-red-500 bg-red-50" : "border-[#eadfce]"}`}
            />
            <FieldError message={validationErrors.sellerNumber} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Choice
            label="¿Por teléfono?"
            error={validationErrors.tomadoPorTelefono}
            options={[
              {
                key: "si",
                label: "Sí",
                active: customer?.tomadoPorTelefono === true,
                onClick: () => {
                  setCustomer({ ...customer, tomadoPorTelefono: true })
                  clear("tomadoPorTelefono")
                },
              },
              {
                key: "no",
                label: "No",
                active: customer?.tomadoPorTelefono === false,
                onClick: () => {
                  setCustomer({ ...customer, tomadoPorTelefono: false })
                  clear("tomadoPorTelefono")
                },
              },
            ]}
          />
          <Choice
            label="Entrega"
            error={validationErrors.tipoEntrega}
            options={[
              {
                key: "retiro",
                label: "Retiro",
                active: customer?.tipoEntrega === "retiro",
                onClick: () => {
                  setCustomer({ ...customer, tipoEntrega: "retiro", fechaRetiro: customer.fechaRetiro || calculateDefaultPickupTime() })
                  clear("tipoEntrega")
                },
              },
              {
                key: "envio",
                label: "Envío",
                active: customer?.tipoEntrega === "envio",
                onClick: () => {
                  setCustomer({ ...customer, tipoEntrega: "envio" })
                  clear("tipoEntrega")
                },
              },
            ]}
          />
        </div>

        {customer?.tipoEntrega === "envio" && (
          <PickupSchedule
            label="Envío"
            value={customer?.fechaEnvio}
            morningTime="11:00"
            afternoonTime="17:30"
            error={validationErrors.fechaEnvio}
            onChange={(next) => {
              setCustomer({ ...customer, fechaEnvio: next })
              clear("fechaEnvio")
            }}
          />
        )}
        {customer?.tipoEntrega === "retiro" && (
          <PickupSchedule
            label="Retiro"
            value={customer?.fechaRetiro}
            morningTime="08:30"
            afternoonTime="17:30"
            error={validationErrors.fechaRetiro}
            onChange={(next) => {
              setCustomer({ ...customer, fechaRetiro: next })
              clear("fechaRetiro")
            }}
          />
        )}

        {customer?.tipoEntrega === "envio" && (
          <div className="space-y-1.5">
            <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.7fr)_minmax(0,0.6fr)_minmax(0,0.7fr)] gap-1.5">
              <div>
                <Label htmlFor="calle" className="text-xs font-semibold text-[#5c534c]">Calle *</Label>
                <Input
                  id="calle"
                  value={customer?.calle || ""}
                  onChange={(event) => {
                    setCustomer({ ...customer, calle: event.target.value })
                    clear("calle")
                  }}
                  placeholder="Calle"
                  className={`mt-0.5 h-11 rounded-xl px-2 text-sm ${validationErrors.calle ? "border-red-500 bg-red-50" : "border-[#eadfce]"}`}
                />
                <FieldError message={validationErrors.calle} />
              </div>
              <div>
                <Label htmlFor="direccion" className="text-xs font-semibold text-[#5c534c]">N.º *</Label>
                <Input
                  id="direccion"
                  value={customer?.numero_calle || ""}
                  onChange={(event) => {
                    setCustomer({ ...customer, numero_calle: event.target.value })
                    clear("numero_calle")
                  }}
                  placeholder="N.º"
                  className={`mt-0.5 h-11 rounded-xl px-2 text-sm ${validationErrors.numero_calle ? "border-red-500 bg-red-50" : "border-[#eadfce]"}`}
                />
                <FieldError message={validationErrors.numero_calle} />
              </div>
              <div>
                <Label htmlFor="piso" className="text-xs font-semibold text-[#5c534c]">Piso</Label>
                <Input
                  id="piso"
                  inputMode="numeric"
                  value={customer?.piso || ""}
                  onChange={(event) => setCustomer({ ...customer, piso: event.target.value.replace(/\D/g, "") })}
                  placeholder="Piso"
                  className="mt-0.5 h-11 rounded-xl border-[#eadfce] px-2 text-sm"
                />
              </div>
              <div>
                <Label htmlFor="departamento" className="text-xs font-semibold text-[#5c534c]">Depto</Label>
                <Input
                  id="departamento"
                  value={customer?.departamento || ""}
                  onChange={(event) => setCustomer({ ...customer, departamento: event.target.value })}
                  placeholder="Depto"
                  className="mt-0.5 h-11 rounded-xl border-[#eadfce] px-2 text-sm"
                />
              </div>
            </div>
            <Choice
              label="Pago"
              error={validationErrors.metodoPago}
              options={[
                {
                  key: "efectivo",
                  label: "Efectivo",
                  active: customer?.metodoPago === "efectivo",
                  onClick: () => {
                    setCustomer({ ...customer, metodoPago: "efectivo" })
                    clear("metodoPago")
                  },
                },
                {
                  key: "tarjeta",
                  label: "Tarjeta",
                  active: customer?.metodoPago === "tarjeta",
                  onClick: () => {
                    setCustomer({ ...customer, metodoPago: "tarjeta" })
                    clear("metodoPago")
                  },
                },
              ]}
            />
          </div>
        )}

        <button type="button" onClick={handleCustomerSubmit} className="h-11 w-full rounded-xl bg-[#c23b2e] text-sm font-semibold text-white">
          {panel ? "Confirmar datos" : "Continuar con el pedido"}
        </button>
      </CardContent>
    </Card>
  )
}
