"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { ChefHat, Trash2 } from "@/components/ui/simple-icons"
import { useToast } from "@/hooks/use-toast"
import { PIN_LENGTH } from "@/lib/pin"

interface LoginScreenProps {
  onLogin: (employee: any) => void
}

export function LoginScreen({ onLogin }: LoginScreenProps) {
  const [pin, setPin] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const { toast } = useToast()

  const handleNumberClick = (number: string) => {
    if (pin.length < PIN_LENGTH) {
      setPin(pin + number)
    }
  }

  const handleClear = () => {
    setPin("")
  }

  const handleLogin = async () => {
    if (pin.length !== PIN_LENGTH) {
      toast({
        title: "PIN incompleto",
        description: `Por favor ingrese un PIN de ${PIN_LENGTH} dígitos`,
        variant: "destructive",
      })
      return
    }

    setIsLoading(true)
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ pin }),
      })
      const data = await response.json().catch(() => ({}))

      if (response.ok && data.employee) {
        const employee = data.employee

        if (employee.rol === "cocina") {
          window.location.href = "/cocina"
          return
        }

        if (employee.rol === "administrador") {
          window.location.href = "/admin"
          return
        }

        onLogin(employee)
      } else {
        toast({
          title: response.status === 429 ? "Demasiados intentos" : response.status >= 500 ? "Error del servidor" : "PIN incorrecto",
          description: data.error || "El PIN ingresado no es válido",
          variant: "destructive",
        })
        setPin("")
      }
    } catch (error) {
      console.error("Login error:", error)
      toast({
        title: "Error",
        description: "Error al verificar el PIN",
        variant: "destructive",
      })
      setPin("")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="hidden flex-col justify-between bg-red-600 p-12 text-white lg:flex xl:p-16">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-white/75">Rotisería</p>
          <h1 className="mt-6 text-6xl font-bold tracking-tight xl:text-7xl">La Pecosa</h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-white/90">
            Tomá el pedido en el mostrador, mirá qué hay que preparar y cerrá el día desde esta pantalla.
          </p>
        </div>
        <p className="text-sm text-white/75">Retiros: 23, 24, 30 y 31 de diciembre.</p>
      </aside>
      <div className="flex items-center justify-center bg-gradient-to-b from-red-50 to-background p-6">
      <div className="w-full max-w-lg space-y-8">
        <div className="space-y-3 text-center lg:hidden">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-600 text-2xl font-bold text-white shadow-lg">
            LP
          </div>
          <h1 className="text-4xl font-bold tracking-tight text-foreground">La Pecosa</h1>
          <p className="text-sm text-muted-foreground">Rotisería. Entrá con tu PIN para tomar pedidos.</p>
        </div>
        <div className="hidden text-center lg:block">
          <h2 className="text-3xl font-bold tracking-tight">Ingresá tu PIN</h2>
          <p className="mt-1 text-sm text-muted-foreground">Cuatro dígitos, como en el mostrador.</p>
        </div>

        <Card className="border bg-card shadow-md">
          <CardHeader className="pb-2 text-center lg:hidden">
            <CardTitle className="text-2xl">Ingresá tu PIN</CardTitle>
          </CardHeader>
          <CardContent className="space-y-8">
            {/* PIN Display */}
            <div className="flex justify-center">
              <Input
                type="password"
                value={pin}
                readOnly
                className="text-center text-3xl font-mono w-40 h-20 text-2xl tracking-widest text-destructive border-destructive"
                placeholder={"•".repeat(PIN_LENGTH)}
              />
            </div>

            {/* Number Pad */}
            <div className="grid grid-cols-3 gap-4">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((number) => (
                <Button
                  key={number}
                  variant="outline"
                  size="lg"
                  className="h-20 text-2xl font-semibold hover:bg-red-600 hover:text-white bg-transparent border-red-600 text-red-600 min-w-[80px]"
                  onClick={() => handleNumberClick(number.toString())}
                  disabled={isLoading}
                >
                  {number}
                </Button>
              ))}

              {/* Clear button */}
              <Button
                variant="outline"
                size="lg"
                className="h-20 text-2xl hover:bg-red-600 hover:text-white bg-transparent border-red-600 text-red-600 min-w-[80px]"
                onClick={handleClear}
                disabled={isLoading}
              >
                <Trash2 className="h-8 w-8" size={32} />
              </Button>

              {/* Zero button */}
              <Button
                variant="outline"
                size="lg"
                className="h-20 text-2xl font-semibold hover:bg-red-600 hover:text-white bg-transparent border-red-600 text-red-600 min-w-[80px]"
                onClick={() => handleNumberClick("0")}
                disabled={isLoading}
              >
                0
              </Button>

              {/* Login button */}
              <Button
                size="lg"
                className="h-20 text-xl font-semibold bg-red-600 hover:bg-red-700 text-white min-w-[80px]"
                onClick={handleLogin}
                disabled={isLoading || pin.length !== PIN_LENGTH}
              >
                {isLoading ? "..." : "Entrar"}
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="text-center">
          <a href="/pedir" className="text-base font-medium text-red-700 underline-offset-4 hover:underline">
            Hacer un pedido online
          </a>
        </div>
      </div>
      </div>
    </div>
  )
}
