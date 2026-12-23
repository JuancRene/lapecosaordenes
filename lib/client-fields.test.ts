import { describe, expect, it } from "vitest"
import {
  asClientText,
  clientMatchesSearch,
  formatClientFullName,
  formatClientLabel,
  formatClientLabelOrSplit,
  normalizeClient,
  normalizeClients,
  normalizeStoredNombre,
} from "./client-fields"

const javierKlug = {
  id: 1400,
  nombre: "JAVIER",
  apellido: "KLUG",
  telefono: "3434716663",
  direccion: null,
  calle: null,
  numero_calle: null,
  piso: null,
  departamento: null,
}

describe("campos de cliente", () => {
  it("convierte null y undefined a texto vacío", () => {
    expect(asClientText(null)).toBe("")
    expect(asClientText(undefined)).toBe("")
    expect(asClientText("")).toBe("")
    expect(asClientText(1234)).toBe("1234")
    expect(asClientText(new Date("2026-12-21T22:58:19.647Z"))).toBe("2026-12-21T22:58:19.647Z")
  })

  it("normaliza un cliente de producción con dirección nula", () => {
    expect(normalizeClient(javierKlug)).toMatchObject({
      id: 1400,
      nombre: "JAVIER",
      apellido: "KLUG",
      telefono: "3434716663",
      direccion: "",
      calle: "",
      numero_calle: "",
      piso: "",
      departamento: "",
    })
  })

  it("permite buscar aunque dirección, apellido o teléfono vengan nulos", () => {
    expect(() => {
      // El crash de producción era: can't access property "toLowerCase", e.direccion is null
      void (javierKlug.direccion as unknown as string).toLowerCase()
    }).toThrow()
    expect(() => clientMatchesSearch(javierKlug, "maria")).not.toThrow()
    expect(clientMatchesSearch(javierKlug, "maria")).toBe(false)
    expect(clientMatchesSearch(javierKlug, "klug")).toBe(true)
    expect(clientMatchesSearch(javierKlug, "3434716663")).toBe(true)

    const sinTelefono = { ...javierKlug, telefono: "", apellido: null, nombre: "Mostrador" }
    expect(() => clientMatchesSearch(sinTelefono, "mostrador")).not.toThrow()
    expect(clientMatchesSearch(sinTelefono, "mostrador")).toBe(true)
    expect(clientMatchesSearch(sinTelefono, "nadie")).toBe(false)
  })

  it("encuentra por calle o número aunque el resto esté vacío", () => {
    const conCalle = {
      id: 10,
      nombre: "Ana",
      apellido: "Pérez",
      telefono: "5551234",
      direccion: null,
      calle: "San Martín",
      numero_calle: "120",
    }
    expect(clientMatchesSearch(conCalle, "martín")).toBe(true)
    expect(clientMatchesSearch(conCalle, "120")).toBe(true)
  })

  it("encuentra a Juan Rene por nombre, apellido o ambos en cualquier orden", () => {
    const juanRene = {
      id: 22,
      nombre: "Juan",
      apellido: "Rene",
      telefono: "3435550101",
      direccion: "Las Americas 450",
      calle: "Las Americas",
      numero_calle: "450",
      piso: "2",
      departamento: "B",
    }

    expect(clientMatchesSearch(juanRene, "juan")).toBe(true)
    expect(clientMatchesSearch(juanRene, "rene")).toBe(true)
    expect(clientMatchesSearch(juanRene, "juan rene")).toBe(true)
    expect(clientMatchesSearch(juanRene, "rene juan")).toBe(true)
    expect(clientMatchesSearch(juanRene, "Juan   René")).toBe(true)
    expect(clientMatchesSearch(juanRene, "juan americas")).toBe(true)
    expect(clientMatchesSearch(juanRene, "3435550101")).toBe(true)
    expect(clientMatchesSearch(juanRene, "rene 450")).toBe(true)
    expect(clientMatchesSearch(juanRene, "piso 2")).toBe(false)
    expect(clientMatchesSearch(juanRene, "2")).toBe(true)
    expect(clientMatchesSearch(juanRene, "B")).toBe(true)
    expect(clientMatchesSearch(juanRene, "juan perez")).toBe(false)
  })

  it("ignora mayúsculas, tildes y campos nulos al buscar", () => {
    const jose = {
      id: 23,
      nombre: "José",
      apellido: null,
      telefono: undefined,
      direccion: null,
      calle: "San Martín",
      numero_calle: 120,
      piso: null,
      departamento: undefined,
    }

    expect(() => clientMatchesSearch(jose, "jose")).not.toThrow()
    expect(clientMatchesSearch(jose, "jose")).toBe(true)
    expect(clientMatchesSearch(jose, "JOSÉ")).toBe(true)
    expect(clientMatchesSearch(jose, "martin")).toBe(true)
    expect(clientMatchesSearch(jose, "jose 120")).toBe(true)
    expect(clientMatchesSearch(jose, "   ")).toBe(true)
    expect(clientMatchesSearch(jose, "nadie")).toBe(false)
  })

  it("descarta respuestas que no son una lista de clientes", () => {
    expect(normalizeClients(null)).toEqual([])
    expect(normalizeClients({ error: "Error al cargar clientes" })).toEqual([])
    expect(normalizeClients([javierKlug, { nombre: "sin id" }])).toHaveLength(1)
  })

  it("guarda nombre vacío y muestra solo el apellido", () => {
    expect(normalizeStoredNombre(null)).toBe("")
    expect(normalizeStoredNombre(undefined)).toBe("")
    expect(normalizeStoredNombre("   ")).toBe("")
    expect(normalizeStoredNombre("  Ana  ")).toBe("Ana")

    expect(formatClientFullName("", "Klug")).toBe("Klug")
    expect(formatClientFullName("  ", "Klug")).toBe("Klug")
    expect(formatClientFullName(null, "Klug")).toBe("Klug")
    expect(formatClientFullName("Javier", "Klug")).toBe("Javier Klug")
    expect(formatClientFullName("Javier", "")).toBe("Javier")
    expect(formatClientFullName("", "")).toBe("")

    expect(formatClientLabel("", "Klug")).toBe("Klug")
    expect(formatClientLabel("Javier", "Klug")).toBe("Klug, Javier")
    expect(formatClientLabel("Javier", "")).toBe("Javier")
    expect(formatClientLabelOrSplit("", "Klug")).toBe("Klug")
    expect(formatClientLabelOrSplit("Juan Perez", "")).toBe("Perez, Juan")
  })

  it("encuentra por apellido a un cliente sin nombre", () => {
    const soloApellido = {
      id: 88,
      nombre: "",
      apellido: "Klug",
      telefono: "3434716663",
      direccion: null,
    }

    expect(normalizeClient(soloApellido).nombre).toBe("")
    expect(clientMatchesSearch(soloApellido, "klug")).toBe(true)
    expect(clientMatchesSearch(soloApellido, "KLUG")).toBe(true)
    expect(clientMatchesSearch({ ...soloApellido, nombre: null }, "klug")).toBe(true)
    expect(clientMatchesSearch(soloApellido, "javier")).toBe(false)
  })
})
