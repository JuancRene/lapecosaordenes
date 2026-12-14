const today = "2026-12-23"
const pickup = `${today}T11:30:00`

export const demoStaff = {
  id: 2,
  id_empleado: 2,
  nombre: "Lucía",
  rol: "tomador_pedidos",
  activo: true,
}

export const demoAdmin = {
  id: 1,
  id_empleado: 1,
  nombre: "René",
  rol: "administrador",
  activo: true,
}

export const demoProducts = [
  product(12, "Pollo al horno", "Pollo", 8900, "unidad"),
  product(13, "Pollo cortado en 8", "Pollo", 9200, "unidad"),
  product(21, "Vacío", "Carnes", 14500, "kilo"),
  product(22, "Matambre", "Carnes", 13200, "kilo"),
  product(31, "Empanada de carne", "Empanadas", 900, "unidad"),
  product(32, "Empanada de jamón y queso", "Empanadas", 900, "unidad"),
  product(33, "Empanada de pollo", "Empanadas y tartas", 1100, "unidad"),
  product(34, "Napolitana de Pollo", "Empanadas y tartas", 24000, "kilo"),
  product(35, "Milanesa de pollo", "Milanesas", 9800, "unidad"),
  product(41, "Papas fritas", "Guarniciones", 3500, "porcion"),
  product(42, "Puré", "Guarniciones", 2800, "porcion"),
  product(51, "Ensalada mixta", "Ensaladas", 3200, "porcion"),
  product(61, "Flan casero", "Postres", 2500, "unidad"),
  product(71, "Gaseosa 1.5 L", "Bebidas", 2800, "unidad"),
  product(81, "Pan casero", "Panadería", 1800, "unidad"),
]

function product(id: number, nome: string, categoria: string, precio: number, tipo: "unidad" | "kilo" | "porcion") {
  return {
    id_produto: id,
    id_producto: id,
    nome,
    nombre: nome,
    categoria,
    precio_unitario: precio,
    precio,
    tipo_precio: tipo,
    activo: true,
    fecha_creacion: "2026-01-01",
    permite_venta_por_unidad: tipo === "kilo",
    disponible_online: true,
    descripcion: "",
  }
}

export const demoCategories = [...new Set(demoProducts.map((item) => item.categoria))]

export const demoCustomers = [
  { id: 1, nombre: "Marta", apellido: "Benítez", telefono: "3515551001", direccion: "Obispo Trejo 420", calle: "Obispo Trejo", numero_calle: "420", piso: "", departamento: "", fecha_creacion: "2026-11-01", fecha_actualizacion: "2026-12-01" },
  { id: 2, nombre: "Hugo", apellido: "Sosa", telefono: "3515551002", direccion: "Av. Colón 1100", calle: "Av. Colón", numero_calle: "1100", piso: "2", departamento: "B", fecha_creacion: "2026-11-02", fecha_actualizacion: "2026-12-02" },
  { id: 3, nombre: "Elena", apellido: "Ruiz", telefono: "3515551003", direccion: "Duarte Quirós 80", calle: "Duarte Quirós", numero_calle: "80", piso: "", departamento: "", fecha_creacion: "2026-11-03", fecha_actualizacion: "2026-12-03" },
  { id: 4, nombre: "Juan", apellido: "Pérez", telefono: "3511234567", direccion: "Ituzaingó 500", calle: "Ituzaingó", numero_calle: "500", piso: "", departamento: "", fecha_creacion: "2026-11-04", fecha_actualizacion: "2026-12-10" },
  { id: 5, nombre: "Juan", apellido: "Gómez", telefono: "3515551999", direccion: "Lima 90", calle: "Lima", numero_calle: "90", piso: "", departamento: "", fecha_creacion: "2026-11-05", fecha_actualizacion: "2026-12-08" },
]

export const demoOrders = [
  order(4401, "Marta", "Benítez", "3515551001", "retiro", "pendiente", 18400, `${today}T11:00:00`, "Lucía"),
  order(4402, "Hugo", "Sosa", "3515551002", "envio", "en_cocina", 24600, `${today}T12:30:00`, "Lucía"),
  order(4403, "Elena", "Ruiz", "3515551003", "retiro", "para_retirar", 9800, `${today}T18:30:00`, "René"),
  order(4404, "Pedro", "Luna", "3515551004", "envio", "completado", 15200, `${today}T19:00:00`, "Lucía"),
  order(4405, "Ana", "Ferreyra", "3515551005", "retiro", "pendiente_confirmar", 12100, `${today}T17:30:00`, "Online", "online"),
]

