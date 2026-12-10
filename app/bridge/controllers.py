"""Controladores de datos expuestos a QML.

Todos los métodos devuelven dicts/listas simples (QVariantMap/QVariantList)
con clave ``ok`` cuando corresponde reportar éxito/error.
"""
from __future__ import annotations

from PySide6.QtCore import Slot

from app.bridge.base import BaseController


# ---------------------------------------------------------------------------
# Clientes
# ---------------------------------------------------------------------------

class ClientsController(BaseController):
    @Slot(str, result="QVariantList")
    def search(self, query: str) -> list:
        return self.ctx.clients.list_clients(query or "")

    @Slot(int, result="QVariantMap")
    def detail(self, client_id: int) -> dict:
        client = self.ctx.clients.get_client(int(client_id))
        if not client:
            return {"ok": False, "error": "Cliente no encontrado."}
        return {
            "ok": True,
            **client,
            "history": self.ctx.clients.history(int(client_id)),
            "sales": self.ctx.clients.sales_history(int(client_id)),
            "loyalty": self.ctx.clients.loyalty_history(int(client_id)),
        }

    @Slot("QVariantMap", result="QVariantMap")
    def save(self, data: dict) -> dict:
        try:
            if data.get("id"):
                client = self.ctx.clients.update_client(
                    int(data["id"]), data.get("name", ""),
                    data.get("phone", ""), data.get("notes", ""))
            else:
                client = self.ctx.clients.create_client(
                    data.get("name", ""), data.get("phone", ""),
                    data.get("notes", ""))
            return self._ok(client=client)
        except ValueError as exc:
            return self._error(str(exc))

    @Slot(int, result="QVariantMap")
    def remove(self, client_id: int) -> dict:
        try:
            self.ctx.clients.delete_client(int(client_id))
            return self._ok()
        except ValueError as exc:
            return self._error(str(exc))


# ---------------------------------------------------------------------------
# Barberos
# ---------------------------------------------------------------------------

class BarbersController(BaseController):
    @Slot(result="QVariantList")
    def list(self, include_inactive: bool = True) -> list:
        return self.ctx.barbers.list_barbers(bool(include_inactive))

    @Slot("QVariantMap", result="QVariantMap")
    def save(self, data: dict) -> dict:
        try:
            return self._ok(barber=self.ctx.barbers.save_barber(dict(data)))
        except ValueError as exc:
            return self._error(str(exc))

    @Slot(int, bool, result="QVariantMap")
    def setActive(self, barber_id: int, active: bool) -> dict:
        try:
            self.ctx.barbers.set_active(int(barber_id), bool(active))
            return self._ok()
        except ValueError as exc:
            return self._error(str(exc))

    @Slot(int, result="QVariantMap")
    def remove(self, barber_id: int) -> dict:
        try:
            self.ctx.barbers.delete_barber(int(barber_id))
            return self._ok()
        except ValueError as exc:
            return self._error(str(exc))

    @Slot(result="QVariantList")
    def stats(self) -> list:
        from datetime import date, timedelta
        today = date.today()
        month_start = today.replace(day=1).isoformat()
        out = []
        for barber in self.ctx.barbers.list_barbers(True):
            month = self.ctx.barbers.stats(barber["id"], month_start)
            total = self.ctx.barbers.stats(barber["id"], None)
            out.append({
                **barber,
                "active": bool(barber["active"]),
                "cuts_month": month["cuts"],
                "revenue_month": month["revenue"],
                "commission_month": month["commission"],
                "cuts_total": total["cuts"],
                "revenue_total": total["revenue"],
            })
        return out


# ---------------------------------------------------------------------------
# Servicios
# ---------------------------------------------------------------------------

class ServicesController(BaseController):
    @Slot(result="QVariantList")
    def list(self, include_inactive: bool = True) -> list:
        return self.ctx.services.list_services(bool(include_inactive))

    @Slot("QVariantMap", result="QVariantMap")
    def save(self, data: dict) -> dict:
        try:
            return self._ok(service=self.ctx.services.save_service(dict(data)))
        except ValueError as exc:
            return self._error(str(exc))

    @Slot(int, bool, result="QVariantMap")
    def setActive(self, service_id: int, active: bool) -> dict:
        try:
            self.ctx.services.set_active(int(service_id), bool(active))
            return self._ok()
        except ValueError as exc:
            return self._error(str(exc))

    @Slot(int, result="QVariantMap")
    def remove(self, service_id: int) -> dict:
        try:
            self.ctx.services.delete_service(int(service_id))
            return self._ok()
        except ValueError as exc:
            return self._error(str(exc))
