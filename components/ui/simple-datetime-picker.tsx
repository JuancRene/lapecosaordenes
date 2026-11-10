"use client"

import { useRef } from "react"
import { Calendar, Clock } from "lucide-react"

interface SimpleDateTimePickerProps {
  date: string // formato YYYY-MM-DD
  time: string // formato HH:MM
  onDateChange: (date: string) => void
  onTimeChange: (time: string) => void
  dateLabel?: string
  timeLabel?: string
  className?: string
}

export function SimpleDateTimePicker({
  date,
  time,
  onDateChange,
  onTimeChange,
  dateLabel = "Fecha",
  timeLabel = "Hora",
  className = "",
}: SimpleDateTimePickerProps) {
  const dateInputRef = useRef<HTMLInputElement>(null)
  const timeInputRef = useRef<HTMLInputElement>(null)

  const handleDateButtonClick = () => {
    dateInputRef.current?.showPicker?.()
  }

  const handleTimeButtonClick = () => {
    timeInputRef.current?.showPicker?.()
  }

  // Formatear fecha para mostrar (DD/MM/YYYY)
  const formatDateDisplay = (dateStr: string) => {
    if (!dateStr) return "Seleccionar fecha"
    const [year, month, day] = dateStr.split("-")
    return `${day}/${month}/${year}`
  }

  // Formatear hora para mostrar (HH:MM)
  const formatTimeDisplay = (timeStr: string) => {
    if (!timeStr) return "Seleccionar hora"
    return timeStr
  }

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Selector de Fecha */}
      <div className="space-y-2">
        {dateLabel && <label className="text-sm font-medium text-foreground">{dateLabel}</label>}
        <div className="relative">
          <input
            ref={dateInputRef}
            type="date"
            value={date}
            onChange={(e) => onDateChange(e.target.value)}
            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
          />
          <button
            type="button"
            onClick={handleDateButtonClick}
            className="w-full flex items-center justify-between px-4 py-3 bg-background border-2 border-input rounded-lg hover:border-primary/50 transition-colors text-left"
          >
            <span className="text-foreground">{formatDateDisplay(date)}</span>
            <Calendar className="h-5 w-5 text-primary" />
          </button>
        </div>
      </div>

      {/* Selector de Hora */}
      <div className="space-y-2">
        {timeLabel && <label className="text-sm font-medium text-foreground">{timeLabel}</label>}
        <div className="relative">
          <input
            ref={timeInputRef}
            type="time"
            value={time}
            onChange={(e) => onTimeChange(e.target.value)}
            step="900"
            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
          />
          <button
            type="button"
            onClick={handleTimeButtonClick}
            className="w-full flex items-center justify-between px-4 py-3 bg-background border-2 border-input rounded-lg hover:border-primary/50 transition-colors text-left"
          >
            <span className="text-foreground">{formatTimeDisplay(time)}</span>
            <Clock className="h-5 w-5 text-primary" />
          </button>
        </div>
      </div>
    </div>
  )
}
