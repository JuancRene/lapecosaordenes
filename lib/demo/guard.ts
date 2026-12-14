/** Demo only exists outside production builds. Next inlines NODE_ENV, so a production bundle drops this branch. */
export function demoAllowed(nodeEnv: string | undefined, flag: string | undefined): boolean {
  return nodeEnv !== "production" && flag === "1"
}

export function assertDemoNotProduction(nodeEnv: string | undefined) {
  if (nodeEnv === "production") {
    throw new Error("El modo demo no se puede usar en una build de producción.")
  }
}
