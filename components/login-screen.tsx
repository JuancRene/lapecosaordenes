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
  onAdminAccess: () => void
}

export function LoginScreen({ onLogin, onAdminAccess }: LoginScreenProps) {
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
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      {/* Admin button in top right */}

      <div className="w-full max-w-lg space-y-10">
        {/* Logo and title */}
        <div className="text-center space-y-6">
          <div className="flex justify-center">
            
          </div>
          <div>
            <h1 className="text-4xl font-bold text-foreground">{"La pecosa"}</h1>
            
          </div>
        </div>

        {/* PIN Input Card */}
        <Card className="border-2 leading-6">
          <CardHeader className="text-center pb-6">
            <CardTitle className="text-2xl">Ingrese su PIN</CardTitle>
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
  )
}
