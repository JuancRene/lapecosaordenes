import { getEmpleadoByPin } from "@/lib/database"
import { isAdminRole, isValidPin } from "@/lib/pin"

export { isAdminRole, isValidPin }

export async function validateAdminAccess(adminPin: string): Promise<boolean> {
  try {
    if (!isValidPin(adminPin)) return false
    const employee = await getEmpleadoByPin(adminPin)
    return Boolean(employee && isAdminRole(employee.rol))
  } catch (error) {
    console.error("Error validating admin access:", error)
    return false
  }
}

export async function getEmployeeByPin(pin: string) {
  try {
    if (!isValidPin(pin)) return null
    return await getEmpleadoByPin(pin)
  } catch (error) {
    console.error("Error fetching employee:", error)
    return null
  }
}
