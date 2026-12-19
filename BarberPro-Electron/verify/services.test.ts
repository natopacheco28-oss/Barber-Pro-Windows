/**
 * Pruebas de servicios y flujos de negocio sobre una COPIA de la base de datos
 * real de la app (la de producción no se toca).
 */
import { existsSync, mkdirSync, mkdtempSync, copyFileSync, readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { initContext, getContext, type AppContext } from '../src/main/store'
import { hasDemoData, loadDemoData } from '../src/main/services/demo'
import { resetOperationalData, factoryReset } from '../src/main/services/maintenance'
import { initialPassword } from '../src/main/security'
import { defaultMasterKey, defaultUser } from '../src/main/secrets'
import * as db from '../src/main/database'

const REAL_DB = path.resolve(__dirname, '..', 'data', 'barber_pro.db')
const OUT = path.resolve(__dirname, 'out')

let ctx: AppContext
let baseDir: string

beforeAll(() => {
  baseDir = mkdtempSync(path.join(os.tmpdir(), 'barberpro-test-'))
  mkdirSync(path.join(baseDir, 'data'), { recursive: true })
  process.env.BARBER_BASE_DIR = baseDir
  if (existsSync(REAL_DB)) {
    copyFileSync(REAL_DB, path.join(baseDir, 'data', 'barber_pro.db'))
  }
  ctx = initContext()
})

afterAll(() => {
  try {
    db.close()
  } catch {
    /* ignorar */
  }
})

describe('esquema y datos reales', () => {
  it('aplica las migraciones y lee el esquema v1', () => {
    expect(db.userVersion()).toBeGreaterThanOrEqual(1)
    const tables = db.query<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name"
    )
    const names = tables.map((table) => table.name)
    for (const expected of [
      'barbers',
      'services',
      'clients',
      'appointments',
      'appointment_services',
      'cash_sessions',
      'sales',
      'sale_items',
      'cash_movements',
      'loyalty_ledger',
      'loyalty_rewards',
      'notifications'
    ]) {
      expect(names).toContain(expected)
    }
  })

  it('devuelve las mismas filas que la app Python (paridad de consultas)', () => {
    if (!existsSync(path.join(OUT, 'db_rows.json'))) return
    const reference = JSON.parse(readFileSync(path.join(OUT, 'db_rows.json'), 'utf-8')) as Record<
      string,
      Array<Record<string, unknown>>
    >
    for (const [table, expectedRows] of Object.entries(reference)) {
      const actualRows = db.query(`SELECT * FROM ${table}`)
      expect(actualRows.length, `tabla ${table}`).toBe(expectedRows.length)
      for (let index = 0; index < expectedRows.length; index += 1) {
        const expected = { ...expectedRows[index] }
        const actual = { ...actualRows[index] }
        // JSON convierte los enteros a float: normalizar
        for (const key of Object.keys(expected)) {
          if (typeof expected[key] === 'number') {
            expected[key] = Math.trunc(expected[key]) === expected[key] ? Number(expected[key]) : expected[key]
            actual[key] = Number(actual[key])
          }
        }
        expect(actual, `fila ${index} de ${table}`).toEqual(expected)
      }
    }
  })
});

describe('catálogo de servicios', () => {
  it('siembra los 8 servicios por defecto cuando está vacío', () => {
    const base2 = mkdtempSync(path.join(os.tmpdir(), 'barberpro-seed-'))
    process.env.BARBER_BASE_DIR = base2
    const context = initContext()
    const seeded = context.services.listServices(false)
    expect(seeded.length).toBe(8)
    expect(seeded[0].name).toBe('Corte clásico')
    expect(seeded[0].price).toBe(150)
    expect(seeded[0].duration_min).toBe(30)
    db.close()
    process.env.BARBER_BASE_DIR = baseDir
    // Reconectar a la base de datos de pruebas
    db.reopen(path.join(baseDir, 'data', 'barber_pro.db'))
  })
});

