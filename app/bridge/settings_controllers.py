"""Controladores de configuración, impresión y WhatsApp."""
from __future__ import annotations

import shutil
from pathlib import Path

from PySide6.QtCore import QUrl, Slot
from PySide6.QtGui import QDesktopServices

from app.bridge.base import BaseController
from app.core.paths import images_dir, logo_asset_path, portable_path, resolve_portable
from app.core.whatsapp import build_whatsapp_url, render_template
from app.printing.printer import PrinterManager, list_printers
from app.printing.ticket_builder import (
    build_sale_ticket_text,
    build_test_ticket_text,
)


def _resolve_logo_path(settings) -> str | None:
    stored = str(settings.get("business.logo_path", "") or "").strip()
    if stored:
        path = resolve_portable(stored)
        if path.exists():
            return str(path)
    default_logo = logo_asset_path()
    return str(default_logo) if default_logo.exists() else None


class SettingsController(BaseController):
    @Slot(str, result="QVariant")
    def getValue(self, key: str):
        return self.ctx.settings.get(key)

    @Slot(str, "QVariant", result=bool)
    def setValue(self, key: str, value) -> bool:
        try:
            self.ctx.settings.set(key, value)
            return True
        except Exception:
            return False

    @Slot(result="QVariantMap")
    def businessProfile(self) -> dict:
        s = self.ctx.settings
        return {
            "name": s.get("business.name", ""),
            "address": s.get("business.address", ""),
            "phone": s.get("business.phone", ""),
            "whatsapp": s.get("business.whatsapp", ""),
            "email": s.get("business.email", ""),
            "currency": s.get("business.currency", "MXN"),
            "currency_symbol": s.get("business.currency_symbol", "$"),
            "open_time": s.get("business.open_time", "09:00"),
            "close_time": s.get("business.close_time", "20:00"),
            "default_duration": s.get("business.default_duration", 30),
            "logo_path": _resolve_logo_path(s) or "",
        }

    @Slot("QVariantMap", result="QVariantMap")
    def saveBusinessProfile(self, data: dict) -> dict:
        name = (data.get("name") or "").strip()
        if not name:
            return self._error("El nombre del negocio es obligatorio.")
        try:
            duration = int(data.get("default_duration", 30))
        except (TypeError, ValueError):
            duration = 30
        duration = max(5, duration)
        self.ctx.settings.update({
            "business.configured": True,
            "business.name": name,
            "business.address": (data.get("address") or "").strip(),
            "business.phone": (data.get("phone") or "").strip(),
            "business.whatsapp": (data.get("whatsapp") or "").strip(),
            "business.email": (data.get("email") or "").strip(),
            "business.currency": (data.get("currency") or "MXN").strip() or "MXN",
            "business.currency_symbol": (data.get("currency_symbol") or "$").strip() or "$",
            "business.open_time": (data.get("open_time") or "09:00").strip(),
            "business.close_time": (data.get("close_time") or "20:00").strip(),
            "business.default_duration": duration,
        })
        return self._ok()

    @Slot(str, result="QVariantMap")
    def setLogoFromPath(self, source_path: str) -> dict:
        src = Path(source_path)
        if not src.exists():
            return self._error("El archivo de imagen no existe.")
        dest_dir = images_dir()
        dest_dir.mkdir(parents=True, exist_ok=True)
        dest = dest_dir / f"logo{src.suffix.lower() or '.png'}"
        try:
            shutil.copy2(src, dest)
        except OSError as exc:
            return self._error(f"No se pudo copiar el logotipo: {exc}")
        self.ctx.settings.set("business.logo_path", portable_path(dest))
        return self._ok(path=str(dest))

    # ---- Ticket ─────────────────────────────────────────────────────────

    @Slot(result="QVariantMap")
    def ticketSettings(self) -> dict:
        s = self.ctx.settings
        return {
            "footer": s.get("ticket.footer", ""),
            "header_note": s.get("ticket.header_note", ""),
            "width_chars": s.get("ticket.width_chars", 48),
            "printer_name": s.get("ticket.printer_name", ""),
            "show_logo": bool(s.get("ticket.show_logo", True)),
            "auto_cut": bool(s.get("ticket.auto_cut", True)),
            "auto_print": bool(s.get("ticket.auto_print", True)),
            "open_drawer": bool(s.get("ticket.open_drawer", False)),
            "printers": list_printers(),
        }

    @Slot("QVariantMap", result="QVariantMap")
    def saveTicketSettings(self, data: dict) -> dict:
        values = {}
        for key in ("footer", "header_note", "printer_name"):
            if key in data:
                values[f"ticket.{key}"] = str(data.get(key) or "")
        if "width_chars" in data:
            try:
                width = int(data["width_chars"])
            except (TypeError, ValueError):
                width = 48
            values["ticket.width_chars"] = 32 if width <= 40 else 48
        for key in ("show_logo", "auto_cut", "auto_print", "open_drawer"):
            if key in data:
                values[f"ticket.{key}"] = bool(data[key])
        self.ctx.settings.update(values)
        return self._ok()

    @Slot(result=str)
    def ticketPreview(self) -> str:
        return build_test_ticket_text(self.ctx.settings)

    @Slot(result="QVariantMap")
    def testPrint(self) -> dict:
        manager = PrinterManager(self.ctx.settings)
        logo = _resolve_logo_path(self.ctx.settings)
        ok, message = manager.print_sale_ticket(
            build_test_ticket_text(self.ctx.settings), logo)
        return {"ok": ok, "message": message}

    # ---- Impresión de ventas --------------------------------------------

    @Slot(int, result="QVariantMap")
    def printSale(self, sale_id: int) -> dict:
        sale = self.ctx.cash.get_sale(int(sale_id))
        if not sale:
            return self._error("La venta no existe.")
        client = None
        if sale.get("client_id"):
            client = self.ctx.clients.get_client(int(sale["client_id"]))
        payload = dict(sale)
        payload["points_balance"] = client["points"] if client else None
        text = build_sale_ticket_text(payload, self.ctx.settings)
        logo = _resolve_logo_path(self.ctx.settings)
        ok, message = PrinterManager(self.ctx.settings).print_sale_ticket(text, logo)
        return {"ok": ok, "message": message}

    @Slot(int, result=str)
    def saleTicketText(self, sale_id: int) -> str:
        sale = self.ctx.cash.get_sale(int(sale_id))
        if not sale:
            return ""
        return build_sale_ticket_text(dict(sale), self.ctx.settings)


