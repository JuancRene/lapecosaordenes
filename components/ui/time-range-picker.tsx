"use client"

import { useState, useEffect } from "react"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Button } from "@/components/ui/button"
import { CalendarIcon, Clock } from "lucide-react"
import { format, isBefore, startOfDay } from "date-fns"
import { es } from "date-fns/locale"
import { cn } from "@/lib/utils"

interface TimeRangePickerProps {
  value?: string // ISO string or empty
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  tipoPedido?: "envio" | "retiro"
}

export function TimeRangePicker({
  value,
  onChange,
  placeholder,
  className,
  tipoPedido = "retiro",
}: TimeRangePickerProps) {
  const [date, setDate] = useState<Date | undefined>(value ? new Date(value) : undefined)
  const [time, setTime] = useState<string>("")
  const [showTimePicker, setShowTimePicker] = useState(false)

  const getAvailableTimes = () => {
    if (tipoPedido === "envio") {
      // Para envío: 11:00 a 13:30 con minutos de 15 en 15
      return ["11:00", "11:15", "11:30", "11:45", "12:00", "12:15", "12:30", "12:45", "13:00", "13:15", "13:30"]
    } else {
      // Para retiro: horarios anteriores
      const morningTimes = [
        "08:30",
        "09:00",
        "09:30",
        "10:00",
        "10:30",
        "11:00",
        "11:30",
        "12:00",
        "12:30",
        "13:00",
        "13:30",
      ]
      const afternoonTimes = ["17:30", "18:00", "18:30", "19:00", "19:30", "20:00", "20:30", "21:00"]
      return { morningTimes, afternoonTimes }
    }
  }

  const availableTimes = getAvailableTimes()
  const isEnvioMode = tipoPedido === "envio"
  const envioTimes = Array.isArray(availableTimes) ? availableTimes : []
  const morningTimes = Array.isArray(availableTimes) ? [] : availableTimes.morningTimes
  const afternoonTimes = Array.isArray(availableTimes) ? [] : availableTimes.afternoonTimes

  useEffect(() => {
    console.log("[v0] TimeRangePicker mounted, value:", value)
    if (value) {
      try {
        const dateObj = new Date(value)
        if (!isNaN(dateObj.getTime())) {
          setDate(dateObj)
          const hours = String(dateObj.getHours()).padStart(2, "0")
          const minutes = String(dateObj.getMinutes()).padStart(2, "0")
          setTime(`${hours}:${minutes}`)
          console.log("[v0] TimeRangePicker initialized with date:", dateObj, "time:", `${hours}:${minutes}`)
        }
      } catch (error) {
        console.error("[v0] Error parsing date in TimeRangePicker:", error)
      }
    }
  }, [value])

  const isTimeInPast = (selectedDate: Date, selectedTime: string): boolean => {
    const [hours, minutes] = selectedTime.split(":").map(Number)
    const dateTime = new Date(selectedDate)
    dateTime.setHours(hours, minutes, 0, 0)
    return isBefore(dateTime, new Date())
  }

  const handleDateChange = (newDate: Date | undefined) => {
    console.log("[v0] Date changed:", newDate)
    if (!newDate) return

    if (isBefore(startOfDay(newDate), startOfDay(new Date()))) {
      console.log("[v0] Date is in the past, ignoring")
      return
    }

    setDate(newDate)
    setShowTimePicker(true)

    // Si ya hay una hora seleccionada, actualizar
    if (time && !isTimeInPast(newDate, time)) {
      updateDateTime(newDate, time)
    } else {
      setTime("") // Limpiar hora si está en el pasado
    }
  }

  const handleTimeChange = (newTime: string) => {
    console.log("[v0] Time changed:", newTime)
    if (!date) {
      console.log("[v0] No date selected, ignoring time change")
      return
    }

    if (isTimeInPast(date, newTime)) {
      console.log("[v0] Time is in the past, ignoring")
      return
    }

    setTime(newTime)
    updateDateTime(date, newTime)
    setShowTimePicker(false)
  }

  const updateDateTime = (selectedDate: Date, selectedTime: string) => {
    const [hours, minutes] = selectedTime.split(":").map(Number)
    const newDate = new Date(selectedDate)
    newDate.setHours(hours, minutes, 0, 0)
    console.log("[v0] Updating datetime:", newDate.toISOString())
    onChange(newDate.toISOString())
  }

  const disabledDays = { before: new Date() }

  return (
    <div className={cn("space-y-3", className)}>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className="w-full h-14 justify-start text-left font-bold text-base bg-white hover:bg-red-50 border-2"
          >
            <CalendarIcon className="mr-3 h-5 w-5 text-red-600" />
            {date ? (
              <span className="text-red-600">{format(date, "PPP", { locale: es })}</span>
            ) : (
              <span className="text-muted-foreground">{placeholder || "Seleccionar fecha"}</span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={date}
            onSelect={handleDateChange}
            disabled={disabledDays}
            locale={es}
          />
        </PopoverContent>
      </Popover>

      {date && (
        <div className="space-y-3">
          <Popover open={showTimePicker} onOpenChange={setShowTimePicker}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className="w-full h-14 justify-start text-left font-bold text-base bg-white hover:bg-red-50 border-2"
              >
                <Clock className="mr-3 h-5 w-5 text-red-600" />
                {time ? (
                  <span className="text-red-600">{time} hs</span>
                ) : (
                  <span className="text-muted-foreground">Seleccionar hora</span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-4" align="start">
              <div className="space-y-4">
                {isEnvioMode ? (
                  <div>
                    <h4 className="font-bold text-sm mb-2 text-red-600">Envío (11:00 - 13:30)</h4>
                    <div className="grid grid-cols-3 gap-2">
                      {envioTimes.map((t) => {
                        const isPast = isTimeInPast(date, t)
                        return (
                          <Button
                            key={t}
                            variant={time === t ? "default" : "outline"}
                            className={cn(
                              "h-12 font-bold text-base",
                              time === t && "bg-red-600 hover:bg-red-700",
                              isPast && "opacity-40 cursor-not-allowed",
                            )}
                            onClick={() => !isPast && handleTimeChange(t)}
                            disabled={isPast}
                          >
                            {t}
                          </Button>
                        )
                      })}
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Turno Mañana */}
                    <div>
                      <h4 className="font-bold text-sm mb-2 text-red-600">Mañana (8:30 - 13:30)</h4>
                      <div className="grid grid-cols-3 gap-2">
                        {morningTimes.map((t) => {
                          const isPast = isTimeInPast(date, t)
                          return (
                            <Button
                              key={t}
                              variant={time === t ? "default" : "outline"}
                              className={cn(
                                "h-12 font-bold text-base",
                                time === t && "bg-red-600 hover:bg-red-700",
                                isPast && "opacity-40 cursor-not-allowed",
                              )}
                              onClick={() => !isPast && handleTimeChange(t)}
                              disabled={isPast}
                            >
                              {t}
                            </Button>
                          )
                        })}
                      </div>
                    </div>

                    {/* Turno Tarde */}
                    <div>
                      <h4 className="font-bold text-sm mb-2 text-red-600">Tarde (17:30 - 21:00)</h4>
                      <div className="grid grid-cols-3 gap-2">
                        {afternoonTimes.map((t) => {
                          const isPast = isTimeInPast(date, t)
                          return (
                            <Button
                              key={t}
                              variant={time === t ? "default" : "outline"}
                              className={cn(
                                "h-12 font-bold text-base",
                                time === t && "bg-red-600 hover:bg-red-700",
                                isPast && "opacity-40 cursor-not-allowed",
                              )}
                              onClick={() => !isPast && handleTimeChange(t)}
                              disabled={isPast}
                            >
                              {t}
                            </Button>
                          )
                        })}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </PopoverContent>
          </Popover>

          <p className="text-sm font-bold text-muted-foreground px-1">
            {isEnvioMode
              ? "Horarios disponibles: 11:00-13:30hs (cada 15 minutos)"
              : "Horarios disponibles: 8:30-13:30hs (mañana) o 17:30-21:00hs (tarde)"}
          </p>

          {!time && (
            <p className="text-sm font-bold text-red-600 px-1">
              Si no seleccionas una fecha, el pedido será para retirar lo antes posible
            </p>
          )}
        </div>
      )}
    </div>
  )
}
