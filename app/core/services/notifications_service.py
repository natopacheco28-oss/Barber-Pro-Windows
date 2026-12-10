"""Notificaciones in-app: recordatorios, avisos y avisos de citas."""
from __future__ import annotations

from datetime import datetime, timedelta

from app.core.database import Database
from app.core.settings import Settings


class NotificationsService:
    def __init__(self, db: Database, settings: Settings):
        self.db = db
        self.settings = settings

    def add(self, type_: str, title: str, body: str = "",
            client_id: int | None = None,
            appointment_id: int | None = None) -> int:
        return self.db.execute(
            """INSERT INTO notifications (type, title, body, client_id, appointment_id)
               VALUES (?, ?, ?, ?, ?)""",
            (type_, title, body, client_id, appointment_id),
        )

    def list(self, unread_only: bool = False, limit: int = 100) -> list[dict]:
        sql = """SELECT n.*, c.name AS client_name
                    FROM notifications n
               LEFT JOIN clients c ON c.id = n.client_id"""
        if unread_only:
            sql += " WHERE n.read = 0"
        sql += " ORDER BY n.read ASC, n.id DESC LIMIT ?"
        return self.db.query(sql, (int(limit),))

    def unread_count(self) -> int:
        row = self.db.one("SELECT COUNT(*) AS n FROM notifications WHERE read = 0")
        return int(row["n"]) if row else 0

    def mark_read(self, notification_id: int) -> None:
        self.db.execute("UPDATE notifications SET read = 1 WHERE id = ?",
                        (notification_id,))

    def mark_all_read(self) -> None:
        self.db.execute("UPDATE notifications SET read = 1 WHERE read = 0")

    def clear_read(self) -> int:
        cur = self.db.execute("DELETE FROM notifications WHERE read = 1")
        return cur

    def generate_reminders(self) -> int:
        """Crea recordatorios para citas próximas que aún no se han avisado.

        Devuelve cuántas notificaciones nuevas se crearon.
        """
        if not self.settings.get("notifications.reminders_enabled", True):
            return 0
        try:
            minutes = int(self.settings.get("notifications.reminder_minutes", 60))
        except (TypeError, ValueError):
            minutes = 60
        now = datetime.now()
        horizon = now + timedelta(minutes=minutes)
        rows = self.db.query(
            """SELECT a.id, a.starts_at, c.name AS client_name, b.name AS barber_name
                 FROM appointments a
            LEFT JOIN clients c ON c.id = a.client_id
            LEFT JOIN barbers b ON b.id = a.barber_id
                WHERE a.status IN ('scheduled', 'confirmed')
                  AND a.starts_at >= ? AND a.starts_at <= ?
                  AND NOT EXISTS (SELECT 1 FROM notifications n
                                   WHERE n.appointment_id = a.id
                                     AND n.type = 'reminder')""",
            (now.strftime("%Y-%m-%d %H:%M"), horizon.strftime("%Y-%m-%d %H:%M")),
        )
        created = 0
        for row in rows:
            hora = row["starts_at"][11:16]
            self.add(
                "reminder",
                f"Cita próxima: {row['client_name'] or 'Cliente'}",
                f"Hoy a las {hora} con {row['barber_name'] or 'el barbero'}.",
                appointment_id=row["id"],
            )
            created += 1
        return created
