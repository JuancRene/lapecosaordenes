const MUTE_KEY = "cocina-sonido"

let context: AudioContext | null = null
let lastPlayedAt = 0

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  if (!context || context.state === "closed") context = new Ctx()
  return context
}

/** Hay que llamarlo desde el click. El navegador bloquea el audio hasta ese gesto. */
export function primeKitchenSound(): Promise<boolean> {
  const ctx = getAudioContext()
  if (!ctx) return Promise.resolve(false)

  try {
    const buffer = ctx.createBuffer(1, 1, 22050)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(ctx.destination)
    source.start(0)
  } catch {
    return Promise.resolve(false)
  }

  if (ctx.state === "running") return Promise.resolve(true)
  return ctx
    .resume()
    .then(() => ctx.state === "running")
    .catch(() => false)
}

function tone(ctx: AudioContext, frequency: number, start: number, duration: number, peak: number) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = "triangle"
  osc.frequency.setValueAtTime(frequency, start)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(start)
  osc.stop(start + duration + 0.02)
}

/** Dos beeps y una nota más alta. Una sola vez si entran varios pedidos juntos. */
export function playNewOrderChime() {
  const ctx = context
  if (!ctx || ctx.state !== "running") return
  const nowMs = Date.now()
  if (nowMs - lastPlayedAt < 1500) return
  lastPlayedAt = nowMs

  const start = ctx.currentTime + 0.01
  tone(ctx, 784, start, 0.16, 0.45)
  tone(ctx, 784, start + 0.22, 0.16, 0.45)
  tone(ctx, 1046, start + 0.44, 0.32, 0.4)
}

export function readKitchenMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === "off"
  } catch {
    return false
  }
}

export function writeKitchenMuted(muted: boolean) {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "off" : "on")
  } catch {
    // Modo privado: el silencio dura hasta que se cierre la pestaña.
  }
}
