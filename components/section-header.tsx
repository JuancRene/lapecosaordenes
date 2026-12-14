"use client"

import type { ReactNode } from "react"
import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"

export function SectionHeader(props: {
  eyebrow?: string
  title: string
  description?: string
  onBack?: () => void
  actions?: ReactNode
}) {
  return (
    <header className="border-b bg-card">
      <div className="flex w-full items-center gap-4 px-4 py-4 sm:px-6">
        {props.onBack && (
          <Button type="button" variant="outline" className="h-11 shrink-0" onClick={props.onBack}>
            <ArrowLeft className="h-4 w-4" />
            Volver
          </Button>
        )}
        <div className="min-w-0 flex-1">
          {props.eyebrow && (
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">{props.eyebrow}</p>
          )}
          <h1 className="text-2xl font-bold tracking-tight text-foreground xl:text-3xl">{props.title}</h1>
          {props.description && <p className="mt-0.5 text-sm text-muted-foreground">{props.description}</p>}
        </div>
        {props.actions}
      </div>
    </header>
  )
}
