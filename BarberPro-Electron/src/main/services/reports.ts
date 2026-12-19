/**
 * Reportes y métricas: KPIs del panel, por período y por barbero.
 * Réplica de app/core/services/reports_service.py
 */
import * as db from '../database'

export const PERIODS = ['today', '7d', '30d', 'month', 'prev_month'] as const
export type Period = (typeof PERIODS)[number]

function isoDate(date: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Rango [inicio, fin] en formato ISO para un período. */
export function periodRange(period: string): [string, string] {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (period === 'today') {
    return [isoDate(today), isoDate(today)]
  }
  if (period === '7d') {
    const start = new Date(today.getTime() - 6 * 86_400_000)
    return [isoDate(start), isoDate(today)]
  }
  if (period === '30d') {
    const start = new Date(today.getTime() - 29 * 86_400_000)
    return [isoDate(start), isoDate(today)]
  }
  if (period === 'month') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1)
    return [isoDate(start), isoDate(today)]
  }
  if (period === 'prev_month') {
    const firstThis = new Date(today.getFullYear(), today.getMonth(), 1)
    const lastPrev = new Date(firstThis.getTime() - 86_400_000)
    const start = new Date(lastPrev.getFullYear(), lastPrev.getMonth(), 1)
    return [isoDate(start), isoDate(lastPrev)]
  }
  return [isoDate(today), isoDate(today)]
}

export class ReportsService {
  summary(period = 'today'): Record<string, unknown> {
    const [start, end] = periodRange(period)
    const row = db.one<{ tickets: number; income: number; discounts: number; clients: number }>(
      `SELECT COUNT(*) AS tickets,
              COALESCE(SUM(total), 0) AS income,
              COALESCE(SUM(discount), 0) AS discounts,
              COUNT(DISTINCT client_id) AS clients
         FROM sales WHERE date(created_at) BETWEEN date(?) AND date(?)`,
      [start, end]
    )
    const services = db.one<{ qty: number }>(
      `SELECT COALESCE(SUM(si.quantity), 0) AS qty
         FROM sale_items si JOIN sales s ON s.id = si.sale_id
        WHERE date(s.created_at) BETWEEN date(?) AND date(?)`,
      [start, end]
    )
    const tickets = row ? Number(row.tickets) : 0
    const income = row ? Number(row.income) : 0
    return {
      period,
      from: start,
      to: end,
      tickets,
      income: round2(income),
      avg_ticket: tickets ? round2(income / tickets) : 0.0,
      clients: row ? Number(row.clients ?? 0) : 0,
      services_done: services ? Number(services.qty) : 0,
      discounts: round2(row ? Number(row.discounts) : 0)
    }
  }

  incomeByDay(period = '7d'): Array<{ day: string; total: number; tickets: number }> {
    const [start, end] = periodRange(period)
    return db.query(
      `SELECT date(created_at) AS day, COALESCE(SUM(total), 0) AS total, COUNT(*) AS tickets
         FROM sales WHERE date(created_at) BETWEEN date(?) AND date(?)
        GROUP BY date(created_at) ORDER BY day`,
      [start, end]
    )
  }

  topServices(period = '30d', limit = 6): Array<{ name: string; times: number; revenue: number }> {
    const [start, end] = periodRange(period)
    return db.query(
      `SELECT si.service_name AS name, SUM(si.quantity) AS times,
              ROUND(SUM(si.line_total), 2) AS revenue
         FROM sale_items si JOIN sales s ON s.id = si.sale_id
        WHERE date(s.created_at) BETWEEN date(?) AND date(?)
        GROUP BY si.service_name
        ORDER BY times DESC, revenue DESC
        LIMIT ?`,
      [start, end, limit]
    )
  }

  barberRanking(period = '30d'): Array<Record<string, unknown>> {
    const [start, end] = periodRange(period)
    const rows = db.query<{
      barber_id: number
      name: string
      commission_type: string
      commission_value: number
      cuts: number
      revenue: number
    }>(
      `SELECT b.id AS barber_id, b.name, b.commission_type, b.commission_value,
              COUNT(s.id) AS cuts, COALESCE(SUM(s.total), 0) AS revenue
         FROM barbers b
         LEFT JOIN sales s ON s.barber_id = b.id
              AND date(s.created_at) BETWEEN date(?) AND date(?)
        GROUP BY b.id
        ORDER BY revenue DESC, cuts DESC`,
      [start, end]
    )
    return rows.map((row) => {
      const commission =
        row.commission_type === 'fixed'
          ? Number(row.cuts) * (Number(row.commission_value) || 0)
          : (Number(row.revenue) * (Number(row.commission_value) || 0)) / 100.0
      return {
        barber_id: row.barber_id,
        name: row.name,
        cuts: Number(row.cuts),
        revenue: round2(Number(row.revenue)),
        commission: round2(commission)
      }
    })
  }

  appointmentsByStatus(period = 'month'): Array<{ status: string; n: number }> {
    const [start, end] = periodRange(period)
    return db.query(
      `SELECT status, COUNT(*) AS n FROM appointments
        WHERE substr(starts_at, 1, 10) BETWEEN ? AND ?
        GROUP BY status`,
      [start, end]
    )
  }

  dashboard(): Record<string, unknown> {
    const today = isoDate(new Date())
    const row = db.one<{
      today_total: number
      pending: number
      income_today: number
      clients: number
      cuts_today: number
    }>(
      `SELECT
         (SELECT COUNT(*) FROM appointments WHERE starts_at LIKE ? || '%') AS today_total,
         (SELECT COUNT(*) FROM appointments
           WHERE starts_at LIKE ? || '%'
             AND status IN ('scheduled', 'confirmed')) AS pending,
         (SELECT COALESCE(SUM(total), 0) FROM sales
           WHERE date(created_at) = date('now', 'localtime')) AS income_today,
         (SELECT COUNT(*) FROM clients) AS clients,
         (SELECT COUNT(*) FROM sales
           WHERE date(created_at) = date('now', 'localtime')) AS cuts_today`,
      [today, today]
    )
    const weekStart = new Date()
    weekStart.setHours(0, 0, 0, 0)
    weekStart.setDate(weekStart.getDate() - 6)
    const incomeWeek = db.one<{ t: number }>(
      'SELECT COALESCE(SUM(total), 0) AS t FROM sales WHERE date(created_at) >= date(?)',
      [isoDate(weekStart)]
    )
    return {
      today_total: row ? Number(row.today_total) : 0,
      pending: row ? Number(row.pending) : 0,
      income_today: round2(row ? Number(row.income_today) : 0),
      income_week: round2(incomeWeek ? Number(incomeWeek.t) : 0),
      clients: row ? Number(row.clients) : 0,
      cuts_today: row ? Number(row.cuts_today) : 0
    }
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}