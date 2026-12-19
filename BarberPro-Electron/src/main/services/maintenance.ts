/**
 * Mantenimiento y restablecimiento — réplica de app/core/services/maintenance_service.py.
 *
 * Dos niveles, ambos con respaldo automático previo y transacción única:
 * - Restablecer parcial («BORRAR»): vacía la operación y CONSERVA la
 *   configuración comercial, el catálogo, los barberos y los clientes.
 * - Restablecer TODO («REINICIAR»): deja el programa como recién instalado.
 */
import * as db from '../database'
import type { Settings } from '../settings'

// Tablas operativas (hijos antes que padres por las FK)
export const OPERATIONAL_WIPE_ORDER = [
  'notifications',
  'loyalty_ledger',
  'sale_items',
  'sales',
  'appointment_services',
  'appointments',
  'cash_movements',
  'cash_sessions'
] as const

// Tablas que se borran además en el restablecimiento total.
// ORDEN IMPORTANTE con PRAGMA foreign_keys = ON.
export const FULL_WIPE_EXTRA = ['loyalty_rewards', 'clients', 'barbers', 'services'] as const

export function resetOperationalData(): Record<string, number> {
  const counts: Record<string, number> = {}
  db.transaction(() => {
    for (const table of OPERATIONAL_WIPE_ORDER) {
      counts[table] = db.executeCount(`DELETE FROM ${table}`)
    }
    db.execute('UPDATE clients SET points = 0')
  })
  return counts
}

export function factoryReset(settings: Settings): Record<string, number> {
  const counts: Record<string, number> = {}
  db.transaction(() => {
    for (const table of [...OPERATIONAL_WIPE_ORDER, ...FULL_WIPE_EXTRA]) {
      counts[table] = db.executeCount(`DELETE FROM ${table}`)
    }
    // Reiniciar secuencias para que los folios/IDs empiecen de cero
    for (const table of [...OPERATIONAL_WIPE_ORDER, ...FULL_WIPE_EXTRA]) {
      db.execute('DELETE FROM sqlite_sequence WHERE name = ?', [table])
    }
  })
  settings.resetToDefaults()
  return counts
}