describe('flujo de caja y fidelidad', () => {
  it('abre caja, cobra, calcula puntos y cierra con diferencia', () => {
    const { cash, clients, services, loyalty, settings } = getContext()
    // Cliente de prueba
    const client = clients.createClient(`Cliente Test ${Date.now()}`, '5512345678')
    const catalog = services.listServices(false)
    const session = cash.openSession(500, 'tester')

    const sale = cash.checkout(
      [
        {
          service_id: catalog[0].id,
          name: catalog[0].name,
          quantity: 1,
          unit_price: catalog[0].price
        }
      ],
      'cash',
      client.id,
      0,
      null,
      null,
      null,
      null
    )
    expect(sale.folio).toBeGreaterThan(0)
    expect(sale.total).toBe(catalog[0].price)
    expect(sale.items.length).toBe(1)
    expect(sale.client_name).toBe(client.name)

    // Puntos: floor(total/100) + 1
    const expectedPoints =
      Math.floor(sale.total / 100) + Number(settings.get('loyalty.points_per_visit', 1))
    const updated = clients.getClient(client.id)
    expect(updated?.points).toBe(expectedPoints)

    // Movimiento de caja registrado
    const movements = cash.movements(session.id)
    expect(movements.some((movement) => movement.sale_id === sale.id)).toBe(true)

    // Esperado en efectivo = fondo + ventas en efectivo
    const summary = cash.cutSummary()
    expect(summary.open).toBe(true)
    expect(summary.expected_cash).toBe(500 + sale.total)
    expect(summary.tickets).toBe(1)
    expect(Array.isArray(summary.by_method)).toBe(true)

    const closed = cash.closeSession(500 + sale.total, 'tester')
    expect(closed.status).toBe('closed')
    expect(closed.difference).toBe(0)

    expect(loyalty.getConfig().enabled).toBe(true)
  })

  it('rechaza doble apertura de caja y efectivo insuficiente', () => {
    const { cash, clients } = getContext()
    cash.openSession(100, 'tester')
    expect(() => cash.openSession(200)).toThrow(
      'Ya hay una caja abierta. Ciérrala antes de abrir otra.'
    )
    const client = clients.createClient(`Cliente Test2 ${Date.now()}`, '5599999999')
    expect(() =>
      cash.checkout([{ name: 'Cobro', quantity: 1, unit_price: 100 }], 'cash', client.id, 0, null, 10)
    ).toThrow('El efectivo recibido es menor al total.')
    cash.closeSession(100, 'tester')
  })
});

describe('barberos', () => {
  it('calcula métricas mensuales e históricas', () => {
    const { barbers, cash } = getContext()
    let barber = barbers.listBarbers(false)[0]
    if (!barber) {
      barber = barbers.saveBarber({
        name: `Barbero Stats ${Date.now()}`,
        commission_type: 'percent',
        commission_value: 50
      })
    }
    const filas = barbers.statsAll()
    expect(filas.some((fila) => fila.id === barber.id)).toBe(true)
    const fila = filas.find((item) => item.id === barber.id)
    expect(fila).toBeDefined()
    expect(typeof fila?.cuts_month).toBe('number')
    expect(typeof fila?.revenue_month).toBe('number')
    expect(typeof fila?.commission_month).toBe('number')
    expect(typeof fila?.cuts_total).toBe('number')

    // stats individual coherente con la tarjeta
    const individual = barbers.stats(barber.id)
    expect(individual.cuts).toBe(fila?.cuts_total)
  })
});

describe('agenda', () => {
  it('crea una cita y detecta conflicto de horario', () => {
    const { appointments, clients, barbers, services } = getContext()
    const client = clients.createClient(`Cliente Cita ${Date.now()}`, '5577777777')
    let barber = barbers.listBarbers(false)[0]
    if (!barber) {
      barber = barbers.saveBarber({ name: 'Barbero de prueba', commission_type: 'percent', commission_value: 10 })
    }
    const catalog = services.listServices(false)
    const date = '2030-01-15'
    const created = appointments.create(
      client.id,
      barber.id,
      [catalog[0].id],
      date,
      '10:00'
    )
    expect(created.status).toBe('scheduled')
    expect(created.services).toContain(catalog[0].name)

    const conflicts = appointments.findConflicts(barber.id, `${date} 10:00`, `${date} 11:00`)
    expect(conflicts.length).toBeGreaterThan(0)

    expect(() => appointments.create(client.id, barber.id, [catalog[0].id], date, '10:15')).toThrow(
      /El barbero ya tiene una cita a esa hora/
    )

    // Transiciones permitidas
    const confirmed = appointments.setStatus(created.id, 'confirmed')
    expect(confirmed.status).toBe('confirmed')
    const inProgress = appointments.setStatus(created.id, 'in_progress')
    expect(inProgress.status).toBe('in_progress')
    const completed = appointments.setStatus(created.id, 'completed')
    expect(completed.status).toBe('completed')
    expect(() => appointments.setStatus(created.id, 'cancelled')).toThrow(/No se puede pasar de/)
  })
});

