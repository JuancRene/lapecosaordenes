import { getEmpleadoByPin } from "@/lib/database"

export async function validateAdminAccess(adminPin: string): Promise<boolean> {
  try {
    if (!adminPin || adminPin.length !== 3) {
      return false
    }

    const employee = await getEmpleadoByPin(adminPin)

    if (!employee || employee.rol !== "admin") {
      return false
    }

    return true
  } catch (error) {
    console.error("[v0] Error validating admin access:", error)
    return false
  }
}

export async function getEmployeeByPin(pin: string) {
  try {
    if (!pin || pin.length !== 3) {
      return null
    }

    return await getEmpleadoByPin(pin)
  } catch (error) {
    console.error("[v0] Error fetching employee:", error)
    return null
  }
}
