/**
 * Barberos: alta, edición, baja y estadísticas de productividad.
 * Réplica de app/core/services/barbers_service.py
 */
import * as db from '../database'
import type { BarberRow } from '@shared/types'
import type { CommissionType } from '@shared/constants'

export interface BarberStatsRow extends BarberRow {
  cuts_month: number
  revenue_month: number
  commission_month: number
  cuts_week: number
  revenue_week: number
  commission_week: number
  cuts_today: number
  revenue_today: number
  commission_today: number
  cuts_total: number
  revenue_total: number
}

/** Historial de cortes/ingresos de un día concreto. */
export interface BarberDayRow {
  day: string
  cuts: number
  revenue: number
  commission: number
}

export interface BarberStats {
  barber_id: number
  cuts: number
  revenue: number
  commission: number
}

/** Fecha local YYYY-MM-DD (evita desfases por usar UTC). */
function localISO(date = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const todayISO = (): string => localISO()

/** Lunes de la semana actual en curso. */
function weekStartISO(): string {
  const date = new Date()
  const day = date.getDay() || 7 // domingo = 7
  date.setDate(date.getDate() - day + 1)
  return localISO(date)
}

const nowMonthStart = (): string => localISO().slice(0, 8) + '01'

/** Comisión según el tipo configurado (porcentaje o monto fijo por corte). */
function commissionOf(row: BarberRow, cuts: number, revenue: number): number {
  const value = Number(row.commission_value ?? 0) || 0
  return round2(
    row.commission_type === 'fixed' ? cuts * value : (revenue * value) / 100.0
  )
}

export class BarbersService {
  listBarbers(includeInactive = true): BarberRow[] {
    let sql = 'SELECT * FROM barbers'
    if (!includeInactive) sql += ' WHERE active = 1'
    return db.query<BarberRow>(sql + ' ORDER BY active DESC, name COLLATE NOCASE')
  }

  getBarber(barberId: number): BarberRow | null {
    return db.one<BarberRow>('SELECT * FROM barbers WHERE id = ?', [barberId])
  }

  saveBarber(data: Record<string, unknown>): BarberRow {
    const name = String(data.name ?? '').trim()
    if (!name) throw new Error('El nombre del barbero es obligatorio.')
    const phone = String(data.phone ?? '').trim()
    const specialty = String(data.specialty ?? '').trim()
    const color = String(data.color || '#4778E8').trim()
    const commissionType = (data.commission_type ?? 'percent') as CommissionType
    if (commissionType !== 'percent' && commissionType !== 'fixed') {
      throw new Error('Tipo de comisión inválido.')
    }
    let commissionValue: number
    try {
      commissionValue = Number(data.commission_value ?? 0)
    } catch {
      throw new Error('La comisión debe ser un número.')
    }
    if (!Number.isFinite(commissionValue)) throw new Error('La comisión debe ser un número.')
    if (commissionValue < 0) throw new Error('La comisión no puede ser negativa.')

    const barberId = data.id ? Number(data.id) : 0
    if (barberId) {
      if (!this.getBarber(barberId)) throw new Error('El barbero no existe.')
      db.execute(
        `UPDATE barbers SET name=?, phone=?, specialty=?, color=?,
                commission_type=?, commission_value=? WHERE id=?`,
        [name, phone, specialty, color, commissionType, commissionValue, barberId]
      )
      return this.getBarber(barberId) as BarberRow
    }
    const newId = db.execute(
      `INSERT INTO barbers (name, phone, specialty, color, commission_type, commission_value)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name, phone, specialty, color, commissionType, commissionValue]
    )
    return this.getBarber(newId) as BarberRow
  }

  setActive(barberId: number, active: boolean): void {
    if (!this.getBarber(barberId)) throw new Error('El barbero no existe.')
    db.execute('UPDATE barbers SET active = ? WHERE id = ?', [active ? 1 : 0, barberId])
  }

  /**
   * Elimina el barbero si no tiene historial; si tiene citas o ventas
   * registradas se desactiva para conservar la integridad histórica.
   */
  deleteBarber(barberId: number): void {
    const usage = db.one<{ appts: number; sales: number }>(
      `SELECT
         (SELECT COUNT(*) FROM appointments WHERE barber_id = ?) AS appts,
         (SELECT COUNT(*) FROM sales WHERE barber_id = ?) AS sales`,
      [barberId, barberId]
    )
    if (usage && (Number(usage.appts) || Number(usage.sales))) {
      this.setActive(barberId, false)
      throw new Error(
        'El barbero tiene historial (citas o ventas); se desactivó ' +
          'en lugar de eliminarse para conservar los reportes.'
      )
    }
    db.execute('DELETE FROM barbers WHERE id = ?', [barberId])
  }

  /** Cortes, ingresos y comisión de un barbero desde `since` (YYYY-MM-DD). */
  stats(barberId: number, since?: string | null): BarberStats {
    const params: unknown[] = [barberId]
    let where = 's.barber_id = ?'
    if (since) {
      where += " AND date(s.created_at) >= date(?)"
      params.push(since)
    }
    const row = db.one<{ cuts: number; revenue: number }>(
      `SELECT COUNT(*) AS cuts, COALESCE(SUM(s.total), 0) AS revenue
         FROM sales s WHERE ${where}`,
      params
    )
    const barber = this.getBarber(barberId) ?? ({} as BarberRow)
    const cuts = row ? Number(row.cuts) : 0
    const revenue = row ? Number(row.revenue) : 0.0
    const commissionValue = Number(barber.commission_value ?? 0) || 0
    const commission =
      barber.commission_type === 'fixed'
        ? cuts * commissionValue
        : (revenue * commissionValue) / 100.0
    return {
      barber_id: barberId,
      cuts,
      revenue: round2(revenue),
      commission: round2(commission)
    }
  }

  /** Métricas de productividad para la tarjeta de cada barbero. */
  statsAll(): BarberStatsRow[] {
    const monthStart = nowMonthStart()
    const weekStart = weekStartISO()
    const today = todayISO()
    return db.query<BarberStatsRow>(
      `SELECT b.*,
              (SELECT COUNT(*) FROM sales s
                WHERE s.barber_id = b.id
                  AND date(s.created_at) >= date(?)) AS cuts_month,
              (SELECT COALESCE(SUM(s.total), 0) FROM sales s
                WHERE s.barber_id = b.id
                  AND date(s.created_at) >= date(?)) AS revenue_month,
              (SELECT COUNT(*) FROM sales s
                WHERE s.barber_id = b.id
                  AND date(s.created_at) >= date(?)) AS cuts_week,
              (SELECT COALESCE(SUM(s.total), 0) FROM sales s
                WHERE s.barber_id = b.id
                  AND date(s.created_at) >= date(?)) AS revenue_week,
              (SELECT COUNT(*) FROM sales s
                WHERE s.barber_id = b.id
                  AND date(s.created_at) = date(?)) AS cuts_today,
              (SELECT COALESCE(SUM(s.total), 0) FROM sales s
                WHERE s.barber_id = b.id
                  AND date(s.created_at) = date(?)) AS revenue_today,
              (SELECT COUNT(*) FROM sales s
                WHERE s.barber_id = b.id) AS cuts_total,
              (SELECT COALESCE(SUM(s.total), 0) FROM sales s
                WHERE s.barber_id = b.id) AS revenue_total
         FROM barbers b
        ORDER BY active DESC, name COLLATE NOCASE`,
      [monthStart, monthStart, weekStart, weekStart, today, today]
    ).map((row) => ({
      ...row,
      commission_month: commissionOf(row, Number(row.cuts_month), Number(row.revenue_month)),
      commission_week: commissionOf(row, Number(row.cuts_week), Number(row.revenue_week)),
      commission_today: commissionOf(row, Number(row.cuts_today), Number(row.revenue_today))
    }))
  }

  /** Historial diario (últimos N días) de cortes e ingresos de un barbero. */
  dailyHistory(barberId: number, days = 14): BarberDayRow[] {
    const barber = this.getBarber(barberId) ?? ({} as BarberRow)
    const since = new Date()
    since.setDate(since.getDate() - (days - 1))
    const rows = db.query<{ day: string; cuts: number; revenue: number }>(
      `SELECT date(s.created_at) AS day,
              COUNT(*) AS cuts,
              COALESCE(SUM(s.total), 0) AS revenue
         FROM sales s
        WHERE s.barber_id = ? AND date(s.created_at) >= date(?)
        GROUP BY date(s.created_at)
        ORDER BY day DESC`,
      [barberId, localISO(since)]
    )
    return rows.map((row) => ({
      day: row.day,
      cuts: Number(row.cuts),
      revenue: round2(Number(row.revenue)),
      commission: commissionOf(barber, Number(row.cuts), Number(row.revenue))
    }))
  }

  count(): number {
    const row = db.one<{ n: number }>('SELECT COUNT(*) AS n FROM barbers WHERE active = 1')
    return row ? Number(row.n) : 0
  }
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100
}