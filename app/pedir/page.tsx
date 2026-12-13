import type { Metadata } from "next"
import { OnlineMenu } from "@/components/online-menu"

export const metadata: Metadata = {
  title: "Pedir | La Pecosa",
  description: "Hacé tu pedido online para retirar o recibir en casa.",
}

export default function PedirPage() {
  return <OnlineMenu />
}
