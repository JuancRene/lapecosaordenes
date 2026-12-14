// @ts-nocheck
import assert from "node:assert/strict"
import test from "node:test"
import { rankCustomers, type MatchCustomer } from "./customer-match.ts"

const juanPerez: MatchCustomer = { id: 1, nombre: "Juan", apellido: "Pérez", telefono: "3511234567" }
const juanGomez: MatchCustomer = { id: 2, nombre: "Juan", apellido: "Gómez", telefono: "3515551999" }
const jose: MatchCustomer = { id: 3, nombre: "José", apellido: "Luna", telefono: "3514000001" }
const patricio: MatchCustomer = { id: 4, nombre: "Patricio", apellido: "Sosa", telefono: "3514000002" }

test("Juani encuentra a Juan y no lo elige solo", () => {
  const result = rankCustomers({ nombre: "Juani", apellido: "Perez" }, [juanPerez, patricio])
  assert.equal(result.candidatos[0]?.id, juanPerez.id)
  assert.equal(result.candidatos[0]?.motivo.includes("diminutivo"), true)
  assert.equal(result.auto, null)
})

test("una tilde no impide un match exacto", () => {
  const result = rankCustomers({ nombre: "Jose", apellido: "Luna" }, [jose, juanPerez])
  assert.equal(result.auto?.id, jose.id)
  assert.equal(result.auto?.exacto, true)
})

test("un typo en el apellido queda como candidato y no se elige solo", () => {
  const result = rankCustomers({ nombre: "Juan", apellido: "Peres" }, [juanPerez])
  assert.equal(result.candidatos[0]?.id, juanPerez.id)
  assert.match(result.candidatos[0]?.motivo || "", /typo/)
  assert.equal(result.auto, null)
})

test("dos Juanes piden que elija la persona", () => {
  const result = rankCustomers({ nombre: "Juan" }, [juanPerez, juanGomez])
  assert.equal(result.auto, null)
  assert.equal(result.candidatos.length, 2)
})

test("el teléfono gana aunque el nombre sea un apodo de otro", () => {
  const result = rankCustomers({ nombre: "Juani", apellido: "Perez", telefono: "3515551999" }, [juanPerez, juanGomez])
  assert.equal(result.auto?.id, juanGomez.id)
  assert.equal(result.auto?.motivo, "telefono")
})
