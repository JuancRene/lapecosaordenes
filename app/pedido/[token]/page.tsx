import type { Metadata } from "next"
import { OnlineStatus } from "@/components/online-status"

export const metadata: Metadata = {
  title: "Tu pedido | La Pecosa",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
}

export default async function PedidoStatusPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return <OnlineStatus token={token} />
}
