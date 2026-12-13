import { spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto"
import { createReadStream, createWriteStream } from "node:fs"
import { appendFile, chmod, open, rename, stat, unlink } from "node:fs/promises"
import { pipeline } from "node:stream/promises"

// Formato del archivo. No cambiar sin subir el magic (LPCBKP2, etc.):
// LPCBKP1\0 | salt 16 | iv 12 | ciphertext AES-256-GCM | tag 16
// Clave: scrypt(passphrase, salt, N=16384, r=8, p=1, 32 bytes)
export const MAGIC = Buffer.from("LPCBKP1\0", "utf8")
export const SALT_LEN = 16
export const IV_LEN = 12
export const TAG_LEN = 16
export const HEADER_LEN = MAGIC.length + SALT_LEN + IV_LEN
const SCRYPT_N = 16384

const MIN_SECRET_LENGTH = 4

export function assertMagic() {
  if (MAGIC.length !== 8) throw new Error("El magic del backup tiene que ocupar 8 bytes.")
}

export function normalizeSecret(value) {
  return typeof value === "string" ? value.trim() : ""
}

export function requirePassphrase(value) {
  const passphrase = normalizeSecret(value)
  if (passphrase.length < 16) {
    throw new Error(
      "BACKUP_PASSPHRASE tiene que tener al menos 16 caracteres. Generala con: openssl rand -base64 32",
    )
  }
  return passphrase
}

export function assertPrivateRepoAllowed(env = process.env) {
  const onActions = env.GITHUB_ACTIONS === "true"
  const flag = env.BACKUP_ENFORCE_PRIVATE
  if (onActions) {
    if (flag !== "true") {
      throw new Error(
        "El repositorio no es privado. No se hace el backup para no dejar datos de clientes al alcance de cualquiera.",
      )
    }
    return
  }
  if (flag != null && flag !== "" && flag !== "true") {
    throw new Error(
      "El repositorio no es privado. No se hace el backup para no dejar datos de clientes al alcance de cualquiera.",
    )
  }
}

export function maskSecrets(values, env = process.env) {
  if (env.GITHUB_ACTIONS !== "true") return
  const seen = new Set()
  for (const value of values) {
    if (typeof value !== "string") continue
    const oneLine = value.replace(/[\r\n]/g, "")
    if (oneLine.length < MIN_SECRET_LENGTH || seen.has(oneLine)) continue
    seen.add(oneLine)
    process.stdout.write(`::add-mask::${oneLine}\n`)
  }
}

function stripMatchingQuotes(value) {
  const trimmed = normalizeSecret(value)
  if (trimmed.length >= 2 && (trimmed[0] === '"' || trimmed[0] === "'") && trimmed.at(-1) === trimmed[0]) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

export function parseDatabaseUrl(raw) {
  const trimmed = stripMatchingQuotes(raw)
  if (!trimmed) throw new Error("Falta DATABASE_URL.")

  let url
  try {
    url = new URL(trimmed)
  } catch {
    throw new Error("DATABASE_URL no es una URL válida. Pegá la connection string tal cual la muestra Neon.")
  }

  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    throw new Error("DATABASE_URL tiene que ser una URL de Postgres (postgresql://).")
  }

  let user
  let password
  try {
    user = decodeURIComponent(url.username)
    password = decodeURIComponent(url.password)
  } catch {
    throw new Error("El usuario o la contraseña de DATABASE_URL están mal escapados. Pegá la URI tal cual la muestra Neon.")
  }
  if (!user || !password) {
    throw new Error("DATABASE_URL tiene que incluir usuario y contraseña.")
  }

  let host = url.hostname
  let rewrotePooler = false
  if (host.toLowerCase().endsWith(".neon.tech") && host.toLowerCase().includes("-pooler.")) {
    host = host.replace(/-pooler\./i, ".")
    rewrotePooler = true
  }

  let database
  try {
    database = decodeURIComponent(url.pathname.replace(/^\//, ""))
  } catch {
    throw new Error("El nombre de la base en DATABASE_URL está mal escapado.")
  }
  if (!database) throw new Error("DATABASE_URL no trae el nombre de la base.")

  const sslmode =
    url.searchParams.get("sslmode") || (host.toLowerCase().endsWith(".neon.tech") ? "require" : undefined)

  return {
    host,
    port: url.port || "5432",
    user,
    password,
    database,
    sslmode,
    channelBinding: url.searchParams.get("channel_binding") || undefined,
    options: url.searchParams.get("options") || undefined,
    rewrotePooler,
  }
}

export function libpqEnv(parsed, baseEnv = process.env) {
  const env = { ...baseEnv }
  delete env.DATABASE_URL
  delete env.BACKUP_PASSPHRASE
  delete env.BACKUP_ENFORCE_PRIVATE

  env.PGHOST = parsed.host
  env.PGPORT = parsed.port
  env.PGUSER = parsed.user
  env.PGPASSWORD = parsed.password
  env.PGDATABASE = parsed.database
  env.PGAPPNAME = "lapecosa-backup"
  env.PGCONNECT_TIMEOUT = "30"

  if (parsed.sslmode) env.PGSSLMODE = parsed.sslmode
  else delete env.PGSSLMODE

  if (parsed.channelBinding) env.PGCHANNELBINDING = parsed.channelBinding
  else delete env.PGCHANNELBINDING

  if (parsed.options) env.PGOPTIONS = parsed.options
  else delete env.PGOPTIONS

  return env
}

export function withDatabase(parsed, database) {
  return { ...parsed, database }
}

export function redact(text, secrets) {
  let out = String(text ?? "")
  const values = [...secrets]
    .filter((secret) => typeof secret === "string" && secret.length >= MIN_SECRET_LENGTH)
    .sort((a, b) => b.length - a.length)

  for (const secret of values) {
    out = out.split(secret).join("***")
  }

  out = out.replace(/postgres(?:ql)?:\/\/[^\s'"<>]+/gi, "***")
  out = out.replace(/\bpassword=[^\s'"<>]+/gi, "password=***")
  return out
}

function keyFrom(passphrase, salt) {
  return scryptSync(passphrase, salt, 32, { N: SCRYPT_N, r: 8, p: 1 })
}

export async function encryptFile(plainPath, encPath, passphrase) {
  const plainStat = await stat(plainPath)
  if (plainStat.size === 0) throw new Error("El dump salió vacío. No se cifra ni se guarda.")

  const salt = randomBytes(SALT_LEN)
  const iv = randomBytes(IV_LEN)
  const cipher = createCipheriv("aes-256-gcm", keyFrom(passphrase, salt), iv)
  const partial = `${encPath}.partial`
  const out = createWriteStream(partial, { mode: 0o600 })
  out.write(Buffer.concat([MAGIC, salt, iv]))

  try {
    await pipeline(createReadStream(plainPath), cipher, out)
    await appendFile(partial, cipher.getAuthTag())
    await rename(partial, encPath)
    await chmod(encPath, 0o600)
  } catch (error) {
    await unlink(partial).catch(() => {})
    throw error
  }
}

export async function decryptFile(encPath, plainPath, passphrase) {
  const info = await stat(encPath)
  if (info.size < HEADER_LEN + TAG_LEN) {
    throw new Error("El archivo de backup está incompleto o no es de este sistema.")
  }

  const fh = await open(encPath, "r")
  let header
  let tag
  try {
    header = Buffer.alloc(HEADER_LEN)
    tag = Buffer.alloc(TAG_LEN)
    const head = await fh.read(header, 0, HEADER_LEN, 0)
    const tail = await fh.read(tag, 0, TAG_LEN, info.size - TAG_LEN)
    if (head.bytesRead !== HEADER_LEN || tail.bytesRead !== TAG_LEN) {
      throw new Error("No se pudo leer el archivo de backup.")
    }
  } finally {
    await fh.close()
  }

  if (!header.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error("El archivo no tiene el formato de backup de La Pecosa.")
  }

  const salt = header.subarray(MAGIC.length, MAGIC.length + SALT_LEN)
  const iv = header.subarray(MAGIC.length + SALT_LEN, HEADER_LEN)
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(passphrase, salt), iv)
  decipher.setAuthTag(tag)

  try {
    await pipeline(
      createReadStream(encPath, { start: HEADER_LEN, end: info.size - TAG_LEN - 1 }),
      decipher,
      createWriteStream(plainPath, { mode: 0o600 }),
    )
    await chmod(plainPath, 0o600)
  } catch (error) {
    await unlink(plainPath).catch(() => {})
    const message = error instanceof Error ? error.message : ""
    if (message.includes("authenticate") || error?.code === "ERR_OSSL_BAD_DECRYPT") {
      throw new Error(
        "La frase secreta no abre este backup. Revisá BACKUP_PASSPHRASE (sin comillas, la misma con la que se cifró).",
      )
    }
    throw error
  }
}

export async function sha256File(path) {
  const hash = createHash("sha256")
  await pipeline(createReadStream(path), hash)
  return hash.digest("hex")
}

export function pgBin(name) {
  const preferred = `/usr/lib/postgresql/19/bin/${name}`
  if (existsSync(preferred)) return preferred
  return name
}

export function runCommand(bin, args, env, secrets, { input } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      env,
      stdio: [input ? "pipe" : "ignore", "pipe", "pipe"],
      signal: AbortSignal.timeout(15 * 60 * 1000),
    })

    let stderr = ""
    let stdout = ""
    child.stderr.on("data", (chunk) => {
      if (stderr.length < 8000) stderr += chunk.toString()
    })
    child.stdout.on("data", (chunk) => {
      if (stdout.length < 200000) stdout += chunk.toString()
    })

    if (input) {
      child.stdin.end(input)
    }

    child.on("error", (error) => {
      if (error.code === "ENOENT") {
        reject(new Error(`No encuentro ${bin}. Instalá el cliente de PostgreSQL 19 y Node 20 o más nuevo.`))
        return
      }
      reject(new Error(redact(error.message, secrets)))
    })

    child.on("close", (code) => {
      const safeErr = redact(stderr, secrets)
      const safeOut = redact(stdout, secrets)
      if (code !== 0) {
        reject(new Error(`${bin} salió con código ${code ?? "desconocido"}.\n${safeErr || safeOut}`.trim()))
        return
      }
      resolve({ stdout: safeOut, stderr: safeErr })
    })
  })
}
