"use client"

import { KitchenInterface } from "@/components/kitchen-interface"
import { useRouter } from "next/navigation"

export default function CocinaPage() {
  const router = useRouter()

  const handleBack = async () => {
    await fetch("/api/auth/logout", { method: "POST" })
    router.push("/")
  }

  return <KitchenInterface onBack={handleBack} />
}
