"use client"

import * as React from "react"
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { type DayButton, DayPicker, getDefaultClassNames } from "react-day-picker"

import { cn } from "@/lib/utils"
import { Button, buttonVariants } from "@/components/ui/button"

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  captionLayout = "label", // Cambiado de "dropdown" a "label" para eliminar los selectores de mes/año
  buttonVariant = "ghost",
  formatters,
  components,
  ...props
}: React.ComponentProps<typeof DayPicker> & {
  buttonVariant?: React.ComponentProps<typeof Button>["variant"]
}) {
  const defaultClassNames = getDefaultClassNames()

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn(
        "bg-white border-2 border-gray-200 rounded-xl shadow-lg p-6 [--cell-size:48px] [[data-slot=card-content]_&]:bg-transparent [[data-slot=popover-content]_&]:bg-transparent",
        String.raw`rtl:**:[.rdp-button\_next>svg]:rotate-180`,
        String.raw`rtl:**:[.rdp-button\_previous>svg]:rotate-180`,
        className,
      )}
      captionLayout={captionLayout}
      formatters={{
        formatMonthDropdown: (date) => date.toLocaleString("es-ES", { month: "long" }),
        ...formatters,
      }}
      classNames={{
        root: cn("w-fit", defaultClassNames.root),
        months: cn("flex gap-6 flex-col md:flex-row relative", defaultClassNames.months),
        month: cn("flex flex-col w-full gap-6", defaultClassNames.month),
        nav: cn("flex items-center gap-2 w-full absolute top-0 inset-x-0 justify-between z-10", defaultClassNames.nav),
        button_previous: cn(
          buttonVariants({ variant: buttonVariant }),
          "size-10 aria-disabled:opacity-50 p-0 select-none hover:bg-red-50 hover:text-red-600 transition-colors duration-200 rounded-lg text-black",
          defaultClassNames.button_previous,
        ),
        button_next: cn(
          buttonVariants({ variant: buttonVariant }),
          "size-10 aria-disabled:opacity-50 p-0 select-none hover:bg-red-50 hover:text-red-600 transition-colors duration-200 rounded-lg text-black",
          defaultClassNames.button_next,
        ),
        month_caption: cn(
          "flex items-center justify-center h-12 w-full px-12 font-semibold text-lg text-black",
          defaultClassNames.month_caption,
        ),
        caption_label: cn(
          "select-none font-semibold text-black text-lg capitalize", // Simplificado para mostrar solo el label sin dropdown
          defaultClassNames.caption_label,
        ),
        month_grid: cn("w-full border-collapse mt-4", defaultClassNames.month_grid),
        weekdays: cn("flex mb-2", defaultClassNames.weekdays),
        weekday: cn(
          "text-gray-600 rounded-md flex-1 font-semibold text-sm select-none h-12 flex items-center justify-center uppercase tracking-wide",
          defaultClassNames.weekday,
        ),
        week: cn("flex w-full gap-1", defaultClassNames.week),
        week_number_header: cn("select-none w-(--cell-size)", defaultClassNames.week_number_header),
        week_number: cn("text-sm select-none text-gray-500", defaultClassNames.week_number),
        day: cn("relative w-full h-full p-0.5 text-center group/day aspect-square select-none", defaultClassNames.day),
        range_start: cn("rounded-l-lg bg-red-100", defaultClassNames.range_start),
        range_middle: cn("rounded-none bg-red-50", defaultClassNames.range_middle),
        range_end: cn("rounded-r-lg bg-red-100", defaultClassNames.range_end),
        today: cn(
          "bg-red-50 text-red-700 rounded-lg ring-2 ring-red-200 font-semibold data-[selected=true]:bg-red-500 data-[selected=true]:text-white data-[selected=true]:ring-red-300",
          defaultClassNames.today,
        ),
        outside: cn("text-gray-400 aria-selected:text-gray-400", defaultClassNames.outside),
        disabled: cn("text-gray-300 opacity-50", defaultClassNames.disabled),
        hidden: cn("invisible", defaultClassNames.hidden),
        ...classNames,
      }}
      components={{
        Root: ({ className, rootRef, ...props }) => {
          return <div data-slot="calendar" ref={rootRef} className={cn(className)} {...props} />
        },
        Chevron: ({ className, orientation, ...props }) => {
          if (orientation === "left") {
            return <ChevronLeftIcon className={cn("size-5", className)} {...props} />
          }

          if (orientation === "right") {
            return <ChevronRightIcon className={cn("size-5", className)} {...props} />
          }

          return <ChevronDownIcon className={cn("size-4", className)} {...props} />
        },
        DayButton: CalendarDayButton,
        WeekNumber: ({ children, ...props }) => {
          return (
            <td {...props}>
              <div className="flex size-(--cell-size) items-center justify-center text-center">{children}</div>
            </td>
          )
        },
        ...components,
      }}
      {...props}
    />
  )
}

function CalendarDayButton({ className, day, modifiers, ...props }: React.ComponentProps<typeof DayButton>) {
  const defaultClassNames = getDefaultClassNames()

  const ref = React.useRef<HTMLButtonElement>(null)
  React.useEffect(() => {
    if (modifiers.focused) ref.current?.focus()
  }, [modifiers.focused])

  return (
    <Button
      ref={ref}
      variant="ghost"
      size="icon"
      data-day={day.date.toLocaleDateString()}
      data-selected-single={
        modifiers.selected && !modifiers.range_start && !modifiers.range_end && !modifiers.range_middle
      }
      data-range-start={modifiers.range_start}
      data-range-end={modifiers.range_end}
      data-range-middle={modifiers.range_middle}
      className={cn(
        "data-[selected-single=true]:bg-red-500 data-[selected-single=true]:text-white data-[selected-single=true]:font-semibold data-[selected-single=true]:shadow-md",
        "data-[range-middle=true]:bg-red-100 data-[range-middle=true]:text-red-700",
        "data-[range-start=true]:bg-red-500 data-[range-start=true]:text-white data-[range-start=true]:font-semibold",
        "data-[range-end=true]:bg-red-500 data-[range-end=true]:text-white data-[range-end=true]:font-semibold",
        "hover:bg-red-50 hover:text-red-600 hover:scale-105 hover:shadow-sm text-black",
        "group-data-[focused=true]/day:border-red-500 group-data-[focused=true]/day:ring-red-500/30",
        "flex aspect-square size-auto w-full min-w-(--cell-size) min-h-(--cell-size) flex-col gap-1 leading-none font-medium",
        "group-data-[focused=true]/day:relative group-data-[focused=true]/day:z-10 group-data-[focused=true]/day:ring-2",
        "data-[range-end=true]:rounded-lg data-[range-middle=true]:rounded-none data-[range-start=true]:rounded-lg",
        "transition-all duration-200 ease-in-out rounded-lg",
        "[&>span]:text-xs [&>span]:opacity-70",
        defaultClassNames.day,
        className,
      )}
      {...props}
    />
  )
}

export { Calendar, CalendarDayButton }
