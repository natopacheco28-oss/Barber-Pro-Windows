/**
 * Catálogo de servicios de la barbería.
 * Réplica de app/core/services/services_service.py
 */
import * as db from '../database'
import type { ServiceRow } from '@shared/types'

export const DEFAULT_SERVICES: Array<[string, string, number, number]> = [
  ['Corte clásico', 'Corte de cabello tradicional', 150.0, 30],
  ['Corte + Barba', 'Corte de cabello más perfilado de barba', 220.0, 45],
  ['Barba', 'Perfilado y arreglo de barba', 100.0, 20],
  ['Afeitado clásico', 'Afeitado con navaja y toalla caliente', 180.0, 30],
  ['Arreglo de ceja', 'Perfilado de ceja', 80.0, 15],
  ['Tinte / Color', 'Coloración profesional', 400.0, 60],
  ['Mechas', 'Mechas y estilizado', 500.0, 90],
  ['Corte infantil', 'Corte para niños', 120.0, 30]
]

export class ServicesService {
  /** Inserta los servicios básicos si el catálogo está vacío. */
  seedDefaults(): number {
    const row = db.one<{ n: number }>('SELECT COUNT(*) AS n FROM services')
    if (row && Number(row.n)) return 0
    db.transaction(() => {
      DEFAULT_SERVICES.forEach(([name, description, price, duration], index) => {
        db.execute(
          'INSERT INTO services (name, description, price, duration_min, sort_order)' +
            ' VALUES (?, ?, ?, ?, ?)',
          [name, description, price, duration, index]
        )
      })
    })
    return DEFAULT_SERVICES.length
  }

  listServices(includeInactive = true): ServiceRow[] {
    let sql = 'SELECT * FROM services'
    if (!includeInactive) sql += ' WHERE active = 1'
    return db.query<ServiceRow>(
      sql + ' ORDER BY active DESC, sort_order, name COLLATE NOCASE'
    )
  }

  getService(serviceId: number): ServiceRow | null {
    return db.one<ServiceRow>('SELECT * FROM services WHERE id = ?', [serviceId])
  }

  saveService(data: Record<string, unknown>): ServiceRow {
    const name = String(data.name ?? '').trim()
    if (!name) throw new Error('El nombre del servicio es obligatorio.')
    let price: number
    let duration: number
    try {
      price = Number(data.price ?? 0)
      duration = Number(data.duration_min ?? 30)
    } catch {
      throw new Error('Precio o duración inválidos.')
    }
    if (!Number.isFinite(price) || !Number.isFinite(duration)) {
      throw new Error('Precio o duración inválidos.')
    }
    if (price < 0) throw new Error('El precio no puede ser negativo.')
    if (duration <= 0) throw new Error('La duración debe ser mayor a cero.')
    const description = String(data.description ?? '').trim()

    const serviceId = data.id ? Number(data.id) : 0
    try {
      if (serviceId) {
        if (!this.getService(serviceId)) throw new Error('El servicio no existe.')
        db.execute(
          'UPDATE services SET name=?, description=?, price=?, duration_min=? WHERE id=?',
          [name, description, price, duration, serviceId]
        )
        return this.getService(serviceId) as ServiceRow
      }
      const newId = db.execute(
        'INSERT INTO services (name, description, price, duration_min) VALUES (?, ?, ?, ?)',
        [name, description, price, duration]
      )
      return this.getService(newId) as ServiceRow
    } catch (error) {
      const message = String(error)
      if (message.includes('UNIQUE')) {
        throw new Error(`Ya existe un servicio llamado «${name}».`)
      }
      throw error
    }
  }

  setActive(serviceId: number, active: boolean): void {
    if (!this.getService(serviceId)) throw new Error('El servicio no existe.')
    db.execute('UPDATE services SET active = ? WHERE id = ?', [active ? 1 : 0, serviceId])
  }

  deleteService(serviceId: number): void {
    const usage = db.one<{ n: number }>(
      'SELECT COUNT(*) AS n FROM appointment_services WHERE service_id = ?',
      [serviceId]
    )
    if (usage && Number(usage.n)) {
      this.setActive(serviceId, false)
      throw new Error('El servicio tiene historial; se desactivó en lugar de eliminarse.')
    }
    db.execute('DELETE FROM services WHERE id = ?', [serviceId])
  }

  count(): number {
    const row = db.one<{ n: number }>('SELECT COUNT(*) AS n FROM services WHERE active = 1')
    return row ? Number(row.n) : 0
  }
}