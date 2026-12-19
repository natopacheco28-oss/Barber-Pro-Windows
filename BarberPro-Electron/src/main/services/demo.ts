/**
 * Datos de demostración para probar la aplicación completa.
 *
 * Crea barberos, clientes, recompensas de fidelidad, citas en varios estados,
 * una sesión de caja con ventas y movimientos, puntos de fidelidad y
 * notificaciones. Todo dentro de transacciones.
 *
 * Se elimina por completo con los botones de Restablecer del menú de
 * mantenimiento (parcial o total), igual que cualquier otro dato.
 */
import * as db from '../database'
import type { Settings } from '../settings'

const BARBEROS = [
  { name: 'Emiliano Rojas', specialty: 'Cortes clásicos y degradados', color: '#4778E8', commission: 45 },
  { name: 'Sofía Márquez', specialty: 'Barba y perfilado con navaja', color: '#24B8A6', commission: 40 },
  { name: 'Diego Salinas', specialty: 'Color y mechas', color: '#D6A84B', commission: 50 }
]

const CLIENTES = [
  { name: 'Carlos Núñez', phone: '9811002001', notes: 'Prefiere corte degradado, cita cada 3 semanas' },
  { name: 'Ana Lucía Pérez', phone: '9811002002', notes: '' },
  { name: 'Jorge Ramírez', phone: '9811002003', notes: 'Cliente frecuente, siempre pide a Emiliano' },
  { name: 'Luis Fernández', phone: '9811002004', notes: '' },
  { name: 'Mariana Torres', phone: '9811002005', notes: 'Le gusta el cambio de look cada temporada' },
  { name: 'Ricardo Gómez', phone: '9811002006', notes: '' }
]

const RECOMPENSAS = [
  { name: 'Corte clásico gratis', points_cost: 60, reward_type: 'free_service', value: 150 },
  { name: '10% de descuento', points_cost: 30, reward_type: 'discount', value: 0 },
  { name: 'Barba de cortesía', points_cost: 45, reward_type: 'free_service', value: 100 }
]

