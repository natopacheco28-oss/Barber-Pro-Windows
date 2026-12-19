/**
 * Notificaciones in-app: recordatorios, avisos y avisos de citas.
 * Réplica de app/core/services/notifications_service.py
 */
import * as db from '../database'
import type { Settings } from '../settings'
import type { NotificationRow } from '@shared/types'

export class NotificationsService {
  constructor(private readonly settings: Settings) {}

  add(
    type: string,
    title: string,
    body = '',
    clientId: number | null = null,
    appointmentId: number | null = null
  ): number {
    return db.execute(
      `INSERT INTO notifications (type, title, body, client_id, appointment_id)
       VALUES (?, ?, ?, ?, ?)`,
      [type, title, body, clientId, appointmentId]
    )
  }

  list(unreadOnly = false, limit = 100): NotificationRow[] {
    let sql = `SELECT n.*, c.name AS client_name
                 FROM notifications n
            LEFT JOIN clients c ON c.id = n.client_id`
    const params: unknown[] = []
    if (unreadOnly) sql += ' WHERE n.read = 0'
    sql += ' ORDER BY n.read ASC, n.id DESC LIMIT ?'
    params.push(limit)
    return db.query<NotificationRow>(sql, params)
  }

  unreadCount(): number {
    const row = db.one<{ n: number }>('SELECT COUNT(*) AS n FROM notifications WHERE read = 0')
    return row ? Number(row.n) : 0
  }

  markRead(notificationId: number): void {
    db.execute('UPDATE notifications SET read = 1 WHERE id = ?', [notificationId])
  }

  markAllRead(): void {
    db.execute('UPDATE notifications SET read = 1 WHERE read = 0')
  }

  clearRead(): number {
    return db.executeCount('DELETE FROM notifications WHERE read = 1')
  }

  /**
   * Crea recordatorios para citas próximas que aún no se han avisado.
   * Devuelve cuántas notificaciones nuevas se crearon.
   */
  generateReminders(): number {
    if (!Boolean(this.settings.get('notifications.reminders_enabled', true))) return 0
    let minutes: number
    try {
      minutes = Number.parseInt(
        String(this.settings.get('notifications.reminder_minutes', 60)),
        10
      )
    } catch {
      minutes = 60
    }
    if (!Number.isFinite(minutes) || minutes <= 0) minutes = 60
    const now = new Date()
    const horizon = new Date(now.getTime() + minutes * 60_000)
    const pad = (n: number): string => String(n).padStart(2, '0')
    const fmt = (date: Date): string =>
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
      `${pad(date.getHours())}:${pad(date.getMinutes())}`
    const rows = db.query<{
      id: number
      starts_at: string
      client_name: string | null
      barber_name: string | null
    }>(
      `SELECT a.id, a.starts_at, c.name AS client_name, b.name AS barber_name
         FROM appointments a
         LEFT JOIN clients c ON c.id = a.client_id
         LEFT JOIN barbers b ON b.id = a.barber_id
        WHERE a.status IN ('scheduled', 'confirmed')
          AND a.starts_at >= ? AND a.starts_at <= ?
          AND NOT EXISTS (SELECT 1 FROM notifications n
                           WHERE n.appointment_id = a.id AND n.type = 'reminder')`,
      [fmt(now), fmt(horizon)]
    )
    let created = 0
    for (const row of rows) {
      const hora = String(row.starts_at).slice(11, 16)
      this.add(
        'reminder',
        `Cita próxima: ${row.client_name || 'Cliente'}`,
        `Hoy a las ${hora} con ${row.barber_name || 'el barbero'}.`,
        null,
        row.id
      )
      created += 1
    }
    return created
  }
}