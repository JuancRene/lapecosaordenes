#!/usr/bin/env node
import { appendFile, chmod, mkdir, mkdtemp, open, rm, stat, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

import {
  MAGIC,
  assertPrivateRepoAllowed,
  encryptFile,
  libpqEnv,
  maskSecrets,
  parseDatabaseUrl,
  pgBin,
  redact,
  requirePassphrase,
  runCommand,
  sha256File,
} from "./lib.mjs"

function usage() {
  console.error("Uso: node scripts/db-backup/backup.mjs --out archivo.dump.enc")
}

function outputPath(argv) {
  const args = argv.slice(2)
  let out
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--out") {
      out = args[++i]
      if (!out) {
        usage()
        process.exit(1)
      }
    } else {
      usage()
      process.exit(1)
    }
  }
  if (out) return out
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")
  return join("backups", `lapecosa-${stamp}.dump.enc`)
}

async function assertEncrypted(encPath) {
  const fh = await open(encPath, "r")
  try {
    const head = Buffer.alloc(MAGIC.length)
    const read = await fh.read(head, 0, head.length, 0)
    if (read.bytesRead !== head.length || !head.equals(MAGIC)) {
      throw new Error("El archivo cifrado no tiene el encabezado esperado. No lo subas.")
    }
  } finally {
    await fh.close()
  }
}

async function main() {
  const out = outputPath(process.argv)
  const databaseUrl = process.env.DATABASE_URL
  const passphrase = requirePassphrase(process.env.BACKUP_PASSPHRASE)
  assertPrivateRepoAllowed()
  maskSecrets([databaseUrl, passphrase])

  const parsed = parseDatabaseUrl(databaseUrl)
  maskSecrets([parsed.password, encodeURIComponent(parsed.password)])

  await mkdir(dirname(out), { recursive: true })
  const work = await mkdtemp(join(tmpdir(), "lapecosa-backup-"))
  const plain = join(work, "dump.custom")
  const secrets = [databaseUrl, passphrase, parsed.password]

  try {
    const env = libpqEnv(parsed)
    const version = await runCommand(pgBin("pg_dump"), ["--version"], env, secrets)
    await runCommand(
      pgBin("pg_dump"),
      ["--format=custom", "--no-owner", "--no-acl", "--no-password", "--exclude-schema=neon_auth", "--file", plain],
      env,
      secrets,
    )
    await encryptFile(plain, out, passphrase)
    await assertEncrypted(out)

    const size = (await stat(out)).size
    const sha256 = await sha256File(out)
    const meta = {
      createdAt: new Date().toISOString(),
      bytes: size,
      sha256,
      dumpFormat: "pg_dump custom (-Fc)",
      encryption: "AES-256-GCM con scrypt (N=16384, r=8, p=1)",
      pgDump: version.stdout.trim(),
      poolerRewritten: parsed.rewrotePooler,
    }
    const metaPath = `${out}.json`
    await writeFile(metaPath, `${JSON.stringify(meta, null, 2)}\n`, { mode: 0o600 })
    await chmod(metaPath, 0o600)

    const lines = [
      "Backup cifrado listo.",
      `Archivo: ${out}`,
      `Tamaño: ${size} bytes`,
      `SHA-256: ${sha256}`,
      parsed.rewrotePooler
        ? "La URL tenía -pooler. Usé la conexión directa para el dump."
        : "Conexión directa.",
    ]
    const summary = redact(lines.join("\n"), secrets)
    console.log(summary)

    if (process.env.GITHUB_STEP_SUMMARY) {
      await appendFile(
        process.env.GITHUB_STEP_SUMMARY,
        ["### Backup cifrado", "", `- Tamaño: ${size} bytes`, `- SHA-256: \`${sha256}\``, ""].join("\n"),
      )
    }
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "Falló el backup."
  console.error(redact(message, [process.env.DATABASE_URL, process.env.BACKUP_PASSPHRASE].filter(Boolean)))
  process.exit(1)
})
