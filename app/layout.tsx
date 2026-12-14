import type React from "react"
import type { Metadata } from "next"
import { Fraunces, JetBrains_Mono, Outfit } from "next/font/google"
import ClientLayout from "./client-layout"
import "./globals.css"

export const metadata: Metadata = {
  title: "La Pecosa",
  description: "Sistema de gestión de pedidos para rotisería",
  generator: "v0.app",
}

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
})

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
})

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="es" className={`${outfit.variable} ${fraunces.variable} ${jetbrainsMono.variable}`}>
      <body className="antialiased">
        <ClientLayout>{children}</ClientLayout>
      </body>
    </html>
  )
}