class WhatsAppController(BaseController):
    @Slot(str, str, str, result=str)
    def appointmentMessage(self, appointment_id: str, kind: str, client_phone: str = "") -> str:
        """Construye el mensaje (confirmación o recordatorio)."""
        try:
            appt = self.ctx.appointments.get(int(appointment_id))
        except (TypeError, ValueError):
            return ""
        if not appt:
            return ""
        s = self.ctx.settings
        template = s.get(
            "whatsapp.reminder_template" if kind == "reminder"
            else "whatsapp.confirm_template")
        start = str(appt.get("starts_at", ""))
        values = {
            "cliente": appt.get("client_name") or "cliente",
            "negocio": s.get("business.name", "Barber Pro"),
            "fecha": start[:10],
            "hora": start[11:16],
            "servicio": appt.get("services") or "servicio",
            "barbero": appt.get("barber_name") or "",
            "precio": str(appt.get("price", "")),
            "telefono": client_phone or appt.get("client_phone") or "",
        }
        return render_template(template or "", values)

    @Slot(str, str, result=bool)
    def openChat(self, phone: str, message: str) -> bool:
        try:
            url = build_whatsapp_url(
                phone, message,
                str(self.ctx.settings.get("whatsapp.country_code", "52")))
        except ValueError:
            return False
        return QDesktopServices.openUrl(QUrl(url))

    @Slot(result="QVariantMap")
    def config(self) -> dict:
        s = self.ctx.settings
        return {
            "country_code": s.get("whatsapp.country_code", "52"),
            "confirm_template": s.get("whatsapp.confirm_template", ""),
            "reminder_template": s.get("whatsapp.reminder_template", ""),
        }

    @Slot("QVariantMap", result="QVariantMap")
    def saveConfig(self, data: dict) -> dict:
        values = {}
        if "country_code" in data:
            values["whatsapp.country_code"] = str(data["country_code"]).strip() or "52"
        if "confirm_template" in data:
            values["whatsapp.confirm_template"] = str(data["confirm_template"])
        if "reminder_template" in data:
            values["whatsapp.reminder_template"] = str(data["reminder_template"])
        self.ctx.settings.update(values)
        return self._ok()
