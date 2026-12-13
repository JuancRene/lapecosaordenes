"use client"

import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart"
import { formatDisplayDate, formatMoney } from "@/lib/stats-format"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

const dayConfig = {
  manana: { label: "Mañana", color: "#9f1239" },
  tarde: { label: "Tarde", color: "#b45309" },
} satisfies ChartConfig

const hourConfig = {
  pedidos: { label: "Pedidos", color: "#9f1239" },
} satisfies ChartConfig

const productConfig = {
  ventas: { label: "Ventas", color: "#9f1239" },
} satisfies ChartConfig

type DayPoint = {
  fecha: string
  manana: number
  tarde: number
}

export function SalesByDayChart({ days }: { days: DayPoint[] }) {
  const width = Math.max(640, days.length * 36)
  return (
    <div className="overflow-x-auto">
      <div style={{ minWidth: width }}>
        <ChartContainer config={dayConfig} className="aspect-auto h-64 w-full">
          <BarChart data={days} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="fecha" tickFormatter={(value) => formatDisplayDate(String(value)).slice(0, 5)} tick={{ fontSize: 11 }} interval={days.length > 14 ? Math.ceil(days.length / 8) : 0} />
            <YAxis width={48} tickFormatter={(value) => compactMoney(Number(value))} tick={{ fontSize: 11 }} />
            <ChartTooltip
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null
                return (
                  <div className="rounded-md border bg-background px-3 py-2 text-xs shadow-sm">
                    <p className="mb-1 font-medium">{formatDisplayDate(String(label))}</p>
                    {payload.map((item) => (
                      <p key={String(item.dataKey)}>
                        {item.dataKey === "manana" ? "Mañana" : "Tarde"}: {formatMoney(Number(item.value) || 0)}
                      </p>
                    ))}
                  </div>
                )
              }}
            />
            <Bar dataKey="manana" fill="var(--color-manana)" stackId="dia" radius={[0, 0, 0, 0]} />
            <Bar dataKey="tarde" fill="var(--color-tarde)" stackId="dia" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ChartContainer>
      </div>
    </div>
  )
}

export function HoursChart({ hours }: { hours: Array<{ hora: number; pedidos: number }> }) {
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[520px]">
        <ChartContainer config={hourConfig} className="aspect-auto h-56 w-full">
          <BarChart data={hours} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="hora" tickFormatter={(value) => `${value}h`} tick={{ fontSize: 11 }} />
            <YAxis width={32} allowDecimals={false} tick={{ fontSize: 11 }} />
            <ChartTooltip
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null
                return (
                  <div className="rounded-md border bg-background px-3 py-2 text-xs shadow-sm">
                    <p className="font-medium">{label}:00</p>
                    <p>{payload[0]?.value} pedidos</p>
                  </div>
                )
              }}
            />
            <Bar dataKey="pedidos" fill="var(--color-pedidos)" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ChartContainer>
      </div>
    </div>
  )
}

export function ProductRevenueChart({ products }: { products: Array<{ nombre: string; ventas: number }> }) {
  const data = products.map((product) => ({
    nombre: product.nombre.length > 22 ? `${product.nombre.slice(0, 21)}…` : product.nombre,
    ventas: product.ventas,
  }))
  return (
    <ChartContainer config={productConfig} className="aspect-auto h-72 w-full">
      <BarChart data={data} layout="vertical" margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid horizontal={false} />
        <XAxis type="number" tickFormatter={(value) => compactMoney(Number(value))} tick={{ fontSize: 11 }} />
        <YAxis type="category" dataKey="nombre" width={108} tick={{ fontSize: 11 }} />
        <ChartTooltip
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null
            const row = payload[0]
            return (
              <div className="rounded-md border bg-background px-3 py-2 text-xs shadow-sm">
                <p className="font-medium">{String(row?.payload?.nombre ?? "")}</p>
                <p>{formatMoney(Number(row?.value) || 0)}</p>
              </div>
            )
          }}
        />
        <Bar dataKey="ventas" fill="var(--color-ventas)" radius={[0, 3, 3, 0]} />
      </BarChart>
    </ChartContainer>
  )
}

function compactMoney(value: number): string {
  return new Intl.NumberFormat("es-AR", { notation: "compact", maximumFractionDigits: 1 }).format(value)
}