function hoyISO(offsetDias = 0): string {
  const date = new Date()
  date.setDate(date.getDate() + offsetDias)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function ahoraLocal(): string {
  const now = new Date()
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${hoyISO()} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
}

export interface DemoResumen {
  barberos: number
  clientes: number
  servicios: number
  citas: number
  ventas: number
  movimientos: number
  recompensas: number
  notificaciones: number
}

export function loadDemoData(settings: Settings): DemoResumen {
  const resumen: DemoResumen = {
    barberos: 0,
    clientes: 0,
    servicios: 0,
    citas: 0,
    ventas: 0,
    movimientos: 0,
    recompensas: 0,
    notificaciones: 0
  }

  // Catálogo: garantizar los servicios por defecto.
  const existentes = db.one<{ n: number }>('SELECT COUNT(*) AS n FROM services')
  if (!existentes || Number(existentes.n) === 0) {
    db.transaction(() => {
      const base: Array<[string, string, number, number]> = [
        ['Corte clásico', 'Corte de cabello tradicional', 150.0, 30],
        ['Corte + Barba', 'Corte de cabello más perfilado de barba', 220.0, 45],
        ['Barba', 'Perfilado y arreglo de barba', 100.0, 20],
        ['Afeitado clásico', 'Afeitado con navaja y toalla caliente', 180.0, 30],
        ['Arreglo de ceja', 'Perfilado de ceja', 80.0, 15],
        ['Tinte / Color', 'Coloración profesional', 400.0, 60],
        ['Mechas', 'Mechas y estilizado', 500.0, 90],
        ['Corte infantil', 'Corte para niños', 120.0, 30]
      ]
      base.forEach(([name, description, price, duration], index) => {
        db.execute(
          'INSERT INTO services (name, description, price, duration_min, sort_order)' +
            ' VALUES (?, ?, ?, ?, ?)',
          [name, description, price, duration, index]
        )
      })
    })
    resumen.servicios = base_count()
  }

  // Barberos.
  db.transaction(() => {
    for (const barbero of BARBEROS) {
      db.execute(
        `INSERT INTO barbers (name, phone, specialty, color, commission_type, commission_value)
         VALUES (?, ?, ?, ?, 'percent', ?)`,
        [barbero.name, `98120030${String(resumen.barberos + 1).padStart(2, '0')}`, barbero.specialty, barbero.color, barbero.commission]
      )
      resumen.barberos += 1
    }
  })

  // Clientes.
  db.transaction(() => {
    for (const cliente of CLIENTES) {
      db.execute('INSERT INTO clients (name, phone, notes, points) VALUES (?, ?, ?, ?)', [
        cliente.name,
        cliente.phone,
        cliente.notes,
        120 + resumen.clientes * 35
      ])
      resumen.clientes += 1
    }
  })

  // Recompensas de fidelidad.
  db.transaction(() => {
    for (const recompensa of RECOMPENSAS) {
      db.execute(
        `INSERT INTO loyalty_rewards (name, description, points_cost, reward_type, value)
         VALUES (?, '', ?, ?, ?)`,
        [recompensa.name, recompensa.points_cost, recompensa.reward_type, recompensa.value]
      )
      resumen.recompensas += 1
    }
  })

  const barberos = db.query<{ id: number; name: string }>('SELECT id, name FROM barbers ORDER BY id')
  const clientes = db.query<{ id: number; name: string }>('SELECT id, name FROM clients ORDER BY id')
  const servicios = db.query<{ id: number; name: string; price: number; duration_min: number }>(
    'SELECT id, name, price, duration_min FROM services ORDER BY sort_order, id'
  )

  // Citas: cubre todos los estados para probar la agenda y los reportes.
  const plan: Array<[string, number, number, string]> = [
    // [desplazamiento/estado, índiceBarbero, índiceCliente, estado]
    ['cancelada', 0, 0, 'cancelled'],
    ['no_show', 0, 1, 'no_show'],
    ['completada', 0, 2, 'completed'],
    ['completada', 1, 3, 'completed'],
    ['completada', 1, 0, 'completed'],
    ['en_curso', 0, 4, 'in_progress'],
    ['confirmada', 0, 5, 'confirmed'],
    ['pendiente', 1, 1, 'scheduled'],
    ['pendiente', 2, 2, 'scheduled'],
    ['pendiente', 3, 3, 'scheduled']
  ]
  void 0 // (marcador de posición: 'precio' se calcula abajo por cita)
  const horas = ['09:00', '10:30', '12:00', '13:30', '15:00', '16:30', '18:00']

  db.transaction(() => {
    plan.forEach(([offsetTexto, barberoIdx, clienteIdx, estado], index) => {
      const offsetDias = offsetTexto === 'cancelada' || offsetTexto === 'no_show' ? -1 : Number(offsetTexto)
      const barbero = barberos[barberoIdx % barberos.length]
      const cliente = clientes[clienteIdx % clientes.length]
      const hora = horas[index % horas.length]
      const inicio = new Date(`${hoyISO(offsetDias)}T${hora}:00`)
      const duracion = 30 + (index % 4) * 15
      const fin = new Date(inicio.getTime() + duracion * 60_000)
      const pad = (value: number): string => String(value).padStart(2, '0')
      const iso = (date: Date): string =>
        `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
        `${pad(date.getHours())}:${pad(date.getMinutes())}`
      const serviciosElegidos = [servicios[index % servicios.length], servicios[(index + 3) % servicios.length]]
      const precioTotal = serviciosElegidos.reduce((sum, servicio) => sum + Number(servicio.price), 0)
      const citaId = db.execute(
        `INSERT INTO appointments
           (client_id, barber_id, starts_at, ends_at, status, price, discount, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [cliente.id, barbero.id, iso(inicio), iso(fin), estado, precioTotal, 0, '']
      )
      for (const servicio of serviciosElegidos) {
        db.execute(
          `INSERT INTO appointment_services
             (appointment_id, service_id, service_name, price, duration_min)
           VALUES (?, ?, ?, ?, ?)`,
          [citaId, servicio.id, servicio.name, servicio.price, servicio.duration_min]
        )
      }
      resumen.citas += 1
    })
  })

  // Sesión de caja abierta + ventas + movimientos.
  db.transaction(() => {
    const sesionId = db.execute(
      `INSERT INTO cash_sessions (opened_at, initial_fund, status, opened_by, note)
       VALUES (?, 500, 'open', 'demo', 'Sesión de demostración')`,
      [ahoraLocal()]
    )
    const ventas = [
      { items: [0, 1], metodo: 'cash', cliente: 0 },
      { items: [2], metodo: 'card', cliente: 1 },
      { items: [0, 4], metodo: 'transfer', cliente: 2 },
      { items: [5], metodo: 'cash', cliente: 3 }
    ]
    for (const venta of ventas) {
      const subtotal = venta.items.reduce((sum, idx) => sum + Number(servicios[idx].price), 0)
      const folio = siguienteFolio()
      const cliente = clientes[venta.cliente]
      const ventaId = db.execute(
        `INSERT INTO sales
           (folio, client_id, barber_id, subtotal, discount, total, payment_method,
            paid, change_due, cash_session_id)
         VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
        [
          folio,
          cliente.id,
          barberos[0].id,
          subtotal,
          subtotal,
          venta.metodo,
          venta.metodo === 'cash' ? subtotal + 100 : subtotal,
          venta.metodo === 'cash' ? 100 : 0,
          sesionId
        ]
      )
      for (const idx of venta.items) {
        const servicio = servicios[idx]
        db.execute(
          `INSERT INTO sale_items
             (sale_id, service_id, service_name, quantity, unit_price, barber_id, line_total)
           VALUES (?, ?, ?, 1, ?, ?, ?)`,
          [ventaId, servicio.id, servicio.name, Number(servicio.price), barberos[0].id, Number(servicio.price)]
        )
      }
      db.execute(
        `INSERT INTO cash_movements (session_id, datetime, type, concept, amount, method, sale_id)
         VALUES (?, ?, 'sale', ?, ?, ?, ?)`,
        [sesionId, ahoraLocal(), `Venta folio #${folio}`, subtotal, venta.metodo, ventaId]
      )
      // Puntos de fidelidad coherentes con la configuración.
      const pesosPorPunto = Number(settings.get('loyalty.pesos_per_point', 100)) || 100
      const puntos = Math.floor(subtotal / Math.max(pesosPorPunto, 1)) + 1
      db.execute(
        `INSERT INTO loyalty_ledger (client_id, sale_id, delta, balance, concept)
         VALUES (?, ?, ?, (SELECT COALESCE(MAX(points),0) + ? FROM clients WHERE id = ?), 'Compra')`,
        [cliente.id, ventaId, puntos, puntos, cliente.id]
      )
      resumen.ventas += 1
    }

    const movimientos: Array<[string, string, number]> = [
      ['in', 'Cambio de efectivo inicial', 200],
      ['out', 'Compra de insumos (tijeras y navajas)', 350],
      ['out', 'Productos de limpieza', 120],
      ['in', 'Depósito de encargado', 500]
    ]
    for (const [tipo, concepto, monto] of movimientos) {
      db.execute(
        `INSERT INTO cash_movements (session_id, datetime, type, concept, amount, method)
         VALUES (?, ?, ?, ?, ?, 'cash')`,
        [sesionId, ahoraLocal(), tipo, concepto, monto]
      )
      resumen.movimientos += 1
    }
  })

  // Notificaciones de ejemplo.
  db.transaction(() => {
    const proximas = db.query<{ id: number; client_name: string | null }>(
      `SELECT a.id, c.name AS client_name FROM appointments a
         LEFT JOIN clients c ON c.id = a.client_id
        WHERE a.status IN ('scheduled','confirmed') ORDER BY a.starts_at LIMIT 3`
    )
    for (const cita of proximas) {
      db.execute(
        `INSERT INTO notifications (type, title, body, appointment_id)
         VALUES ('reminder', ?, 'Recordatorio de demostración.', ?)`,
        [`Cita próxima: ${cita.client_name || 'Cliente'}`, cita.id]
      )
      resumen.notificaciones += 1
    }
  })

  return resumen
}

function siguienteFolio(): number {
  const row = db.one<{ next: number }>('SELECT COALESCE(MAX(folio), 0) + 1 AS next FROM sales')
  return Number(row?.next ?? 1)
}

function base_count(): number {
  const row = db.one<{ n: number }>('SELECT COUNT(*) AS n FROM services')
  return row ? Number(row.n) : 0
}

/**
 * ¿Ya hay operación registrada? Evita cargar la demo encima de datos reales.
 * Los clientes y el catálogo no cuentan: se conservan al restablecer, así que
 * la demo puede recargarse después de cualquier restablecimiento.
 */
export function hasDemoData(): boolean {
  const tablas = ['appointments', 'sales', 'cash_sessions', 'cash_movements']
  for (const tabla of tablas) {
    const row = db.one<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`)
    if (row && Number(row.n) > 0) return true
  }
  return false
}