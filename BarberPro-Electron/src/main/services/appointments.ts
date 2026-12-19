/**
 * Agenda de citas: creación, disponibilidad, estados y consulta.
 * Réplica de app/core/services/appointments_service.py
 */
import * as db from '../database'
import type { AppointmentRow, AppointmentStatus } from '@shared/types'
import {
  APPOINTMENT_ACTIVE_STATUSES,
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_STATUS_TRANSITIONS
} from '@shared/constants'

/** Parsea 'YYYY-MM-DD HH:MM' (y variantes ISO) igual que el servicio Python. */
export function parseDt(value: string): Date {
  const trimmed = String(value ?? '').trim()
  const formats = [
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/,
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/
  ]
  for (const format of formats) {
    const match = trimmed.match(format)
    if (match) {
      const [, y, mo, d, h, mi] = match
      const date = new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), 0, 0)
      if (
        date.getFullYear() === Number(y) &&
        date.getMonth() === Number(mo) - 1 &&
        date.getDate() === Number(d) &&
        date.getHours() === Number(h) &&
        date.getMinutes() === Number(mi)
      ) {
        return date
      }
      throw new Error(`Fecha/hora inválida: ${value}`)
    }
  }
  throw new Error(`Fecha/hora inválida: ${value} (usa AAAA-MM-DD HH:MM)`)
}

/** Formatea una fecha local como 'YYYY-MM-DD HH:MM'. */
export function formatDt(date: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    ` ${pad(date.getHours())}:${pad(date.getMinutes())}`
  )
}

function nowLocal(): Date {
  return new Date()
}

export class AppointmentsService {
  private select(): string {
    return `
      SELECT a.*,
             c.name AS client_name, c.phone AS client_phone,
             b.name AS barber_name,
             (SELECT GROUP_CONCAT(s.service_name, ', ')
                FROM appointment_services s
               WHERE s.appointment_id = a.id) AS services
        FROM appointments a
        LEFT JOIN clients c ON c.id = a.client_id
        LEFT JOIN barbers b ON b.id = a.barber_id
    `
  }

  get(appointmentId: number): AppointmentRow | null {
    return db.one<AppointmentRow>(this.select() + ' WHERE a.id = ?', [appointmentId])
  }

  /** Citas con inicio en [start, end), ordenadas por hora. */
  listRange(start: string, end: string): AppointmentRow[] {
    return db.query<AppointmentRow>(
      this.select() + ' WHERE a.starts_at >= ? AND a.starts_at < ? ORDER BY a.starts_at',
      [start, end]
    )
  }

  listDay(day: string): AppointmentRow[] {
    return this.listRange(`${day} 00:00`, `${day} 23:59`)
  }

  listUpcoming(limit = 8): AppointmentRow[] {
    const now = formatDt(nowLocal())
    return db.query<AppointmentRow>(
      this.select() +
        " WHERE a.starts_at >= ? AND a.status IN ('scheduled','confirmed')" +
        ' ORDER BY a.starts_at LIMIT ?',
      [now, limit]
    )
  }

  countDay(day: string): { total: number; by_status: Record<string, number> } {
    const rows = db.query<{ status: string; n: number }>(
      'SELECT status, COUNT(*) AS n FROM appointments WHERE starts_at LIKE ? GROUP BY status',
      [`${day}%`]
    )
    const counts: Record<string, number> = {}
    for (const row of rows) counts[row.status] = Number(row.n)
    return { total: rows.reduce((sum, row) => sum + Number(row.n), 0), by_status: counts }
  }

  /** Citas del mismo barbero que se empalman con el intervalo dado. */
  findConflicts(
    barberId: number,
    startsAt: string,
    endsAt: string,
    excludeId?: number | null
  ): AppointmentRow[] {
    let sql =
      this.select() +
      ` WHERE a.barber_id = ?
        AND a.status IN ('scheduled', 'confirmed', 'in_progress')
        AND a.starts_at < ? AND a.ends_at > ?`
    const params: unknown[] = [barberId, endsAt, startsAt]
    if (excludeId != null) {
      sql += ' AND a.id != ?'
      params.push(excludeId)
    }
    return db.query<AppointmentRow>(sql, params)
  }

