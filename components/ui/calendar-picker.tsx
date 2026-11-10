"use client"
import { useState, useEffect } from "react"
import { Calendar } from "lucide-react"
import { cn } from "@/lib/utils"

interface CalendarPickerProps {
  value?: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}

export function CalendarPicker({
  value,
  onChange,
  placeholder = "Seleccionar fecha y hora",
  className,
}: CalendarPickerProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [selectedDate, setSelectedDate] = useState("")
  const [selectedTime, setSelectedTime] = useState("")

  const getDefaultDateTime = () => {
    const now = new Date()
    // Add 3 hours to get Argentina time (UTC-3)
    now.setHours(now.getHours() + 3)
    return now
  }

  const formatDisplayDate = (dateStr: string) => {
    if (!dateStr) return ""
    try {
      const date = new Date(dateStr)
      return date.toLocaleString("es-AR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    } catch (error) {
      return ""
    }
  }

  useEffect(() => {
    if (!value) {
      const defaultDate = getDefaultDateTime()
      const defaultValue = defaultDate.toISOString().slice(0, 16)
      onChange(defaultValue)

      // Set individual date and time values
      const dateStr = defaultDate.toISOString().slice(0, 10) // YYYY-MM-DD
      const timeStr = defaultDate.toISOString().slice(11, 16) // HH:MM
      setSelectedDate(dateStr)
      setSelectedTime(timeStr)
    } else {
      // Parse existing value
      const date = new Date(value)
      const dateStr = date.toISOString().slice(0, 10)
      const timeStr = date.toISOString().slice(11, 16)
      setSelectedDate(dateStr)
      setSelectedTime(timeStr)
    }
  }, [])

  const handlePickerClick = () => {
    console.log("[v0] Opening datetime picker modal")
    setIsOpen(true)
  }

  const handleSave = () => {
    if (selectedDate && selectedTime) {
      const combinedDateTime = `${selectedDate}T${selectedTime}`
      console.log("[v0] Saving datetime:", combinedDateTime)
      onChange(combinedDateTime)
      setIsOpen(false)
    }
  }

  const handleCancel = () => {
    console.log("[v0] Canceling datetime picker")
    setIsOpen(false)
  }

  const getMinDate = () => {
    return new Date().toISOString().slice(0, 10)
  }

  return (
    <>
      <div className="relative">
        <div className="relative cursor-pointer" onClick={handlePickerClick}>
          <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400 z-10" />
          <div
            className={cn(
              "w-full h-12 pl-11 pr-4 text-sm bg-white border border-gray-300 rounded-md shadow-sm cursor-pointer",
              "hover:border-gray-400 focus:border-red-500 focus:ring-1 focus:ring-red-500",
              "text-gray-900 flex items-center",
              "transition-colors duration-200",
              className,
            )}
          >
            {value ? formatDisplayDate(value) : placeholder}
          </div>
        </div>
      </div>

      {isOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-80 max-w-sm mx-4">
            <h3 className="text-lg font-semibold mb-4 text-gray-900">Seleccionar Fecha y Hora</h3>

            <div className="space-y-4">
              {/* Date picker */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Fecha</label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  min={getMinDate()}
                  className="w-full p-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-red-500 focus:border-red-500"
                />
              </div>

              {/* Time picker */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Hora</label>
                <input
                  type="time"
                  value={selectedTime}
                  onChange={(e) => setSelectedTime(e.target.value)}
                  className="w-full p-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-red-500 focus:border-red-500"
                />
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex gap-3 mt-6">
              <button
                onClick={handleCancel}
                className="flex-1 px-4 py-2 text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleSave}
                disabled={!selectedDate || !selectedTime}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