describe('seguridad', () => {
  it('valida credenciales por defecto y las cambia', async () => {
    const { security } = getContext()
    expect(security.authenticate(defaultUser(), initialPassword())).toBe(true)
    security.changeLogin('tester', 'secreto123')
    expect(security.authenticate('tester', 'secreto123')).toBe(true)
    expect(security.authenticate('tester', 'mal')).toBe(false)
    // Bloqueo progresivo: el siguiente intento falla aunque sea correcto.
    expect(security.authenticate('tester', 'secreto123')).toBe(false)
    expect(security.lockedSeconds()).toBeGreaterThan(0)
    await new Promise((resolve) => setTimeout(resolve, 1500))
    security.resetLoginToDefaults()
    expect(security.authenticate(defaultUser(), initialPassword())).toBe(true)
  })

  it('configura y verifica la clave maestra (mínimo 4 caracteres)', () => {
    const { security } = getContext()
    if (!security.masterConfigured()) {
      security.configureMaster(defaultMasterKey(), defaultMasterKey())
    }
    expect(security.masterConfigured()).toBe(true)
    expect(security.verifyMaster(defaultMasterKey())).toBe(true)
    expect(security.verifyMaster('0000')).toBe(false)

    // Menos de 4 caracteres se rechaza (como en la versión anterior).
    expect(() => security.configureMaster('abc', 'abc')).toThrow(
      'La clave maestra debe tener al menos 4 caracteres.'
    )
    expect(() => security.configureMaster('abcd', 'abcx')).toThrow(
      'La clave maestra y la confirmación no coinciden.'
    )
    // Exactamente 4 caracteres sí se acepta.
    security.configureMaster('abcd', 'abcd')
    expect(security.verifyMaster('abcd')).toBe(true)
  })
});

describe('respaldos', () => {
  it('crea, lista y restaura respaldos', () => {
    const { backup } = getContext()
    const created = backup.backupNow('test')
    expect(existsSync(created)).toBe(true)
    const list = backup.listBackups()
    expect(list[0]).toBe(created)
    backup.restore(created)
    expect(backup.listBackups().length).toBeGreaterThanOrEqual(2)
  })
});

