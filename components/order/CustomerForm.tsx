"use client"

import { Phone, Store, Truck, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { Cliente } from "@/lib/database"
import { ALLOWED_PICKUP_DAYS, calculateDefaultPickupTime, getPickupShift } from "@/components/order/pickup-dates"
import type { CustomerData, ValidationErrors } from "@/components/order/types"

  const capitalizeName = (name: string) => {
    return name
      .toLowerCase()
      .split(" ")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ")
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
    <div className="space-y-3">
      <Label className="text-sm font-medium">{props.label}</Label>
      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Día">
        {ALLOWED_PICKUP_DAYS.map((day) => {
          const iso = `${year}-12-${String(day).padStart(2, "0")}`
          const active = selectedDay === iso
          return (
            <button
              key={day}
              type="button"
              aria-pressed={active}
              onClick={() => chooseDay(day)}
              className={`min-h-12 min-w-16 shrink-0 rounded-2xl px-3 text-sm font-semibold ${
                active ? "bg-[#c23b2e] text-white shadow-sm" : "border border-[#eadfce] bg-white text-[#1c1612]"
              }`}
            >
              {day}/12
            </button>
          )
        })}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant={shift === "mañana" ? "default" : "outline"}
          aria-pressed={shift === "mañana"}
          onClick={() => chooseShift(props.morningTime)}
          className="h-12 text-sm"
        >
          Turno mañana
        </Button>
        <Button
          type="button"
          variant={shift === "tarde" ? "default" : "outline"}
          aria-pressed={shift === "tarde"}
          onClick={() => chooseShift(props.afternoonTime)}
          className="h-12 text-sm"
        >
          Turno tarde
        </Button>
      </div>
      {props.error && <p className="text-xs text-red-500">{props.error}</p>}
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

  return (
              <Card className={panel ? "customer-panel border-0 bg-transparent shadow-none" : "mx-auto w-full max-w-6xl border-0 bg-white shadow-[0_20px_50px_rgba(28,22,18,0.08)] rounded-3xl"}>
                <CardHeader className={panel ? "px-0" : undefined}>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#c23b2e]">Nuevo pedido</p>
                  <CardTitle className="font-display text-4xl tracking-tight">Cliente</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_180px] md:items-start">
                    <div className="min-w-0 space-y-4">
                      <div className="space-y-3">
                    <label className="text-sm font-medium text-foreground">Buscar Cliente (Teléfono o Nombre)</label>
                    <div className="relative">
                      <Input
                        type="text"
                        value={customerSearchTerm}
                        onChange={(e) => setCustomerSearchTerm(e.target.value)}
                        placeholder="Ingrese teléfono o nombre..."
                        className="w-full p-3 text-base border-2 rounded-xl focus:border-primary focus:outline-none bg-card border-primary"
                      />
                      {isSearchingCustomers && (
                        <div className="absolute right-4 top-1/2 transform -translate-y-1/2">
                          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary"></div>
                        </div>
                      )}
                    </div>

                    {showCustomerResults && customerSearchResults.length > 0 && (
                      <div className="bg-card border-2 border-border rounded-xl max-h-40 overflow-y-auto">
                        {customerSearchResults.map((customer) => {
                          // Format as "Apellido, Nombre"

                          const nombre = customer.nombre
                          const apellido = customer.apellido
                          const displayName = apellido ? `${apellido}, ${nombre}` : nombre

                          return (
                            <div
                              key={customer.id}
                              onClick={() => handleSelectCustomer(customer)}
                              className="p-3 hover:bg-muted cursor-pointer border-b border-border last:border-b-0 transition-colors"
                            >
                              <div className="font-semibold">{displayName}</div>
                              <div className="text-sm text-muted-foreground">{customer.telefono}</div>
                              {customer.direccion && (
                                <div className="text-sm text-muted-foreground">{customer.direccion}</div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {/* // Cambiando orden de campos: Apellido primero, luego Nombre */}
                      <div>
                        <Label htmlFor="apellido" className="text-sm font-medium">
                          Apellido *
                        </Label>
                        <Input
                          id="apellido"
                          value={customer?.apellido || ""}
                          onChange={(e) => {
                            const capitalizedSurname = capitalizeName(e.target.value)
                            setCustomer({ ...customer, apellido: capitalizedSurname })
                            if (validationErrors.apellido) {
                              setValidationErrors((prev) => ({ ...prev, apellido: "" }))
                            }
                          }}
                          placeholder="Apellido del cliente"
                          className={`mt-1 h-11 text-base border-primary ${validationErrors.apellido ? "border-red-500 bg-red-50" : ""}`}
                        />
                        {validationErrors.apellido && (
                          <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                            <span>⚠️</span> {validationErrors.apellido}
                          </p>
                        )}
                      </div>

                      <div>
                        <Label htmlFor="nombre" className="text-sm font-medium">
                          Nombre *
                        </Label>
                        <Input
                          id="nombre"
                          value={customer?.nombre || ""}
                          onChange={(e) => {
                            const capitalizedName = capitalizeName(e.target.value)
                            setCustomer({ ...customer, nombre: capitalizedName })
                            if (validationErrors.nombre) {
                              setValidationErrors((prev) => ({ ...prev, nombre: "" }))
                            }
                          }}
                          placeholder="Nombre del cliente"
                          className={`mt-1 h-11 text-base border-primary ${validationErrors.nombre ? "border-red-500 bg-red-50" : ""}`}
                        />
                        {validationErrors.nombre && (
                          <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                            <span>⚠️</span> {validationErrors.nombre}
                          </p>
                        )}
                      </div>

                      <div>
                        <Label htmlFor="telefono" className="text-sm font-medium">
                          Teléfono *
                        </Label>
                        <Input
                          id="telefono"
                          type="tel"
                          inputMode="numeric"
                          value={customer?.telefono || ""}
                          onChange={(e) => {
                            const value = e.target.value.replace(/[^0-9\s\-$$$$+]/g, "")
                            setCustomer({ ...customer, telefono: value })
                            if (validationErrors.telefono) {
                              setValidationErrors((prev) => ({ ...prev, telefono: "" }))
                            }
                          }}
                          placeholder="Número de teléfono"
                          className={`mt-1 h-11 text-base border-primary ${validationErrors.telefono ? "border-red-500 bg-red-50" : ""}`}
                        />
                        {validationErrors.telefono && (
                          <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                            <span>⚠️</span> {validationErrors.telefono}
                          </p>
                        )}
                      </div>
                    </div>
                      </div>
                      </div>
                      <div className={`w-fit max-w-full rounded-lg border bg-red-50 p-3 ${validationErrors.sellerNumber ? "border-red-500 ring-2 ring-red-500" : "border-red-200"}`}>
                        <label htmlFor="seller-number" className="mb-1 block text-xs font-semibold text-red-900">
                          NÚMERO DE VENDEDOR <span aria-hidden="true">*</span>
                        </label>
                        <input
                          id="seller-number"
                          value={sellerNumber}
                          onChange={(event) => handleSellerNumberChange(event.target.value.replace(/\D/g, "").slice(0, 2))}
                          inputMode="numeric"
                          required
                          className={`h-11 w-24 rounded-md border bg-white px-2 text-xs text-gray-900 outline-none focus:ring-2 focus:ring-red-500 ${validationErrors.sellerNumber ? "border-red-500" : "border-red-300"}`}
                          placeholder="N.º"
                        />
                      </div>
                    </div>
                    <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label className="text-sm font-medium">¿Pedido tomado por teléfono? *</Label>
                        <div
                          className={`flex gap-2 mt-2 ${validationErrors.tomadoPorTelefono ? "ring-2 ring-red-500 rounded-lg p-1" : ""}`}
                        >
                          <Button
                            type="button"
                            variant={customer?.tomadoPorTelefono === true ? "default" : "outline"}
                            onClick={() => {
                              setCustomer({ ...customer, tomadoPorTelefono: true })
                              if (validationErrors.tomadoPorTelefono) {
                                setValidationErrors((prev) => ({ ...prev, tomadoPorTelefono: "" }))
                              }
                            }}
                            className="w-24 h-11 text-sm"
                          >
                            <Phone className="h-4 w-4" />
                            Sí
                          </Button>
                          <Button
                            type="button"
                            variant={customer?.tomadoPorTelefono === false ? "default" : "outline"}
                            onClick={() => {
                              setCustomer({ ...customer, tomadoPorTelefono: false })
                              if (validationErrors.tomadoPorTelefono) {
                                setValidationErrors((prev) => ({ ...prev, tomadoPorTelefono: "" }))
                              }
                            }}
                            className="w-24 h-11 text-sm"
                          >
                            <X className="h-4 w-4" />
                            No
                          </Button>
                        </div>
                        {validationErrors.tomadoPorTelefono && (
                          <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                            <span>⚠️</span> {validationErrors.tomadoPorTelefono}
                          </p>
                        )}
                      </div>

                      <div>
                        <Label className="text-sm font-medium">Tipo de Entrega</Label>
                        <div
                          className={`flex gap-2 mt-2 ${validationErrors.tipoEntrega ? "ring-2 ring-red-500 rounded-lg p-1" : ""}`}
                        >
                          <Button
                            type="button"
                            variant={customer?.tipoEntrega === "retiro" ? "default" : "outline"}
                            onClick={() => {
                              const defaultTime = calculateDefaultPickupTime()
                              setCustomer({ ...customer, tipoEntrega: "retiro", fechaRetiro: defaultTime })
                              if (validationErrors.tipoEntrega) {
                                setValidationErrors((prev) => ({ ...prev, tipoEntrega: "" }))
                              }
                            }}
                            className="flex-1 h-11 text-sm"
                          >
                            <Store className="h-4 w-4" />
                            Retiro
                          </Button>
                          <Button
                            type="button"
                            variant={customer?.tipoEntrega === "envio" ? "default" : "outline"}
                            onClick={() => {
                              setCustomer({ ...customer, tipoEntrega: "envio" })
                              if (validationErrors.tipoEntrega) {
                                setValidationErrors((prev) => ({ ...prev, tipoEntrega: "" }))
                              }
                            }}
                            className="flex-1 h-11 text-sm"
                          >
                            <Truck className="h-4 w-4" />
                            Envío
                          </Button>
                        </div>
                        {validationErrors.tipoEntrega && (
                          <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                            <span>⚠️</span> {validationErrors.tipoEntrega}
                          </p>
                        )}
                      </div>
                    </div>

                    {customer?.tipoEntrega === "envio" && (
                      <PickupSchedule
                        label="Fecha y turno de envío"
                        value={customer?.fechaEnvio}
                        morningTime="11:00"
                        afternoonTime="17:30"
                        error={validationErrors.fechaEnvio}
                        onChange={(next) => {
                          setCustomer({ ...customer, fechaEnvio: next })
                          if (validationErrors.fechaEnvio) setValidationErrors((prev) => ({ ...prev, fechaEnvio: "" }))
                        }}
                      />
                    )}
                    {customer?.tipoEntrega === "retiro" && (
                      <PickupSchedule
                        label="Fecha y turno de retiro"
                        value={customer?.fechaRetiro}
                        morningTime="08:30"
                        afternoonTime="17:30"
                        error={validationErrors.fechaRetiro}
                        onChange={(next) => {
                          setCustomer({ ...customer, fechaRetiro: next })
                          if (validationErrors.fechaRetiro) setValidationErrors((prev) => ({ ...prev, fechaRetiro: "" }))
                        }}
                      />
                    )}
                    {customer?.tipoEntrega === "envio" && (
                      <>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <Label htmlFor="calle" className="text-sm font-medium">
                              Calle *
                            </Label>
                            <Input
                              id="calle"
                              value={customer?.calle || ""}
                              onChange={(e) => {
                                setCustomer({ ...customer, calle: e.target.value })
                                if (validationErrors.calle) {
                                  setValidationErrors((prev) => ({ ...prev, calle: "" }))
                                }
                              }}
                              placeholder="Nombre de la calle"
                              className={`mt-1 h-11 text-base border-primary ${validationErrors.calle ? "border-red-500 bg-red-50" : ""}`}
                            />
                            {validationErrors.calle && (
                              <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                <span>⚠️</span> {validationErrors.calle}
                              </p>
                            )}
                          </div>
                          <div>
                            <Label htmlFor="direccion" className="text-sm font-medium">
                              Número *
                            </Label>
                            <Input
                              id="direccion"
                              value={customer?.numero_calle || ""} // Usar numero_calle
                              onChange={(e) => {
                                setCustomer({ ...customer, numero_calle: e.target.value })
                                if (validationErrors.numero_calle) {
                                  setValidationErrors((prev) => ({ ...prev, numero_calle: "" }))
                                }
                              }}
                              placeholder="Número"
                              className={`mt-1 h-11 text-base border-primary ${validationErrors.numero_calle ? "border-red-500 bg-red-50" : ""}`}
                            />
                            {validationErrors.numero_calle && (
                              <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                <span>⚠️</span> {validationErrors.numero_calle}
                              </p>
                            )}
                          </div>
                          <div>
                            <Label htmlFor="piso" className="text-sm font-medium">
                              Piso
                            </Label>
                            <Input
                              id="piso"
                              type="text"
                              inputMode="numeric"
                              value={customer?.piso || ""}
                              onChange={(e) => {
                                const value = e.target.value.replace(/[^0-9]/g, "")
                                setCustomer({ ...customer, piso: value })
                              }}
                              placeholder="Piso"
                              className="mt-1 h-11 text-base border-primary "
                            />
                          </div>
                          <div>
                            <Label htmlFor="departamento" className="text-sm font-medium">
                              Depto
                            </Label>
                            <Input
                              id="departamento"
                              value={customer?.departamento || ""}
                              onChange={(e) => setCustomer({ ...customer, departamento: e.target.value })}
                              placeholder="Depto"
                              className="mt-1 h-11 text-base border-primary "
                            />
                          </div>
                        </div>

                        <div>
                          <Label className="text-sm font-medium">Método de Pago *</Label>
                          <div
                            className={`flex gap-2 mt-2 ${validationErrors.metodoPago ? "ring-2 ring-red-500 rounded-lg p-1" : ""}`}
                          >
                            <Button
                              type="button"
                              variant={customer?.metodoPago === "efectivo" ? "default" : "outline"}
                              onClick={() => {
                                setCustomer({ ...customer, metodoPago: "efectivo" })
                                if (validationErrors.metodoPago) {
                                  setValidationErrors((prev) => ({ ...prev, metodoPago: "" }))
                                }
                              }}
                              className="flex-1 h-11 text-sm"
                            >
                              💵 Efectivo
                            </Button>
                            <Button
                              type="button"
                              variant={customer?.metodoPago === "tarjeta" ? "default" : "outline"}
                              onClick={() => {
                                setCustomer({ ...customer, metodoPago: "tarjeta" })
                                if (validationErrors.metodoPago) {
                                  setValidationErrors((prev) => ({ ...prev, metodoPago: "" }))
                                }
                              }}
                              className="flex-1 h-11 text-sm"
                            >
                              Tarjeta
                            </Button>
                          </div>
                          {validationErrors.metodoPago && (
                            <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                              <span>⚠️</span> {validationErrors.metodoPago}
                            </p>
                          )}
                        </div>
                      </>
                    )}
                    <Button
                      onClick={handleCustomerSubmit}
                      size="lg"
                      className="h-14 w-full rounded-2xl text-base font-semibold"
                    >
                      {panel ? "Confirmar datos" : "Continuar con el pedido"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
  )
}
