// @ts-nocheck
import assert from "node:assert/strict"
import test from "node:test"
import { formatCustomerChoice, rankCustomers, visibleCandidates, type MatchCustomer } from "./customer-match.ts"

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

test("Juan Rene matchea nombre y apellido en cualquier orden", () => {
  const juanRene: MatchCustomer = { id: 6, nombre: "Juan", apellido: "René", telefono: "3510000006" }
  const junto: MatchCustomer = { id: 7, nombre: "Juan René", apellido: "", telefono: "3510000007" }
  const separado = rankCustomers({ nombre: "Juan Rene" }, [juanRene, juanPerez, juanGomez])
  assert.equal(separado.auto?.id, juanRene.id)
  assert.equal(separado.candidatos.some((item) => item.id === juanPerez.id), true)
  const alReves = rankCustomers({ nombre: "Rene", apellido: "Juan" }, [juanRene, juanPerez])
  assert.equal(alReves.auto?.id, juanRene.id)
  const enUnCampo = rankCustomers({ nombre: "Juan Rene" }, [junto, juanPerez])
  assert.equal(enUnCampo.auto?.id, junto.id)
})

test("un candidato sin apellido no lleva coma y un teléfono corto no se resume", () => {
  const choice = formatCustomerChoice({ nombre: "Juan Rene", apellido: "", telefono: "3" })
  assert.equal(choice.titulo, "Juan Rene")
  assert.equal(choice.telefono, "sin teléfono")
  assert.equal(choice.frase, "Es Juan Rene")
  assert.equal(choice.titulo.startsWith(","), false)
  const full = formatCustomerChoice({ nombre: "Juan", apellido: "Rigotti", telefono: "3435448431" })
  assert.equal(full.titulo, "Rigotti, Juan")
  assert.equal(full.telefono, "3435448431")
})

test("elegido el cliente, los chips no se vuelven a mostrar", () => {
  const people = [{ id: 1 }, { id: 2 }]
  assert.deepEqual(visibleCandidates(false, people), people)
  assert.deepEqual(visibleCandidates(true, people), [])
})

test("el teléfono gana aunque el nombre sea un apodo de otro", () => {
  const result = rankCustomers({ nombre: "Juani", apellido: "Perez", telefono: "3515551999" }, [juanPerez, juanGomez])
  assert.equal(result.auto?.id, juanGomez.id)
  assert.equal(result.auto?.motivo, "telefono")
})
