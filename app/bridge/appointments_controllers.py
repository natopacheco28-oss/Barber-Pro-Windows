"""Controladores de agenda (citas)."""
from __future__ import annotations

from PySide6.QtCore import Slot

from app.bridge.base import BaseController


class AppointmentsController(BaseController):
    @Slot(str, result="QVariantList")
    def listDay(self, day: str) -> list:
        return self.ctx.appointments.list_day(day)

    @Slot(str, str, result="QVariantList")
    def listRange(self, start: str, end: str) -> list:
        return self.ctx.appointments.list_range(start, end)

    @Slot(result="QVariantList")
    def upcoming(self, limit: int = 8) -> list:
        return self.ctx.appointments.list_upcoming(int(limit))

    @Slot(int, int, result="QVariantMap")
    def monthCounts(self, year: int, month: int) -> dict:
        return self.ctx.appointments.month_counts(int(year), int(month))

    @Slot(int, result="QVariantMap")
    def detail(self, appointment_id: int) -> dict:
        appointment = self.ctx.appointments.get(int(appointment_id))
        if not appointment:
            return {"ok": False, "error": "La cita no existe."}
        return {"ok": True, **appointment}

    @Slot("QVariantMap", result="QVariantMap")
    def create(self, data: dict) -> dict:
        try:
            client_id = data.get("client_id")
            new_client = (data.get("new_client_name") or "").strip()
            if not client_id and new_client:
                client = self.ctx.clients.create_client(
                    new_client, data.get("new_client_phone", ""))
                client_id = client["id"]
            service_ids = [int(s) for s in (data.get("service_ids") or [])]
            appointment = self.ctx.appointments.create(
                client_id=int(client_id) if client_id else None,
                barber_id=int(data["barber_id"]),
                service_ids=service_ids,
                date_str=str(data.get("date")),
                time_str=str(data.get("time")),
                notes=data.get("notes", ""),
                discount=float(data.get("discount") or 0),
            )
            return self._ok(appointment=appointment)
        except (ValueError, KeyError, TypeError) as exc:
            return self._error(str(exc))
        except Exception as exc:
            return self._error(f"No se pudo crear la cita: {exc}")

    @Slot(int, str, str, result="QVariantMap")
    def reschedule(self, appointment_id: int, date: str, time: str) -> dict:
        try:
            appt = self.ctx.appointments.reschedule(int(appointment_id), date, time)
            return self._ok(appointment=appt)
        except (ValueError, KeyError) as exc:
            return self._error(str(exc))

    @Slot(int, str, result="QVariantMap")
    def setStatus(self, appointment_id: int, status: str) -> dict:
        try:
            appt = self.ctx.appointments.set_status(int(appointment_id), status)
            return self._ok(appointment=appt)
        except ValueError as exc:
            return self._error(str(exc))

    @Slot(int, result="QVariantMap")
    def remove(self, appointment_id: int) -> dict:
        try:
            self.ctx.appointments.delete(int(appointment_id))
            return self._ok()
        except ValueError as exc:
            return self._error(str(exc))
