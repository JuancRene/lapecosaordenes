import { describe, expect, it, vi } from "vitest"
import { isTransientDbConnectionError, withDbRetry } from "./db-retry"

function neonFetchFailedError() {
  const cause = Object.assign(new TypeError("fetch failed"), { code: "ETIMEDOUT" })
  const error = new Error("Error connecting to database: TypeError: fetch failed")
  error.name = "NeonDbError"
  ;(error as Error & { cause: unknown; sourceError: unknown }).cause = cause
  ;(error as Error & { cause: unknown; sourceError: unknown }).sourceError = cause
  return error
}

describe("isTransientDbConnectionError", () => {
  it("detecta NeonDbError con TypeError fetch failed y ETIMEDOUT", () => {
    expect(isTransientDbConnectionError(neonFetchFailedError())).toBe(true)
  })

  it("detecta AggregateError con code ETIMEDOUT en cause.errors", () => {
    const nested = Object.assign(new Error("connect ETIMEDOUT"), { code: "ETIMEDOUT" })
    const aggregate = new AggregateError([nested], "fetch failed")
    const error = new Error("Error connecting to database")
    ;(error as Error & { cause: unknown }).cause = aggregate
    expect(isTransientDbConnectionError(error)).toBe(true)
  })

  it("no trata un constraint 23505 como transitorio", () => {
    const error = Object.assign(new Error("duplicate key value violates unique constraint"), {
      code: "23505",
      name: "NeonDbError",
    })
    expect(isTransientDbConnectionError(error)).toBe(false)
  })
})

describe("withDbRetry", () => {
  it("devuelve el resultado al primer intento", async () => {
    const fn = vi.fn().mockResolvedValue(["ok"])
    await expect(withDbRetry(fn, { delaysMs: [0, 0] })).resolves.toEqual(["ok"])
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it("reintenta y resuelve ante NeonDbError / fetch failed / ETIMEDOUT", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(neonFetchFailedError())
      .mockRejectedValueOnce(Object.assign(new TypeError("fetch failed"), { code: "ETIMEDOUT" }))
      .mockResolvedValue("recovered")

    await expect(withDbRetry(fn, { delaysMs: [0, 0] })).resolves.toBe("recovered")
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it("reintenta ante AggregateError con code ETIMEDOUT", async () => {
    const nested = Object.assign(new Error("connect ETIMEDOUT"), { code: "ETIMEDOUT" })
    const aggregate = new AggregateError([nested], "All promises were rejected")
    const fn = vi.fn().mockRejectedValueOnce(aggregate).mockResolvedValue("ok")

    await expect(withDbRetry(fn, { delaysMs: [0, 0] })).resolves.toBe("ok")
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it("no reintenta un error de SQL de constraint 23505", async () => {
    const sqlError = Object.assign(new Error("duplicate key value violates unique constraint"), {
      code: "23505",
    })
    const fn = vi.fn().mockRejectedValue(sqlError)

    await expect(withDbRetry(fn, { delaysMs: [0, 0] })).rejects.toBe(sqlError)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it("no reintenta un error normal", async () => {
    const error = new Error("producto no encontrado")
    const fn = vi.fn().mockRejectedValue(error)

    await expect(withDbRetry(fn, { delaysMs: [0, 0] })).rejects.toBe(error)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it("relanza el error original tras agotar los 2 reintentos", async () => {
    const error = neonFetchFailedError()
    const fn = vi.fn().mockRejectedValue(error)

    await expect(withDbRetry(fn, { delaysMs: [0, 0] })).rejects.toBe(error)
    expect(fn).toHaveBeenCalledTimes(3)
  })
})