describe('datos de demostración', () => {
  it('carga una demo completa y consistente', () => {
    const { settings } = getContext()
    // Limpiar primero para poder cargar la demo sin que falle el "ya hay datos".
    resetOperationalData()
    const resumen = loadDemoData(settings)

    expect(resumen.barberos).toBe(3)
    expect(resumen.clientes).toBe(6)
    expect(resumen.recompensas).toBe(3)
    expect(resumen.citas).toBe(10)
    expect(resumen.ventas).toBe(4)
    expect(resumen.movimientos).toBeGreaterThan(0)

    // Citas en varios estados (para probar la agenda y los reportes).
    const estados = db.query<{ status: string; n: number }>(
      'SELECT status, COUNT(*) AS n FROM appointments GROUP BY status ORDER BY status'
    )
    const porEstado = Object.fromEntries(estados.map((row) => [row.status, Number(row.n)]))
    expect(porEstado.completed).toBeGreaterThan(0)
    expect(porEstado.cancelled).toBeGreaterThan(0)
    expect(porEstado.no_show).toBeGreaterThan(0)
    expect(porEstado.scheduled).toBeGreaterThan(0)

    // Ventas con folio único, partidas y movimiento de caja.
    const ventas = db.query<{ folio: number; total: number }>('SELECT folio, total FROM sales')
    expect(new Set(ventas.map((venta) => venta.folio)).size).toBe(ventas.length)
    expect(ventas.every((venta) => Number(venta.total) > 0)).toBe(true)
    const partidas = db.one<{ n: number }>('SELECT COUNT(*) AS n FROM sale_items')
    expect(Number(partidas?.n ?? 0)).toBeGreaterThan(0)

    // Sesión de caja abierta con fondo y movimientos.
    const sesion = db.one<{ id: number; initial_fund: number; status: string }>(
      "SELECT * FROM cash_sessions WHERE status = 'open' ORDER BY id DESC LIMIT 1"
    )
    expect(sesion).not.toBeNull()
    expect(Number(sesion?.initial_fund ?? 0)).toBe(500)

    // Puntos de fidelidad de los clientes de la demo.
    const demoCliente = db.one<{ id: number; points: number }>(
      "SELECT id, points FROM clients WHERE phone = '9811002001'"
    )
    expect(demoCliente).not.toBeNull()
    expect(Number(demoCliente?.points ?? 0)).toBeGreaterThan(0)
    const conPuntos = db.one<{ n: number }>(
      'SELECT COUNT(*) AS n FROM clients WHERE points > 0'
    )
    expect(Number(conPuntos?.n ?? 0)).toBe(resumen.clientes)

    // No se puede cargar dos veces seguidas.
    expect(hasDemoData()).toBe(true)

    // Y con Restablecer parcial la operación queda limpia (conserva catálogo y clientes).
    resetOperationalData()
    const trasParcial = {
      citas: Number(db.one<{ n: number }>('SELECT COUNT(*) AS n FROM appointments')?.n ?? 0),
      ventas: Number(db.one<{ n: number }>('SELECT COUNT(*) AS n FROM sales')?.n ?? 0),
      caja: Number(db.one<{ n: number }>('SELECT COUNT(*) AS n FROM cash_sessions')?.n ?? 0),
      puntos: Number(db.one<{ n: number }>('SELECT COALESCE(SUM(points),0) AS n FROM clients')?.n ?? 0),
      clientes: Number(db.one<{ n: number }>('SELECT COUNT(*) AS n FROM clients')?.n ?? 0),
      barberos: Number(db.one<{ n: number }>('SELECT COUNT(*) AS n FROM barbers')?.n ?? 0)
    }
    expect(trasParcial.citas).toBe(0)
    expect(trasParcial.ventas).toBe(0)
    expect(trasParcial.caja).toBe(0)
    expect(trasParcial.puntos).toBe(0)
    expect(trasParcial.clientes).toBeGreaterThanOrEqual(6)
    expect(trasParcial.barberos).toBeGreaterThanOrEqual(3)
    expect(hasDemoData()).toBe(false)

    // Restablecer TOTAL deja el programa como nuevo.
    factoryReset(settings)
    const trasTotal = {
      clientes: Number(db.one<{ n: number }>('SELECT COUNT(*) AS n FROM clients')?.n ?? 0),
      barberos: Number(db.one<{ n: number }>('SELECT COUNT(*) AS n FROM barbers')?.n ?? 0),
      servicios: Number(db.one<{ n: number }>('SELECT COUNT(*) AS n FROM services')?.n ?? 0),
      citas: Number(db.one<{ n: number }>('SELECT COUNT(*) AS n FROM appointments')?.n ?? 0)
    }
    expect(trasTotal).toEqual({ clientes: 0, barberos: 0, servicios: 0, citas: 0 })
    expect(hasDemoData()).toBe(false)
  })
});

describe('whatsapp', () => {
  it('normaliza teléfonos y renderiza plantillas', async () => {
    const { normalizePhone, renderTemplate } = await import('../src/main/whatsapp')
    expect(normalizePhone('55 1234 5678', '52')).toBe('525512345678')
    expect(normalizePhone('+52 1 55 1234 5678', '52')).toBe('5215512345678')
    expect(normalizePhone('', '52')).toBe('')
    expect(normalizePhone('005512345678', '52')).toBe('525512345678')
    expect(normalizePhone('525512345678', '52')).toBe('525512345678')
    const message = renderTemplate('Hola {cliente}\n\nTu cita es {fecha}', {
      cliente: 'Ana',
      fecha: ''
    })
    expect(message).toBe('Hola Ana\nTu cita es')
  })
});
