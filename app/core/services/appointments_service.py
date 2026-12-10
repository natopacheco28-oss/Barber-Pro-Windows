"""Agenda de citas: creación, disponibilidad, estados y consulta."""
from __future__ import annotations

from datetime import datetime, timedelta

from app.core.database import Database

ACTIVE_STATUSES = ("scheduled", "confirmed", "in_progress")
VALID_STATUSES = ("scheduled", "confirmed", "in_progress", "completed", "cancelled", "no_show")

STATUS_LABELS = {
    "scheduled": "Pendiente",
    "confirmed": "Confirmada",
    "in_progress": "En curso",
    "completed": "Completada",
    "cancelled": "Cancelada",
    "no_show": "No asistió",
}


def _parse_dt(value: str) -> datetime:
    for fmt in ("%Y-%m-%d %H:%M", "%Y-%m-%dT%H:%M", "%Y-%m-%dT%H:%M:%S",
                "%Y-%m-%d %H:%M:%S"):
        try:
            return datetime.strptime(value.strip(), fmt)
        except ValueError:
            continue
    raise ValueError(f"Fecha/hora inválida: {value!r} (usa AAAA-MM-DD HH:MM)")


def format_dt(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%d %H:%M")


class AppointmentsService:
    def __init__(self, db: Database):
        self.db = db

    # --------------------------------------------------------------
    # Consultas
    # --------------------------------------------------------------

    def _select(self) -> str:
        return """
            SELECT a.*,
                   c.name AS client_name, c.phone AS client_phone,
                   b.name AS barber_name,
                   (SELECT GROUP_CONCAT(s.service_name, ', ')
                      FROM appointment_services s
                     WHERE s.appointment_id = a.id) AS services
              FROM appointments a
              LEFT JOIN clients c ON c.id = a.client_id
              LEFT JOIN barbers b ON b.id = a.barber_id
        """

    def get(self, appointment_id: int) -> dict | None:
        return self.db.one(self._select() + " WHERE a.id = ?", (appointment_id,))

    def list_range(self, start: str, end: str) -> list[dict]:
        """Citas con inicio en [start, end), ordenadas por hora."""
        return self.db.query(
            self._select()
            + " WHERE a.starts_at >= ? AND a.starts_at < ? ORDER BY a.starts_at",
            (start, end),
        )

    def list_day(self, day: str) -> list[dict]:
        return self.list_range(f"{day} 00:00", f"{day} 23:59")

    def list_upcoming(self, limit: int = 8) -> list[dict]:
        now = datetime.now().strftime("%Y-%m-%d %H:%M")
        return self.db.query(
            self._select()
            + """ WHERE a.starts_at >= ? AND a.status IN ('scheduled','confirmed')
                 ORDER BY a.starts_at LIMIT ?""",
            (now, int(limit)),
        )

    def count_day(self, day: str) -> dict:
        rows = self.db.query(
            """SELECT status, COUNT(*) AS n FROM appointments
                WHERE starts_at LIKE ? GROUP BY status""",
            (f"{day}%",),
        )
        counts = {r["status"]: r["n"] for r in rows}
        total = sum(counts.values())
        return {"total": total, "by_status": counts}

    def find_conflicts(self, barber_id: int, starts_at: str, ends_at: str,
                       exclude_id: int | None = None) -> list[dict]:
        """Citas del mismo barbero que se empalman con el intervalo dado."""
        sql = self._select() + """
            WHERE a.barber_id = ?
              AND a.status IN ('scheduled', 'confirmed', 'in_progress')
              AND a.starts_at < ? AND a.ends_at > ?
        """
        params: list = [barber_id, ends_at, starts_at]
        if exclude_id is not None:
            sql += " AND a.id != ?"
            params.append(int(exclude_id))
        return self.db.query(sql, tuple(params))

    # --------------------------------------------------------------
    # Alta / modificación
    # --------------------------------------------------------------

    def create(self, client_id: int, barber_id: int, service_ids: list[int],
               date_str: str, time_str: str, notes: str = "",
               discount: float = 0.0) -> dict:
        if not self.db.one("SELECT id FROM clients WHERE id = ?", (client_id,)):
            raise ValueError("Selecciona un cliente válido.")
        if not self.db.one("SELECT id FROM barbers WHERE id = ?", (barber_id,)):
            raise ValueError("Selecciona un barbero válido.")
        service_ids = [int(s) for s in (service_ids or [])]
        if not service_ids:
            raise ValueError("Selecciona al menos un servicio.")

        placeholders = ",".join("?" for _ in service_ids)
        services = self.db.query(
            f"SELECT * FROM services WHERE id IN ({placeholders})",
            tuple(service_ids),
        )
        if len(services) != len(set(service_ids)):
            raise ValueError("Algún servicio seleccionado no existe.")

        duration = sum(int(s["duration_min"]) for s in services)
        price = sum(float(s["price"]) for s in services)
        try:
            start = _parse_dt(f"{date_str} {time_str}")
        except ValueError:
            raise ValueError("Fecha u hora inválida.") from None
        end = start + timedelta(minutes=duration)
        starts_at = format_dt(start)
        ends_at = format_dt(end)

        discount = max(0.0, float(discount or 0))
        if discount > price:
            raise ValueError("El descuento no puede ser mayor al total.")

        conflicts = self.find_conflicts(barber_id, starts_at, ends_at)
        if conflicts:
            c = conflicts[0]
            raise ValueError(
                f"El barbero ya tiene una cita a esa hora "
                f"({c['starts_at'][11:16]}–{c['ends_at'][11:16]}, "
                f"{c.get('client_name') or 'sin cliente'})."
            )

        with self.db.transaction() as conn:
            cur = conn.execute(
                """INSERT INTO appointments
                   (client_id, barber_id, starts_at, ends_at, status,
                    price, discount, notes)
                   VALUES (?, ?, ?, ?, 'scheduled', ?, ?, ?)""",
                (client_id, barber_id, starts_at, ends_at, price,
                 discount, (notes or "").strip()),
            )
            appt_id = cur.lastrowid
            for s in services:
                conn.execute(
                    """INSERT INTO appointment_services
                       (appointment_id, service_id, service_name, price, duration_min)
                       VALUES (?, ?, ?, ?, ?)""",
                    (appt_id, s["id"], s["name"], s["price"], s["duration_min"]),
                )
        return self.get(appt_id)

    def reschedule(self, appointment_id: int, date_str: str, time_str: str) -> dict:
        appt = self.get(appointment_id)
        if not appt:
            raise ValueError("La cita no existe.")
        if appt["status"] in ("completed", "cancelled", "no_show"):
            raise ValueError("No se puede reprogramar una cita finalizada o cancelada.")
        start = _parse_dt(f"{date_str} {time_str}")
        original_start = datetime.strptime(appt["starts_at"], "%Y-%m-%d %H:%M")
        duration = datetime.strptime(appt["ends_at"], "%Y-%m-%d %H:%M") - original_start
        end = start + duration
        starts_at, ends_at = format_dt(start), format_dt(end)
        conflicts = self.find_conflicts(appt["barber_id"], starts_at, ends_at,
                                        exclude_id=appointment_id)
        if conflicts:
            raise ValueError("El barbero ya tiene una cita en ese horario.")
        self.db.execute(
            "UPDATE appointments SET starts_at = ?, ends_at = ?,"
            " updated_at = datetime('now','localtime') WHERE id = ?",
            (starts_at, ends_at, appointment_id),
        )
        return self.get(appointment_id)

    def set_status(self, appointment_id: int, status: str) -> dict:
        if status not in VALID_STATUSES:
            raise ValueError("Estado de cita inválido.")
        appt = self.get(appointment_id)
        if not appt:
            raise ValueError("La cita no existe.")
        current = appt["status"]
        if current == status:
            return appt
        allowed = {
            "scheduled": {"confirmed", "cancelled", "no_show"},
            "confirmed": {"in_progress", "cancelled", "no_show", "scheduled"},
            "in_progress": {"completed", "cancelled"},
            "completed": set(),
            "cancelled": {"scheduled"},
            "no_show": {"scheduled"},
        }
        if status not in allowed[current]:
            raise ValueError(
                f"No se puede pasar de «{STATUS_LABELS.get(current, current)}» "
                f"a «{STATUS_LABELS.get(status, status)}»."
            )
        self.db.execute(
            "UPDATE appointments SET status = ?,"
            " updated_at = datetime('now','localtime') WHERE id = ?",
            (status, appointment_id),
        )
        return self.get(appointment_id)

    def delete(self, appointment_id: int) -> None:
        appt = self.get(appointment_id)
        if not appt:
            raise ValueError("La cita no existe.")
        if appt["status"] in ("completed",):
            raise ValueError("No se puede borrar una cita completada; conserva el historial.")
        self.db.execute("DELETE FROM appointments WHERE id = ?", (appointment_id,))

    # --------------------------------------------------------------
    def day_view(self, day: str) -> list[dict]:
        """Agenda del día con servicios concatenados, lista para la UI."""
        return self.list_day(day)

    def month_counts(self, year: int, month: int) -> dict[str, int]:
        """Cantidad de citas por día (YYYY-MM-DD → total) para el calendario."""
        prefix = f"{year:04d}-{month:02d}"
        rows = self.db.query(
            """SELECT substr(starts_at, 1, 10) AS day, COUNT(*) AS n
                 FROM appointments
                WHERE starts_at LIKE ? AND status != 'cancelled'
                GROUP BY day""",
            (f"{prefix}%",),
        )
        return {r["day"]: r["n"] for r in rows}
