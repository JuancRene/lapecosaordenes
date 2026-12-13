#!/usr/bin/env node
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
  decryptFile,
  libpqEnv,
  maskSecrets,
  parseDatabaseUrl,
  pgBin,
  redact,
  requirePassphrase,
  runCommand,
  sha256File,
} from "./lib.mjs"

function parseArgs(argv) {
  let file
  let confirm = false
  const args = argv.slice(2)
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--file") {
      file = args[++i]
      if (!file) break
    } else if (args[i] === "--confirm") {
      confirm = true
    } else {
      return { error: true }
    }
  }
  if (!file) return { error: true }
  return { file, confirm }
}

async function main() {
  const args = parseArgs(process.argv)
  if (args.error) {
    console.error("Uso: node scripts/db-backup/restore.mjs --file archivo.dump.enc --confirm")
    process.exit(1)
  }

  const databaseUrl = process.env.DATABASE_URL
  const passphrase = requirePassphrase(process.env.BACKUP_PASSPHRASE)
  maskSecrets([databaseUrl, passphrase])
  const parsed = parseDatabaseUrl(databaseUrl)
  maskSecrets([parsed.password, encodeURIComponent(parsed.password)])

  const destino = `Destino: host=${parsed.host} base=${parsed.database}`
  console.log(destino)
  if (parsed.rewrotePooler) {
    console.log("La URL tenía -pooler. La restauración usa la conexión directa.")
  }

  if (!args.confirm) {
    console.error("Esto borra los objetos de esa base y los reemplaza con el backup.")
    console.error("Si es la base correcta, volvé a correr el comando con --confirm.")
    console.error("Para probar, usá un branch de Neon, no producción.")
    process.exit(2)
  }

  const metaPath = `${args.file}.json`
  try {
    const meta = JSON.parse(await readFile(metaPath, "utf8"))
    if (meta?.sha256) {
      const actual = await sha256File(args.file)
      if (actual !== meta.sha256) {
        throw new Error("El SHA-256 del archivo no coincide con el .json. El backup está corrupto o incompleto.")
      }
      console.log("SHA-256 verificado.")
    }
  } catch (error) {
    if (error && error.code === "ENOENT") {
      console.log("No hay .json al lado del archivo. Sigo sin verificar el SHA-256.")
    } else {
      throw error
    }
  }

  const work = await mkdtemp(join(tmpdir(), "lapecosa-restore-"))
  const plain = join(work, "restore.custom")
  const secrets = [databaseUrl, passphrase, parsed.password]

  try {
    await decryptFile(args.file, plain, passphrase)
    const env = libpqEnv(parsed)
    await runCommand(
      pgBin("pg_restore"),
      [
        "--dbname",
        parsed.database,
        "--clean",
        "--if-exists",
        "--no-owner",
        "--no-acl",
        "--exit-on-error",
        "--single-transaction",
        "--no-password",
        plain,
      ],
      env,
      secrets,
    )
    console.log("Restauración terminada.")
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "Falló la restauración."
  console.error(redact(message, [process.env.DATABASE_URL, process.env.BACKUP_PASSPHRASE].filter(Boolean)))
  process.exit(1)
})
