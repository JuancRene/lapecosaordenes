"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ChevronDown, ChevronUp } from "lucide-react"
import type { Cliente } from "@/lib/database"
import {
  calculateDefaultPickupTime,
  createLocalDate,
  formatLocalDate,
  getAllowedDecemberDate,
  getPickupShift,
} from "@/components/order/pickup-dates"
import type { CustomerData, ValidationErrors } from "@/components/order/types"

  const capitalizeName = (name: string) => {
    return name
      .toLowerCase()
      .split(" ")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ")
  }

export function CustomerForm(props: {
  customer: CustomerData | null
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
              <Card className="w-full max-w-5xl mx-auto">
                <CardHeader>
                  <CardTitle>Datos del Cliente</CardTitle>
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
                    <div className="grid grid-cols-3 gap-3">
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
                          className={`mt-1 h-10 text-sm border-primary ${validationErrors.apellido ? "border-red-500 bg-red-50" : ""}`}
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
                          className={`mt-1 h-10 text-sm border-primary ${validationErrors.nombre ? "border-red-500 bg-red-50" : ""}`}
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
                          className={`mt-1 h-10 text-sm border-primary ${validationErrors.telefono ? "border-red-500 bg-red-50" : ""}`}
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
                        <label htmlFor="seller-number" className="mb-1 block text-[10px] font-semibold text-red-900">
                          NÚMERO DE VENDEDOR <span aria-hidden="true">*</span>
                        </label>
                        <input
                          id="seller-number"
                          value={sellerNumber}
                          onChange={(event) => handleSellerNumberChange(event.target.value.replace(/\D/g, "").slice(0, 2))}
                          inputMode="numeric"
                          required
                          className={`h-9 w-24 rounded-md border bg-white px-2 text-xs text-gray-900 outline-none focus:ring-2 focus:ring-red-500 ${validationErrors.sellerNumber ? "border-red-500" : "border-red-300"}`}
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
                            className="w-24 h-9 text-sm"
                          >
                            📞 Sí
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
                            className="w-24 h-9 text-sm"
                          >
                            ❌ No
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
                            className="flex-1 h-9 text-sm"
                          >
                            🏪 Retiro en Local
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
                            className="flex-1 h-9 text-sm"
                          >
                            🚚 Envío a Domicilio
                          </Button>
                        </div>
                        {validationErrors.tipoEntrega && (
                          <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                            <span>⚠️</span> {validationErrors.tipoEntrega}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Selector de fecha y hora de envío */}
{customer?.tipoEntrega === "envio" && (
                      <div className="grid grid-cols-2 items-center gap-3">
                        <Label className="col-span-2 text-sm font-medium">Fecha y Turno de Envío</Label>
                        <div className="col-start-2 row-start-2 grid grid-cols-2 gap-2" role="group" aria-label="Turno de envío">
                              <Button
                                type="button"
                                variant={getPickupShift(customer?.fechaEnvio) === "mañana" ? "default" : "outline"}
                                aria-pressed={getPickupShift(customer?.fechaEnvio) === "mañana"}
                                onClick={() => {
                                  const dateValue = customer?.fechaEnvio?.split("T")[0] || formatLocalDate(getAllowedDecemberDate(new Date(), 1)).split("T")[0]
                                  setCustomer({ ...customer, fechaEnvio: `${dateValue}T11:00` })
                                  if (validationErrors.fechaEnvio) setValidationErrors((prev) => ({ ...prev, fechaEnvio: "" }))
                                }}
                                className="h-12 w-full text-sm"
                              >
                                Turno mañana
                              </Button>
                              <Button
                                type="button"
                                variant={getPickupShift(customer?.fechaEnvio) === "tarde" ? "default" : "outline"}
                                aria-pressed={getPickupShift(customer?.fechaEnvio) === "tarde"}
                                onClick={() => {
                                  const dateValue = customer?.fechaEnvio?.split("T")[0] || formatLocalDate(getAllowedDecemberDate(new Date(), 1)).split("T")[0]
                                  setCustomer({ ...customer, fechaEnvio: `${dateValue}T17:30` })
                                  if (validationErrors.fechaEnvio) setValidationErrors((prev) => ({ ...prev, fechaEnvio: "" }))
                                }}
                                className="h-12 w-full text-sm"
                              >
                                Turno tarde
                              </Button>
                            </div>

                        <div className="contents">
                          <div className="col-start-1 row-start-2 border-2 border-primary rounded-lg p-3 bg-background border-none px-0 py-0">
                            <div className="flex items-center justify-center gap-2">
                              {/* Day selector */}
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaEnvio
                                      ? createLocalDate(customer.fechaEnvio)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setDate(newDate.getDate() + 1)
                                    const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                    const timeValue = customer?.fechaEnvio
                                      ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                      : "11:00"
                                    setCustomer({
                                      ...customer,
                                      fechaEnvio: `${dateStr}T${timeValue}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaEnvio
                                    ? createLocalDate(customer.fechaEnvio).getDate().toString().padStart(2, "0")
                                    : new Date().getDate().toString().padStart(2, "0")}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaEnvio
                                      ? createLocalDate(customer.fechaEnvio)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setDate(newDate.getDate() - 1)
                                    const today = new Date()
                                    today.setHours(0, 0, 0, 0)
                                    if (newDate >= today) {
                                      const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                      const timeValue = customer?.fechaEnvio
                                        ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                        : "11:00"
                                      setCustomer({
                                        ...customer,
                                        fechaEnvio: `${dateStr}T${timeValue}`,
                                      })
                                    }
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>

                              <span className="text-2xl font-bold text-muted-foreground self-center">/</span>

                              {/* Month selector */}
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaEnvio
                                      ? createLocalDate(customer.fechaEnvio)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setMonth(newDate.getMonth() + 1)
                                    const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                    const timeValue = customer?.fechaEnvio
                                      ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                      : "11:00"
                                    setCustomer({
                                      ...customer,
                                      fechaEnvio: `${dateStr}T${timeValue}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaEnvio
                                    ? (createLocalDate(customer.fechaEnvio).getMonth() + 1).toString().padStart(2, "0")
                                    : (new Date().getMonth() + 1).toString().padStart(2, "0")}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaEnvio
                                      ? createLocalDate(customer.fechaEnvio)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setMonth(newDate.getMonth() - 1)
                                    const today = new Date()
                                    today.setHours(0, 0, 0, 0)
                                    if (newDate >= today) {
                                      const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                      const timeValue = customer?.fechaEnvio
                                        ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                        : "11:00"
                                      setCustomer({
                                        ...customer,
                                        fechaEnvio: `${dateStr}T${timeValue}`,
                                      })
                                    }
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>

                              <span className="text-2xl font-bold text-muted-foreground self-center">/</span>

                              {/* Year selector */}
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaEnvio
                                      ? createLocalDate(customer.fechaEnvio)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setFullYear(newDate.getFullYear() + 1)
                                    const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                    const timeValue = customer?.fechaEnvio
                                      ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                      : "11:00"
                                    setCustomer({
                                      ...customer,
                                      fechaEnvio: `${dateStr}T${timeValue}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaEnvio
                                    ? createLocalDate(customer.fechaEnvio).getFullYear()
                                    : new Date().getFullYear()}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaEnvio
                                      ? createLocalDate(customer.fechaEnvio)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setFullYear(newDate.getFullYear() - 1)
                                    const today = new Date()
                                    today.setHours(0, 0, 0, 0)
                                    if (newDate >= today) {
                                      const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                      const timeValue = customer?.fechaEnvio
                                        ? customer.fechaEnvio.split("T")[1]?.substring(0, 5)
                                        : "11:00"
                                      setCustomer({
                                        ...customer,
                                        fechaEnvio: `${dateStr}T${timeValue}`,
                                      })
                                    }
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>
                            </div>
                          </div>

                          <span className="hidden">:</span>

                          {/* Time selector */}
                          <div className="hidden">
                            <div className="flex items-center justify-center gap-2">
                              {/* Hour selector (11-13) */}
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentTime = customer?.fechaEnvio?.split("T")[1]?.substring(0, 5) || "11:00"
                                    const [hours, minutes] = currentTime.split(":").map(Number)

                                    let newHours = hours + 1
                                    if (newHours > 13) newHours = 11

                                    const dateStr = customer?.fechaEnvio
                                      ? customer.fechaEnvio.split("T")[0]
                                      : formatLocalDate(getAllowedDecemberDate(new Date(), 1)).split("T")[0]
                                    setCustomer({
                                      ...customer,
                                      fechaEnvio: `${dateStr}T${newHours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaEnvio
                                    ? customer.fechaEnvio.split("T")[1]?.substring(0, 2) || "11"
                                    : "11"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentTime = customer?.fechaEnvio?.split("T")[1]?.substring(0, 5) || "11:00"
                                    const [hours, minutes] = currentTime.split(":").map(Number)

                                    let newHours = hours - 1
                                    if (newHours < 11) newHours = 13

                                    const dateStr = customer?.fechaEnvio
                                      ? customer.fechaEnvio.split("T")[0]
                                      : formatLocalDate(getAllowedDecemberDate(new Date(), 1)).split("T")[0]
                                    setCustomer({
                                      ...customer,
                                      fechaEnvio: `${dateStr}T${newHours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>

                              <span className="text-2xl font-bold text-muted-foreground self-center">:</span>

                              {/* Minute selector (00, 15, 30, 45) - pero solo 00 y 30 para las 13hs */}
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentTime = customer?.fechaEnvio?.split("T")[1]?.substring(0, 5) || "11:00"
                                    const [hours, minutes] = currentTime.split(":").map(Number)

                                    let newMinutes = minutes + 15

                                    // Para las 13hs, solo permitir 00 y 30
                                    if (hours === 13) {
                                      if (minutes === 0) newMinutes = 30
                                      else newMinutes = 0
                                    } else {
                                      // Para 11hs y 12hs, permitir 00, 15, 30, 45
                                      if (newMinutes > 45) newMinutes = 0
                                    }

                                    const dateStr = customer?.fechaEnvio
                                      ? customer.fechaEnvio.split("T")[0]
                                      : formatLocalDate(getAllowedDecemberDate(new Date(), 1)).split("T")[0]
                                    setCustomer({
                                      ...customer,
                                      fechaEnvio: `${dateStr}T${hours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaEnvio
                                    ? customer.fechaEnvio.split("T")[1]?.substring(3, 5) || "00"
                                    : "00"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentTime = customer?.fechaEnvio?.split("T")[1]?.substring(0, 5) || "11:00"
                                    const [hours, minutes] = currentTime.split(":").map(Number)

                                    let newMinutes = minutes - 15

                                    // Para las 13hs, solo permitir 00 y 30
                                    if (hours === 13) {
                                      if (minutes === 30) newMinutes = 0
                                      else newMinutes = 30
                                    } else {
                                      // Para 11hs y 12hs, permitir 00, 15, 30, 45
                                      if (newMinutes < 0) newMinutes = 45
                                    }

                                    const dateStr = customer?.fechaEnvio
                                      ? customer.fechaEnvio.split("T")[0]
                                      : formatLocalDate(getAllowedDecemberDate(new Date(), 1)).split("T")[0]
                                    setCustomer({
                                      ...customer,
                                      fechaEnvio: `${dateStr}T${hours.toString().padStart(2, "0")}:${newMinutes.toString().padStart(2, "0")}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>

                        <p className="text-xs text-muted-foreground">Horarios disponibles: 11:00-13:00hs (mediodía)</p>
                      </div>
                    )}
                    {customer?.tipoEntrega === "retiro" && (
                      <div>
                        <Label className="text-sm font-medium">Fecha y Turno de Retiro (Obligatorio)</Label>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="flex-1 border-2 border-primary rounded-lg p-3 bg-background border-none px-0 py-0">
                            <div className="flex items-center justify-center gap-2">
                              {/* Day selector */}
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaRetiro
                                      ? createLocalDate(customer.fechaRetiro)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setDate(newDate.getDate() + 1)
                                    const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                    const timeValue = customer?.fechaRetiro
                                      ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                      : "08:30"
                                    setCustomer({
                                      ...customer,
                                      fechaRetiro: `${dateStr}T${timeValue}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaRetiro
                                    ? createLocalDate(customer.fechaRetiro).getDate().toString().padStart(2, "0")
                                    : new Date().getDate().toString().padStart(2, "0")}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaRetiro
                                      ? createLocalDate(customer.fechaRetiro)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setDate(newDate.getDate() - 1)
                                    const today = new Date()
                                    today.setHours(0, 0, 0, 0)
                                    if (newDate >= today) {
                                      const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                      const timeValue = customer?.fechaRetiro
                                        ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                        : "08:30"
                                      setCustomer({
                                        ...customer,
                                        fechaRetiro: `${dateStr}T${timeValue}`,
                                      })
                                    }
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>

                              <span className="text-2xl font-bold text-muted-foreground self-center">/</span>

                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaRetiro
                                      ? createLocalDate(customer.fechaRetiro)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setMonth(newDate.getMonth() + 1)
                                    const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                    const timeValue = customer?.fechaRetiro
                                      ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                      : "08:30"
                                    setCustomer({
                                      ...customer,
                                      fechaRetiro: `${dateStr}T${timeValue}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaRetiro
                                    ? (createLocalDate(customer.fechaRetiro).getMonth() + 1).toString().padStart(2, "0")
                                    : (new Date().getMonth() + 1).toString().padStart(2, "0")}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaRetiro
                                      ? createLocalDate(customer.fechaRetiro)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setMonth(newDate.getMonth() - 1)
                                    const today = new Date()
                                    today.setHours(0, 0, 0, 0)
                                    if (newDate >= today) {
                                      const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                      const timeValue = customer?.fechaRetiro
                                        ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                        : "08:30"
                                      setCustomer({
                                        ...customer,
                                        fechaRetiro: `${dateStr}T${timeValue}`,
                                      })
                                    }
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>

                              <span className="text-2xl font-bold text-muted-foreground self-center">/</span>

                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaRetiro
                                      ? createLocalDate(customer.fechaRetiro)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setFullYear(newDate.getFullYear() + 1)
                                    const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                    const timeValue = customer?.fechaRetiro
                                      ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                      : "08:30"
                                    setCustomer({
                                      ...customer,
                                      fechaRetiro: `${dateStr}T${timeValue}`,
                                    })
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronUp className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                                <span className="text-3xl font-bold text-foreground tabular-nums">
                                  {customer?.fechaRetiro
                                    ? createLocalDate(customer.fechaRetiro).getFullYear()
                                    : new Date().getFullYear()}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentDate = customer?.fechaRetiro
                                      ? createLocalDate(customer.fechaRetiro)
                                      : new Date()
                                    const newDate = new Date(currentDate)
                                    newDate.setFullYear(newDate.getFullYear() - 1)
                                    const today = new Date()
                                    today.setHours(0, 0, 0, 0)
                                    if (newDate >= today) {
                                      const dateStr = formatLocalDate(getAllowedDecemberDate(newDate, 1)).split("T")[0]
                                      const timeValue = customer?.fechaRetiro
                                        ? customer.fechaRetiro.split("T")[1]?.substring(0, 5)
                                        : "08:30"
                                      setCustomer({
                                        ...customer,
                                        fechaRetiro: `${dateStr}T${timeValue}`,
                                      })
                                    }
                                  }}
                                  className="w-7 h-7 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-all hover:scale-110"
                                >
                                  <ChevronDown className="h-4 w-4 text-primary-foreground" strokeWidth={3} />
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Turno de retiro">
                            <Button
                              type="button"
                              variant={getPickupShift(customer?.fechaRetiro) === "mañana" ? "default" : "outline"}
                              aria-pressed={getPickupShift(customer?.fechaRetiro) === "mañana"}
                              onClick={() => {
                                const dateValue = customer?.fechaRetiro?.split("T")[0] || formatLocalDate(new Date()).split("T")[0]
                                setCustomer({ ...customer, fechaRetiro: `${dateValue}T08:30` })
                                if (validationErrors.fechaRetiro) {
                                  setValidationErrors((prev) => ({ ...prev, fechaRetiro: "" }))
                                }
                              }}
                              className="h-12 w-full text-sm"
                            >
                              Turno mañana
                            </Button>
                            <Button
                              type="button"
                              variant={getPickupShift(customer?.fechaRetiro) === "tarde" ? "default" : "outline"}
                              aria-pressed={getPickupShift(customer?.fechaRetiro) === "tarde"}
                              onClick={() => {
                                const dateValue = customer?.fechaRetiro?.split("T")[0] || formatLocalDate(new Date()).split("T")[0]
                                setCustomer({ ...customer, fechaRetiro: `${dateValue}T17:30` })
                                if (validationErrors.fechaRetiro) {
                                  setValidationErrors((prev) => ({ ...prev, fechaRetiro: "" }))
                                }
                              }}
                              className="h-12 w-full text-sm"
                            >
                              Turno tarde
                            </Button>
                          </div>
                        </div>

                      </div>
                    )}
                    {customer?.tipoEntrega === "envio" && (
                      <>
                        <div className="grid grid-cols-12 gap-3">
                          <div className="col-span-6">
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
                              className={`mt-1 h-10 text-sm border-primary ${validationErrors.calle ? "border-red-500 bg-red-50" : ""}`}
                            />
                            {validationErrors.calle && (
                              <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                <span>⚠️</span> {validationErrors.calle}
                              </p>
                            )}
                          </div>
                          <div className="col-span-2">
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
                              className={`mt-1 h-10 text-sm border-primary ${validationErrors.numero_calle ? "border-red-500 bg-red-50" : ""}`}
                            />
                            {validationErrors.numero_calle && (
                              <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                <span>⚠️</span> {validationErrors.numero_calle}
                              </p>
                            )}
                          </div>
                          <div className="col-span-2">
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
                              className="mt-1 h-10 text-sm border-primary "
                            />
                          </div>
                          <div className="col-span-2">
                            <Label htmlFor="departamento" className="text-sm font-medium">
                              Depto
                            </Label>
                            <Input
                              id="departamento"
                              value={customer?.departamento || ""}
                              onChange={(e) => setCustomer({ ...customer, departamento: e.target.value })}
                              placeholder="Depto"
                              className="mt-1 h-10 text-sm border-primary "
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
                              className="flex-1 h-9 text-sm"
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
                              className="flex-1 h-9 text-sm"
                            >
                              💳 Tarjeta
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
                      className="w-full h-12 text-lg font-bold bg-primary hover:bg-primary/90 text-primary-foreground kiosk-button shadow-lg"
                    >
                      Continuar con el Pedido
                    </Button>
                  </div>
                </CardContent>
              </Card>
  )
}