  create(
    clientId: number,
    barberId: number,
    serviceIds: number[],
    dateStr: string,
    timeStr: string,
    notes = '',
    discount = 0.0
  ): AppointmentRow {
    if (!db.one('SELECT id FROM clients WHERE id = ?', [clientId])) {
      throw new Error('Selecciona un cliente válido.')
    }
    if (!db.one('SELECT id FROM barbers WHERE id = ?', [barberId])) {
      throw new Error('Selecciona un barbero válido.')
    }
    const ids = (serviceIds ?? []).map((value) => Number(value))
    if (!ids.length) throw new Error('Selecciona al menos un servicio.')

    const placeholders = ids.map(() => '?').join(',')
    const services = db.query<{
      id: number
      name: string
      price: number
      duration_min: number
    }>(`SELECT * FROM services WHERE id IN (${placeholders})`, ids)
    if (services.length !== new Set(ids).size) {
      throw new Error('Algún servicio seleccionado no existe.')
    }

    const duration = services.reduce((sum, s) => sum + Number(s.duration_min), 0)
    const price = services.reduce((sum, s) => sum + Number(s.price), 0)
    let start: Date
    try {
      start = parseDt(`${dateStr} ${timeStr}`)
    } catch {
      throw new Error('Fecha u hora inválida.')
    }
    const end = new Date(start.getTime() + duration * 60_000)
    const startsAt = formatDt(start)
    const endsAt = formatDt(end)

    const discountValue = Math.max(0, Number(discount ?? 0))
    if (discountValue > price) {
      throw new Error('El descuento no puede ser mayor al total.')
    }

    const conflicts = this.findConflicts(barberId, startsAt, endsAt)
    if (conflicts.length) {
      const first = conflicts[0]
      throw new Error(
        `El barbero ya tiene una cita a esa hora ` +
          `(${String(first.starts_at).slice(11, 16)}–${String(first.ends_at).slice(11, 16)}, ` +
          `${first.client_name || 'sin cliente'}).`
      )
    }

    let appointmentId = 0
    db.transaction(() => {
      appointmentId = db.execute(
        `INSERT INTO appointments
           (client_id, barber_id, starts_at, ends_at, status, price, discount, notes)
         VALUES (?, ?, ?, ?, 'scheduled', ?, ?, ?)`,
        [clientId, barberId, startsAt, endsAt, price, discountValue, String(notes ?? '').trim()]
      )
      for (const service of services) {
        db.execute(
          `INSERT INTO appointment_services
             (appointment_id, service_id, service_name, price, duration_min)
           VALUES (?, ?, ?, ?, ?)`,
          [
            appointmentId,
            service.id,
            service.name,
            service.price,
            service.duration_min
          ]
        )
      }
    })
    return this.get(appointmentId) as AppointmentRow
  }

  reschedule(appointmentId: number, dateStr: string, timeStr: string): AppointmentRow {
    const appt = this.get(appointmentId)
    if (!appt) throw new Error('La cita no existe.')
    if (['completed', 'cancelled', 'no_show'].includes(appt.status)) {
      throw new Error('No se puede reprogramar una cita finalizada o cancelada.')
    }
    const start = parseDt(`${dateStr} ${timeStr}`)
    const originalStart = parseDt(appt.starts_at)
    const originalEnd = parseDt(appt.ends_at)
    const durationMs = originalEnd.getTime() - originalStart.getTime()
    const end = new Date(start.getTime() + durationMs)
    const startsAt = formatDt(start)
    const endsAt = formatDt(end)
    const conflicts = this.findConflicts(
      appt.barber_id as number,
      startsAt,
      endsAt,
      appointmentId
    )
    if (conflicts.length) {
      throw new Error('El barbero ya tiene una cita en ese horario.')
    }
    db.execute(
      "UPDATE appointments SET starts_at = ?, ends_at = ?, updated_at = datetime('now','localtime') WHERE id = ?",
      [startsAt, endsAt, appointmentId]
    )
    return this.get(appointmentId) as AppointmentRow
  }

  setStatus(appointmentId: number, status: string): AppointmentRow {
    if (!(APPOINTMENT_STATUS_TRANSITIONS as Record<string, string[]>)[status]) {
      throw new Error('Estado de cita inválido.')
    }
    const appt = this.get(appointmentId)
    if (!appt) throw new Error('La cita no existe.')
    const current = appt.status
    if (current === status) return appt
    const allowed: Record<string, string[]> = {
      scheduled: ['confirmed', 'cancelled', 'no_show'],
      confirmed: ['in_progress', 'cancelled', 'no_show', 'scheduled'],
      in_progress: ['completed', 'cancelled'],
      completed: [],
      cancelled: ['scheduled'],
      no_show: ['scheduled']
    }
    if (!allowed[current].includes(status)) {
      throw new Error(
        `No se puede pasar de «${APPOINTMENT_STATUS_LABELS[current as AppointmentStatus] ?? current}» ` +
          `a «${APPOINTMENT_STATUS_LABELS[status as AppointmentStatus] ?? status}».`
      )
    }
    db.execute(
      "UPDATE appointments SET status = ?, updated_at = datetime('now','localtime') WHERE id = ?",
      [status, appointmentId]
    )
    return this.get(appointmentId) as AppointmentRow
  }

  delete(appointmentId: number): void {
    const appt = this.get(appointmentId)
    if (!appt) throw new Error('La cita no existe.')
    if (appt.status === 'completed') {
      throw new Error('No se puede borrar una cita completada; conserva el historial.')
    }
    db.execute('DELETE FROM appointments WHERE id = ?', [appointmentId])
  }

  dayView(day: string): AppointmentRow[] {
    return this.listDay(day)
  }

  /** Cantidad de citas por día (YYYY-MM-DD → total) para el calendario. */
  monthCounts(year: number, month: number): Record<string, number> {
    const prefix = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`
    const rows = db.query<{ day: string; n: number }>(
      `SELECT substr(starts_at, 1, 10) AS day, COUNT(*) AS n
         FROM appointments
        WHERE starts_at LIKE ? AND status != 'cancelled'
        GROUP BY day`,
      [`${prefix}%`]
    )
    const counts: Record<string, number> = {}
    for (const row of rows) counts[row.day] = Number(row.n)
    return counts
  }
}

export { APPOINTMENT_ACTIVE_STATUSES }