function order(
  id: number,
  nombre: string,
  apellido: string,
  telefono: string,
  tipo: "retiro" | "envio",
  estado: string,
  total: number,
  fecha: string,
  empleado: string,
  origen = "local",
) {
  return {
    id_pedido: id,
    nombre_cliente: nombre,
    apellido_cliente: apellido,
    telefono_cliente: telefono,
    tipo_pedido: tipo,
    estado,
    total,
    hora_creacion: `${today}T09:15:00`,
    fecha_retiro: fecha,
    fecha_envio: tipo === "envio" ? fecha : null,
    empleado_nombre: empleado,
    origen,
    observaciones: "",
    detalles: [
      { id_detalle: id * 10, id_pedido: id, id_producto: 12, producto_nombre: "Pollo al horno", cantidad: 1, precio: 8900, subtotal: 8900, producto_tipo_precio: "unidad", unidad_venta: "unidad" },
    ],
  }
}

export const demoMenu = {
  abierto: true,
  costoEnvio: 2500,
  turnos: [
    { fecha: "2026-12-23", turnos: [{ id: "mañana", desde: "08:30", hasta: "13:30", activo: true }, { id: "tarde", desde: "17:30", hasta: "21:00", activo: true }] },
    { fecha: "2026-12-24", turnos: [{ id: "mañana", desde: "08:30", hasta: "13:30", activo: true }, { id: "tarde", desde: "17:30", hasta: "21:00", activo: true }] },
  ],
  categorias: demoCategories.map((nombre) => ({
    nombre,
    productos: demoProducts
      .filter((item) => item.categoria === nombre)
      .map((item) => ({
        id: item.id_produto,
        nombre: item.nome,
        descripcion: "",
        precio: item.precio_unitario,
        tipoPrecio: item.tipo_precio,
        imagen: "",
      })),
  })),
  pagos: [
    { id: "efectivo", titulo: "Efectivo", detalle: "Pagás cuando lo recibís.", disponible: true },
    { id: "transferencia", titulo: "Transferencia", detalle: "Te pasamos el alias al confirmar.", disponible: true },
  ],
}

export const demoStats = {
  desde: "2026-12-17",
  hasta: today,
  turno: "todos",
  zona: "America/Argentina/Cordoba",
  resumen: { pedidos: 86, ventas: 1245600, ticketPromedio: 14484 },
  porDia: [
    { fecha: "2026-12-22", turno: "manana", pedidos: 18, ventas: 240000 },
    { fecha: "2026-12-22", turno: "tarde", pedidos: 22, ventas: 310000 },
    { fecha: today, turno: "manana", pedidos: 24, ventas: 380000 },
    { fecha: today, turno: "tarde", pedidos: 22, ventas: 315600 },
  ],
  porTurno: [
    { turno: "manana", pedidos: 42, ventas: 620000 },
    { turno: "tarde", pedidos: 44, ventas: 625600 },
  ],
  porTipo: [
    { tipo: "retiro", pedidos: 60, ventas: 840000 },
    { tipo: "envio", pedidos: 26, ventas: 405600 },
  ],
  porHora: [],
  topCantidad: [{ nombre: "Pollo al horno", cantidad: 40, unidad: "u", ventas: 356000 }],
  topVentas: [{ nombre: "Vacío", cantidad: 18, unidad: "kg", ventas: 261000 }],
  clientes: [{ nombre: "Marta Benítez", pedidos: 4, ventas: 52000 }],
}

export const demoProduction = {
  items: [
    { producto_nombre: "Pollo al horno", categoria: "Pollo", tipo_precio: "unidad", total_cantidad: 18, cantidad: 18, unidad: "u", unidad_venta: "unidad", observaciones: "" },
    { producto_nombre: "Empanada de carne", categoria: "Empanadas", tipo_precio: "unidad", total_cantidad: 80, cantidad: 80, unidad: "u", unidad_venta: "unidad", observaciones: "" },
    { producto_nombre: "Vacío", categoria: "Carnes", tipo_precio: "kilo", total_cantidad: 6.5, cantidad: 6.5, unidad: "kg", unidad_venta: "kg", observaciones: "" },
  ],
  totalOrders: 14,
  orders: [
    {
      id_pedido: 4401,
      nombre_cliente: "Marta Benítez",
      fecha_retiro: pickup,
      estado: "pendiente",
      items: [{ producto_nombre: "Pollo al horno", cantidad: 1, categoria: "Pollo", tipo_precio: "unidad", unidad_venta: "unidad", observaciones: "" }],
    },
  ],
}

export const demoSettings = [
  { clave: "costo_envio", valor: "2500" },
  { clave: "pedidos_online", valor: "1" },
]
