"use client"

import { useRef, useState, useEffect, type ReactNode } from "react"
import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"

interface ScrollableContainerProps {
  children: ReactNode
  className?: string
  direction?: "vertical" | "horizontal"
  showArrows?: boolean
  arrowSize?: "sm" | "md" | "lg"
}

export function ScrollableContainer({
  children,
  className = "",
  direction = "vertical",
  showArrows = true,
  arrowSize = "lg",
}: ScrollableContainerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [canScrollStart, setCanScrollStart] = useState(false)
  const [canScrollEnd, setCanScrollEnd] = useState(false)

  const checkScroll = () => {
    if (!containerRef.current) return

    const { scrollTop, scrollHeight, clientHeight, scrollLeft, scrollWidth, clientWidth } = containerRef.current

    if (direction === "vertical") {
      setCanScrollStart(scrollTop > 10)
      setCanScrollEnd(scrollTop < scrollHeight - clientHeight - 10)
    } else {
      setCanScrollStart(scrollLeft > 10)
      setCanScrollEnd(scrollLeft < scrollWidth - clientWidth - 10)
    }
  }

  useEffect(() => {
    checkScroll()
    const container = containerRef.current
    if (container) {
      container.addEventListener("scroll", checkScroll)
      window.addEventListener("resize", checkScroll)
      return () => {
        container.removeEventListener("scroll", checkScroll)
        window.removeEventListener("resize", checkScroll)
      }
    }
  }, [direction])

  const scroll = (direction: "start" | "end") => {
    if (!containerRef.current) return

    const scrollAmount = 200
    const isVertical = direction === "vertical"

    if (direction === "start") {
      containerRef.current.scrollBy({
        top: isVertical ? -scrollAmount : 0,
        left: isVertical ? 0 : -scrollAmount,
        behavior: "smooth",
      })
    } else {
      containerRef.current.scrollBy({
        top: isVertical ? scrollAmount : 0,
        left: isVertical ? 0 : scrollAmount,
        behavior: "smooth",
      })
    }
  }

  const arrowSizeClass = {
    sm: "h-10 w-10",
    md: "h-12 w-12",
    lg: "h-14 w-14",
  }[arrowSize]

  const iconSizeClass = {
    sm: "h-5 w-5",
    md: "h-6 w-6",
    lg: "h-8 w-8",
  }[arrowSize]

  return (
    <div className="relative">
      {showArrows && canScrollStart && (
        <Button
          onClick={() => scroll("start")}
          className={`absolute z-10 ${arrowSizeClass} rounded-full bg-red-600 hover:bg-red-700 text-white shadow-lg ${
            direction === "vertical" ? "top-2 right-2" : "left-2 top-1/2 -translate-y-1/2"
          }`}
          size="icon"
        >
          {direction === "vertical" ? (
            <ChevronUp className={iconSizeClass} />
          ) : (
            <ChevronLeft className={iconSizeClass} />
          )}
        </Button>
      )}

      <div
        ref={containerRef}
        className={`${direction === "vertical" ? "overflow-y-auto" : "overflow-x-auto"} custom-scrollbar ${className}`}
        onScroll={checkScroll}
      >
        {children}
      </div>

      {showArrows && canScrollEnd && (
        <Button
          onClick={() => scroll("end")}
          className={`absolute z-10 ${arrowSizeClass} rounded-full bg-red-600 hover:bg-red-700 text-white shadow-lg ${
            direction === "vertical" ? "bottom-2 right-2" : "right-2 top-1/2 -translate-y-1/2"
          }`}
          size="icon"
        >
          {direction === "vertical" ? (
            <ChevronDown className={iconSizeClass} />
          ) : (
            <ChevronRight className={iconSizeClass} />
          )}
        </Button>
      )}
    </div>
  )
}
