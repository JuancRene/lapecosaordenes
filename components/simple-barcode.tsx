"use client"

import { useEffect, useRef, useState } from "react"

interface SimpleBarcodeProps {
  value: string
  width?: number
  height?: number
}

export function SimpleBarcode({ value, width = 200, height = 60 }: SimpleBarcodeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [rendered, setRendered] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) {
      return
    }

    const ctx = canvas.getContext("2d")
    if (!ctx) {
      return
    }

    // Clear canvas with white background
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(0, 0, width, height)

    // Simple barcode pattern - each digit gets a unique pattern
    const patterns: { [key: string]: string } = {
      "0": "101010111",
      "1": "111010101",
      "2": "101110101",
      "3": "111011101",
      "4": "101011101",
      "5": "111010111",
      "6": "101110111",
      "7": "101010011",
      "8": "111010011",
      "9": "101110011",
    }

    // Start and end markers
    const startPattern = "11011010"
    const endPattern = "11010110"

    // Build the full pattern
    let fullPattern = startPattern
    for (const char of value) {
      fullPattern += patterns[char] || patterns["0"]
    }
    fullPattern += endPattern

    // Calculate bar width
    const barWidth = width / fullPattern.length

    // Draw the barcode
    ctx.fillStyle = "#000000"
    let x = 0
    for (const bit of fullPattern) {
      if (bit === "1") {
        ctx.fillRect(x, 0, barWidth, height)
      }
      x += barWidth
    }

    setRendered(true)
  }, [value, width, height])

  return (
    <div className="flex flex-col items-center space-y-2 bg-white p-2">
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        className="border-2 border-black bg-white"
        style={{
          imageRendering: "pixelated",
          display: "block",
          maxWidth: "100%",
        }}
      />
      <p className="text-sm font-mono font-bold">
        #{value} {rendered && "✓"}
      </p>
    </div>
  )
}
