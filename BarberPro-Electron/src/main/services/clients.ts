/**
 * Clientes: alta, edición, baja, historial y puntos.
 * Réplica de app/core/services/clients_service.py
 */
import * as db from '../database'
import type { ClientRow } from '@shared/types'

function clean(text: unknown, fallback = ''): string {
  return String(text ?? fallback).trim()
}

export class ClientsService {
  listClients(search = ''): ClientRow[] {
    let sql = `
      SELECT c.*,
             (SELECT COUNT(*) FROM appointments a
               WHERE a.client_id = c.id AND a.status = 'completed') AS visits,
             (SELECT COALESCE(SUM(s.total), 0) FROM sales s
               WHERE s.client_id = c.id) AS total_spent
        FROM clients c
    `
    const params: unknown[] = []
    if (search.trim()) {
      const like = `%${search.trim()}%`
      sql += ' WHERE c.name LIKE ? OR c.phone LIKE ?'
      params.push(like, like)
    }
    sql += ' ORDER BY c.name COLLATE NOCASE'
    return db.query<ClientRow>(sql, params)
  }

  getClient(clientId: number): ClientRow | null {
    return db.one<ClientRow>(
      `SELECT c.*,
              (SELECT COUNT(*) FROM appointments a
                WHERE a.client_id = c.id AND a.status = 'completed') AS visits,
              (SELECT COALESCE(SUM(s.total), 0) FROM sales s
                WHERE s.client_id = c.id) AS total_spent
         FROM clients c WHERE c.id = ?`,
      [clientId]
    )
  }

  findByPhone(phone: string): ClientRow | null {
    const value = clean(phone)
    if (!value) return null
    return db.one<ClientRow>('SELECT * FROM clients WHERE phone = ?', [value])
  }

  createClient(name: string, phone = '', notes = ''): ClientRow {
    const cleanName = clean(name)
    const cleanPhone = clean(phone)
    if (!cleanName) throw new Error('El nombre del cliente es obligatorio.')
    if (cleanPhone && this.findByPhone(cleanPhone)) {
      throw new Error(`Ya existe un cliente con el teléfono ${cleanPhone}.`)
    }
    const id = db.execute('INSERT INTO clients (name, phone, notes) VALUES (?, ?, ?)', [
      cleanName,
      cleanPhone,
      clean(notes)
    ])
    return this.getClient(id) as ClientRow
  }

  updateClient(clientId: number, name: string, phone = '', notes = ''): ClientRow {
    const existing = this.getClient(clientId)
    if (!existing) throw new Error('El cliente no existe.')
    const cleanName = clean(name)
    const cleanPhone = clean(phone)
    if (!cleanName) throw new Error('El nombre del cliente es obligatorio.')
    const other = cleanPhone ? this.findByPhone(cleanPhone) : null
    if (other && other.id !== clientId) {
      throw new Error(`Ya existe otro cliente con el teléfono ${cleanPhone}.`)
    }
    db.execute('UPDATE clients SET name = ?, phone = ?, notes = ? WHERE id = ?', [
      cleanName,
      cleanPhone,
      clean(notes),
      clientId
    ])
    return this.getClient(clientId) as ClientRow
  }

  deleteClient(clientId: number): void {
    if (!this.getClient(clientId)) throw new Error('El cliente no existe.')
    db.transaction(() => {
      db.execute('DELETE FROM loyalty_ledger WHERE client_id = ?', [clientId])
      db.execute('UPDATE appointments SET client_id = NULL WHERE client_id = ?', [clientId])
      db.execute('UPDATE sales SET client_id = NULL WHERE client_id = ?', [clientId])
      db.execute('DELETE FROM notifications WHERE client_id = ?', [clientId])
      db.execute('DELETE FROM clients WHERE id = ?', [clientId])
    })
  }

  /** Citas completadas del cliente, más recientes primero. */
  history(clientId: number): Record<string, unknown>[] {
    return db.query(
      `SELECT a.id, a.starts_at, a.status, a.price, a.discount,
              b.name AS barber,
              (SELECT GROUP_CONCAT(s.service_name, ', ')
                 FROM appointment_services s
                WHERE s.appointment_id = a.id) AS services
         FROM appointments a
         LEFT JOIN barbers b ON b.id = a.barber_id
        WHERE a.client_id = ?
        ORDER BY a.starts_at DESC LIMIT 100`,
      [clientId]
    )
  }

  salesHistory(clientId: number): Record<string, unknown>[] {
    return db.query(
      `SELECT s.id, s.folio, s.created_at, s.total, s.payment_method,
              b.name AS barber
         FROM sales s
         LEFT JOIN barbers b ON b.id = s.barber_id
        WHERE s.client_id = ?
        ORDER BY s.created_at DESC LIMIT 100`,
      [clientId]
    )
  }

  loyaltyHistory(clientId: number): Record<string, unknown>[] {
    return db.query('SELECT * FROM loyalty_ledger WHERE client_id = ? ORDER BY id DESC LIMIT 100', [
      clientId
    ])
  }

  count(): number {
    const row = db.one<{ n: number }>('SELECT COUNT(*) AS n FROM clients')
    return row ? Number(row.n) : 0
  }
}