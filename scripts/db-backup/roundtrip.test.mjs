#!/usr/bin/env node
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { chmod, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import {
  MAGIC,
  assertPrivateRepoAllowed,
  decryptFile,
  encryptFile,
  parseDatabaseUrl,
  redact,
  requirePassphrase,
  sha256File,
  withDatabase,
  libpqEnv,
  pgBin,
} from "./lib.mjs"

const root = fileURLToPath(new URL("../..", import.meta.url))
const backupScript = join(root, "scripts/db-backup/backup.mjs")
const restoreScript = join(root, "scripts/db-backup/restore.mjs")

const phone = "11-5555-0199"
const pin = "948271"
const customer = "Cliente Secreto"
const passphrase = process.env.BACKUP_PASSPHRASE || "frase-de-prueba-larga"

function runNode(script, args, env) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: root,
    encoding: "utf8",
    env,
    timeout: 120000,
  })
}

function childEnv(extra) {
  const env = { ...process.env, ...extra }
  delete env.GITHUB_STEP_SUMMARY
  if (!Object.prototype.hasOwnProperty.call(extra, "BACKUP_ENFORCE_PRIVATE")) {
    delete env.BACKUP_ENFORCE_PRIVATE
  }
  return env
}

function psql(parsed, sql) {
  const result = spawnSync(pgBin("psql"), ["-q", "-v", "ON_ERROR_STOP=1", "-tA"], {
    input: sql,
    encoding: "utf8",
    env: libpqEnv(parsed),
    timeout: 30000,
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(redact(`${result.stderr || ""}\n${result.stdout || ""}`, [parsed.password]))
  }
  return result.stdout.trim()
}

function assertLogsSafe(label, result, password) {
  const full = `${result.stdout || ""}\n${result.stderr || ""}`
  assert.equal(full.includes(phone), false, `${label}: el teléfono apareció en la salida`)
  assert.equal(full.includes(pin), false, `${label}: el PIN apareció en la salida`)
  assert.equal(full.includes(customer), false, `${label}: el nombre del cliente apareció en la salida`)
  const rest = full
    .split("\n")
    .filter((line) => !line.startsWith("::add-mask::"))
    .join("\n")
  assert.equal(rest.includes(password), false, `${label}: la contraseña apareció fuera de add-mask`)
  assert.equal(rest.includes(passphrase), false, `${label}: la frase secreta apareció fuera de add-mask`)
  assert.equal(rest.includes("postgres://"), false, `${label}: quedó una URL postgres://`)
  assert.equal(rest.includes("postgresql://"), false, `${label}: quedó una URL postgresql://`)
  return full
}

async function unitTests() {
  assert.equal(MAGIC.length, 8)
  assert.throws(() => requirePassphrase("corta"), /16 caracteres/)
  assert.throws(() => assertPrivateRepoAllowed({ BACKUP_ENFORCE_PRIVATE: "false" }), /no es privado/)
  assert.throws(() => assertPrivateRepoAllowed({ GITHUB_ACTIONS: "true" }), /no es privado/)
  assert.throws(
    () => assertPrivateRepoAllowed({ GITHUB_ACTIONS: "true", BACKUP_ENFORCE_PRIVATE: "false" }),
    /no es privado/,
  )
  assert.doesNotThrow(() => assertPrivateRepoAllowed({}))
  assert.doesNotThrow(() => assertPrivateRepoAllowed({ GITHUB_ACTIONS: "true", BACKUP_ENFORCE_PRIVATE: "true" }))

  const pooled = parseDatabaseUrl(
    "postgresql://neondb_owner:p%40ss%3Aword@ep-abc-pooler.sa-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require",
  )
  assert.equal(pooled.password, "p@ss:word")
  assert.equal(pooled.user, "neondb_owner")
  assert.equal(pooled.host, "ep-abc.sa-east-1.aws.neon.tech")
  assert.equal(pooled.database, "neondb")
  assert.equal(pooled.sslmode, "require")
  assert.equal(pooled.channelBinding, "require")
  assert.equal(pooled.rewrotePooler, true)

  const quoted = parseDatabaseUrl('"postgresql://user:password123456@ep-direct.neon.tech/app"')
  assert.equal(quoted.host, "ep-direct.neon.tech")
  assert.equal(quoted.sslmode, "require")
  assert.equal(quoted.rewrotePooler, false)

  const local = parseDatabaseUrl("postgres://backup:backup@127.0.0.1:5432/backup?sslmode=disable")
  assert.equal(local.host, "127.0.0.1")
  assert.equal(local.port, "5432")
  assert.equal(local.sslmode, "disable")
  assert.equal(local.rewrotePooler, false)

  try {
    parseDatabaseUrl("postgresql://user:super-secret-password@ep-a.neon.tech")
    assert.fail("tenía que rechazar la URL sin nombre de base")
  } catch (error) {
    assert.equal(error.message.includes("super-secret-password"), false)
  }

  const redacted = redact(
    "falló postgresql://user:p@ss:word@host/db y password=p@ss:word",
    ["p@ss:word", "frase-de-prueba-larga"],
  )
  assert.equal(redacted.includes("p@ss:word"), false)
  assert.equal(redacted.includes("postgresql://"), false)

  const dir = await mkdtemp(join(tmpdir(), "lapecosa-crypto-"))
  try {
    const plain = join(dir, "plain.txt")
    const enc = join(dir, "plain.txt.enc")
    const back = join(dir, "back.txt")
    await writeFile(plain, `pedido ${phone} pin ${pin} ${customer}\n`)
    await encryptFile(plain, enc, passphrase)
    const encBytes = await readFile(enc)
    assert.ok(encBytes.subarray(0, 8).equals(MAGIC))
    assert.equal(encBytes.includes(Buffer.from(phone)), false)
    assert.equal(encBytes.includes(Buffer.from(customer)), false)
    assert.equal((await import("node:fs")).statSync(enc).mode & 0o777, 0o600)
    await decryptFile(enc, back, passphrase)
    assert.equal(await readFile(back, "utf8"), await readFile(plain, "utf8"))

    const hash = await sha256File(enc)
    assert.equal(hash, (await import("node:crypto")).createHash("sha256").update(encBytes).digest("hex"))

    encBytes[40] ^= 0xff
    const flipped = join(dir, "flipped.enc")
    await writeFile(flipped, encBytes)
    await chmod(flipped, 0o600)
    await assert.rejects(decryptFile(flipped, join(dir, "nope.txt"), passphrase), /frase secreta|incompleto|formato/)
    await assert.rejects(decryptFile(enc, join(dir, "wrong.txt"), "otra-frase-secreta-distinta"), /frase secreta/)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

async function cleanupTemps() {
  const names = await readdir(tmpdir())
  await Promise.all(
    names
      .filter((name) => name.startsWith("lapecosa-backup-") || name.startsWith("lapecosa-restore-"))
      .map((name) => rm(join(tmpdir(), name), { recursive: true, force: true })),
  )
}

async function integration() {
  if (!process.env.DATABASE_URL) {
    throw new Error("Falta DATABASE_URL para la prueba de restauración.")
  }

  const admin = parseDatabaseUrl(process.env.DATABASE_URL)
  const suffix = randomBytes(4).toString("hex")
  const sourceName = `lpc_src_${suffix}`
  const targetName = `lpc_dst_${suffix}`
  const specialRole = `lpc_enc_${suffix}`
  const specialPassword = "p@ss:word"
  const source = withDatabase(admin, sourceName)
  const target = withDatabase(admin, targetName)
  const sourceUrl = `postgres://${encodeURIComponent(source.user)}:${encodeURIComponent(source.password)}@${source.host}:${source.port}/${sourceName}?sslmode=disable`
  const targetUrl = `postgres://${encodeURIComponent(target.user)}:${encodeURIComponent(target.password)}@${target.host}:${target.port}/${targetName}?sslmode=disable`
  const outDir = await mkdtemp(join(tmpdir(), "lapecosa-out-"))
  const out = join(outDir, "lapecosa-test.dump.enc")
  const outputs = []

  try {
    psql(admin, `CREATE DATABASE ${sourceName}`)
    psql(admin, `CREATE DATABASE ${targetName}`)
    psql(
      source,
      `CREATE TABLE clientes (
         id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
         nombre text NOT NULL,
         telefono text NOT NULL,
         direccion text
       );
       CREATE TABLE empleados (
         id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
         nombre text NOT NULL,
         pin text NOT NULL
       );
       INSERT INTO clientes (nombre, telefono, direccion) VALUES ('${customer}', '${phone}', 'Calle Falsa 123');
       INSERT INTO empleados (nombre, pin) VALUES ('Ana', '${pin}');`,
    )

    const backup = runNode(backupScript, ["--out", out], childEnv({
      GITHUB_ACTIONS: "true",
      BACKUP_ENFORCE_PRIVATE: "true",
      DATABASE_URL: sourceUrl,
      BACKUP_PASSPHRASE: passphrase,
    }))
    outputs.push(backup)
    assert.equal(backup.status, 0, backup.stderr)
    const backupLog = assertLogsSafe("backup", backup, source.password)
    assert.match(backupLog, /::add-mask::/)
    assert.ok(backupLog.includes(`::add-mask::${source.password}`))
    assert.ok(backupLog.includes(`::add-mask::${passphrase}`))

    const encBytes = await readFile(out)
    assert.ok(encBytes.subarray(0, 8).equals(MAGIC))
    assert.equal(encBytes.includes(Buffer.from(phone)), false)
    assert.equal(encBytes.includes(Buffer.from(pin)), false)
    assert.equal(encBytes.includes(Buffer.from(customer)), false)
    const meta = JSON.parse(await readFile(`${out}.json`, "utf8"))
    assert.equal(meta.sha256, await sha256File(out))
    assert.equal(JSON.stringify(meta).includes(source.password), false)
    assert.equal(JSON.stringify(meta).includes(phone), false)

    const refused = runNode(restoreScript, ["--file", out], childEnv({
      GITHUB_ACTIONS: "true",
      DATABASE_URL: targetUrl,
      BACKUP_PASSPHRASE: passphrase,
    }))
    outputs.push(refused)
    assert.equal(refused.status, 2, refused.stderr)
    assertLogsSafe("sin confirm", refused, target.password)
    assert.equal(psql(target, "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'clientes';"), "0")

    const wrong = runNode(restoreScript, ["--file", out, "--confirm"], childEnv({
      GITHUB_ACTIONS: "true",
      DATABASE_URL: targetUrl,
      BACKUP_PASSPHRASE: "frase-incorrecta-de-prueba",
    }))
    outputs.push(wrong)
    assert.equal(wrong.status, 1, wrong.stdout)
    assertLogsSafe("frase incorrecta", wrong, target.password)
    assert.match(wrong.stderr, /frase secreta/)
    assert.equal(wrong.stderr.includes("frase-incorrecta-de-prueba"), false)
    assert.equal(wrong.stderr.includes(passphrase), false)
    assert.equal(psql(target, "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'clientes';"), "0")

    const restored = runNode(restoreScript, ["--file", out, "--confirm"], childEnv({
      GITHUB_ACTIONS: "true",
      DATABASE_URL: targetUrl,
      BACKUP_PASSPHRASE: passphrase,
    }))
    outputs.push(restored)
    assert.equal(restored.status, 0, restored.stderr)
    assertLogsSafe("restore", restored, target.password)
    assert.match(restored.stdout, /SHA-256 verificado/)
    assert.match(restored.stdout, /Restauración terminada/)

    assert.equal(
      psql(target, "SELECT nombre || '|' || telefono || '|' || direccion FROM clientes ORDER BY id;"),
      `${customer}|${phone}|Calle Falsa 123`,
    )
    assert.equal(psql(target, "SELECT nombre || '|' || pin FROM empleados ORDER BY id;"), `Ana|${pin}`)
    assert.equal(
      psql(target, "INSERT INTO clientes (nombre, telefono, direccion) VALUES ('Otro', '11-0000-0000', 'x') RETURNING id;"),
      "2",
    )

    const blocked = runNode(backupScript, ["--out", join(outDir, "no.dump.enc")], childEnv({
      GITHUB_ACTIONS: "true",
      DATABASE_URL: sourceUrl,
      BACKUP_PASSPHRASE: passphrase,
      BACKUP_ENFORCE_PRIVATE: "false",
    }))
    outputs.push(blocked)
    assert.equal(blocked.status, 1)
    assertLogsSafe("repo público", blocked, source.password)
    assert.match(blocked.stderr, /no es privado/)

    psql(admin, `CREATE ROLE ${specialRole} LOGIN PASSWORD '${specialPassword}' SUPERUSER`)
    psql(admin, `CREATE DATABASE ${specialRole} OWNER ${specialRole}`)
    const specialUrl = `postgres://${specialRole}:p%40ss%3Aword@${admin.host}:${admin.port}/${specialRole}?sslmode=disable`
    const special = runNode(backupScript, ["--out", join(outDir, "special.dump.enc")], childEnv({
      GITHUB_ACTIONS: "true",
      BACKUP_ENFORCE_PRIVATE: "true",
      DATABASE_URL: specialUrl,
      BACKUP_PASSPHRASE: passphrase,
    }))
    outputs.push(special)
    assert.equal(special.status, 0, special.stderr)
    const specialLog = assertLogsSafe("password codificada", special, specialPassword)
    const specialRest = specialLog
      .split("\n")
      .filter((line) => !line.startsWith("::add-mask::"))
      .join("\n")
    assert.equal(specialRest.includes("p%40ss"), false)
    assert.match(specialLog, /::add-mask::p%40ss%3Aword/)

    const left = (await readdir(tmpdir())).filter(
      (name) => name.startsWith("lapecosa-backup-") || name.startsWith("lapecosa-restore-"),
    )
    assert.deepEqual(left, [])
  } finally {
    let leaked = false
    for (const result of outputs) {
      const text = `${result.stdout || ""}\n${result.stderr || ""}`
      if (text.includes(phone) || text.includes(pin) || text.includes(customer)) leaked = true
    }
    try {
      psql(admin, `DROP DATABASE IF EXISTS ${sourceName} WITH (FORCE)`)
      psql(admin, `DROP DATABASE IF EXISTS ${targetName} WITH (FORCE)`)
      psql(admin, `DROP DATABASE IF EXISTS ${specialRole} WITH (FORCE)`)
      psql(admin, `DROP ROLE IF EXISTS ${specialRole}`)
    } catch (error) {
      console.error(error instanceof Error ? error.message : "No pude borrar las bases de prueba.")
    }
    await rm(outDir, { recursive: true, force: true })
    if (leaked) throw new Error("La salida de un comando de prueba incluye datos de clientes.")
  }
}

await unitTests()
await cleanupTemps()
await integration()
console.log("Prueba de backup y restauración: OK")
