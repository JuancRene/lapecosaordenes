import { existsSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

export async function resolve(specifier, context, nextResolve) {
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && !/\.[a-z]+$/i.test(specifier)) {
    const parent = context.parentURL ? fileURLToPath(context.parentURL) : process.cwd()
    const candidate = join(dirname(parent), `${specifier}.ts`)
    if (existsSync(candidate)) return nextResolve(`${specifier}.ts`, context)
  }
  return nextResolve(specifier, context)
}
