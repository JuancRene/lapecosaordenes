"use client"

import * as React from "react"
import { Calendar } from "@/components/ui/calendar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { CalendarIcon, Clock } from "lucide-react"
import { format } from "date-fns"
import { es } from "date-fns/locale"

interface DateTimePickerProps {
  value?: string
  onChange?: (value: string) => void
  min?: string
  className?: string
  placeholder?: string
}

export function DateTimePicker({ value, onChange, min, className, placeholder }: DateTimePickerProps) {
  const [open, setOpen] = React.useState(false)
  const [selectedDate, setSelectedDate] = React.useState<Date | undefined>(value ? new Date(value) : undefined)
  const [time, setTime] = React.useState(value ? new Date(value).toTimeString().slice(0, 5) : "12:00")

  React.useEffect(() => {
    if (value) {
      const date = new Date(value)
      if (!isNaN(date.getTime())) {
        setSelectedDate(date)
        setTime(date.toTimeString().slice(0, 5))
      }
    } else {
      setSelectedDate(undefined)
      setTime("12:00")
    }
  }, [value])

  const minDate = min ? new Date(min) : new Date()

  const handleDateSelect = (date: Date | undefined) => {
    if (date) {
      setSelectedDate(date)
      const [hours, minutes] = time.split(":")
      const newDate = new Date(date)
      newDate.setHours(Number.parseInt(hours), Number.parseInt(minutes))

      const dateStr = newDate.toISOString().split("T")[0]
      const timeStr = `${hours.padStart(2, "0")}:${minutes.padStart(2, "0")}`
      const isoString = `${dateStr}T${timeStr}`
      onChange?.(isoString)
    }
  }

  const handleTimeChange = (newTime: string) => {
    setTime(newTime)
    if (selectedDate) {
      const [hours, minutes] = newTime.split(":")
      const newDate = new Date(selectedDate)
      newDate.setHours(Number.parseInt(hours), Number.parseInt(minutes))

      const dateStr = newDate.toISOString().split("T")[0]
      const timeStr = `${hours.padStart(2, "0")}:${minutes.padStart(2, "0")}`
      const isoString = `${dateStr}T${timeStr}`
      onChange?.(isoString)
    }
  }

  const displayValue =
    selectedDate && !isNaN(selectedDate.getTime())
      ? format(selectedDate, "dd 'de' MMMM 'de' yyyy 'a las' HH:mm", { locale: es })
      : placeholder || "Seleccionar fecha y hora"

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={`w-full justify-start text-left font-normal h-14 text-lg border-2 border-gray-300 hover:border-red-500 focus:border-red-500 ${className}`}
        >
          <CalendarIcon className="mr-3 h-5 w-5 text-red-600" />
          <span className={selectedDate ? "text-black" : "text-gray-500"}>{displayValue}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0 bg-white border-2 border-gray-200 shadow-xl" align="start">
        <div className="p-4 space-y-4">
          <div className="text-center">
            <h3 className="text-lg font-semibold text-black mb-2">Seleccionar Fecha</h3>
            <Calendar
              mode="single"
              selected={selectedDate}
              onSelect={handleDateSelect}
              disabled={(date) => date < minDate}
              initialFocus
              className="rounded-md"
            />
          </div>

          <div className="border-t pt-4">
            <Label htmlFor="time-picker" className="text-base font-medium text-black mb-2 flex items-center">
              <Clock className="mr-2 h-4 w-4 text-red-600" />
              Hora
            </Label>
            <Input
              id="time-picker"
              type="time"
              value={time}
              onChange={(e) => handleTimeChange(e.target.value)}
              className="text-lg h-12 border-2 border-gray-300 focus:border-red-500"
            />
          </div>

          <div className="flex gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => {
                setSelectedDate(undefined)
                setTime("12:00")
                onChange?.("")
                setOpen(false)
              }}
              className="flex-1 border-gray-300 text-gray-600 hover:bg-gray-50"
            >
              Borrar
            </Button>
            <Button onClick={() => setOpen(false)} className="flex-1 bg-red-600 hover:bg-red-700 text-white">
              Aceptar
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
