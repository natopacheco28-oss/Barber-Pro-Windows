"""Controladores de caja, fidelidad, notificaciones y reportes."""
from __future__ import annotations

from PySide6.QtCore import Slot

from app.bridge.base import BaseController


class CashController(BaseController):
    @Slot(result="QVariantMap")
    def currentSession(self) -> dict:
        session = self.ctx.cash.current_session()
        return session or {}

    @Slot(float, str, result="QVariantMap")
    def openSession(self, initial_fund: float, opened_by: str) -> dict:
        try:
            return self._ok(session=self.ctx.cash.open_session(initial_fund, opened_by))
        except ValueError as exc:
            return self._error(str(exc))

    @Slot(float, str, str, result="QVariantMap")
    def closeSession(self, counted: float, closed_by: str, note: str) -> dict:
        try:
            session = self.ctx.cash.close_session(counted, closed_by, note)
            return self._ok(session=session)
        except ValueError as exc:
            return self._error(str(exc))

    @Slot(result="QVariantMap")
    def summary(self) -> dict:
        return self.ctx.cash.cut_summary()

    @Slot(str, str, float, str, result="QVariantMap")
    def addMovement(self, type_: str, concept: str, amount: float, method: str) -> dict:
        try:
            movement = self.ctx.cash.add_movement(type_, concept, amount, method)
            return self._ok(movement=movement)
        except ValueError as exc:
            return self._error(str(exc))

    @Slot(result="QVariantList")
    def salesHistory(self, limit: int = 100) -> list:
        return self.ctx.cash.sales_history(int(limit))

    @Slot(result="QVariantList")
    def sessionsHistory(self) -> list:
        return self.ctx.cash.sessions_history(30)

    @Slot("QVariantMap", result="QVariantMap")
    def checkout(self, payload: dict) -> dict:
        try:
            sale = self.ctx.cash.checkout(
                items=list(payload.get("items") or []),
                payment_method=payload.get("payment_method", "cash"),
                client_id=payload.get("client_id") or None,
                discount=float(payload.get("discount") or 0),
                reward_id=payload.get("reward_id") or None,
                paid=payload.get("paid"),
                appointment_id=payload.get("appointment_id") or None,
                barber_id=payload.get("barber_id") or None,
            )
            return self._ok(sale=sale)
        except ValueError as exc:
            return self._error(str(exc))
        except Exception as exc:
            return self._error(f"No se pudo registrar la venta: {exc}")

    @Slot(int, result="QVariantMap")
    def saleDetail(self, sale_id: int) -> dict:
        sale = self.ctx.cash.get_sale(int(sale_id))
        if not sale:
            return self._error("La venta no existe.")
        return self._ok(sale=sale)


class LoyaltyController(BaseController):
    @Slot(result="QVariantMap")
    def config(self) -> dict:
        return self.ctx.loyalty.get_config()

    @Slot("QVariantMap", result="QVariantMap")
    def saveConfig(self, data: dict) -> dict:
        try:
            return self._ok(config=self.ctx.loyalty.update_config(dict(data)))
        except (ValueError, TypeError) as exc:
            return self._error(str(exc))

    @Slot(result="QVariantList")
    def rewards(self, include_inactive: bool = True) -> list:
        return self.ctx.loyalty.list_rewards(bool(include_inactive))

    @Slot("QVariantMap", result="QVariantMap")
    def saveReward(self, data: dict) -> dict:
        try:
            return self._ok(reward=self.ctx.loyalty.save_reward(dict(data)))
        except ValueError as exc:
            return self._error(str(exc))

    @Slot(int, result="QVariantMap")
    def deleteReward(self, reward_id: int) -> dict:
        self.ctx.loyalty.delete_reward(int(reward_id))
        return self._ok()

    @Slot(int, bool, result="QVariantMap")
    def setRewardActive(self, reward_id: int, active: bool) -> dict:
        self.ctx.loyalty.set_reward_active(int(reward_id), bool(active))
        return self._ok()

    @Slot(int, result="QVariantList")
    def history(self, client_id: int) -> list:
        return self.ctx.loyalty.history(int(client_id))

    @Slot(result="QVariantList")
    def topClients(self) -> list:
        return self.ctx.loyalty.top_clients(5)


class NotificationsController(BaseController):
    @Slot(bool, result="QVariantList")
    def list(self, unread_only: bool = False) -> list:
        try:
            self.ctx.notifications.generate_reminders()
        except Exception:
            pass
        return self.ctx.notifications.list(unread_only=bool(unread_only))

    @Slot(result=int)
    def unreadCount(self) -> int:
        try:
            self.ctx.notifications.generate_reminders()
        except Exception:
            pass
        return self.ctx.notifications.unread_count()

    @Slot(int)
    def markRead(self, notification_id: int) -> None:
        self.ctx.notifications.mark_read(int(notification_id))

    @Slot()
    def markAllRead(self) -> None:
        self.ctx.notifications.mark_all_read()

    @Slot(result=int)
    def clearRead(self) -> int:
        return self.ctx.notifications.clear_read()


class ReportsController(BaseController):
    @Slot(str, result="QVariantMap")
    def summary(self, period: str) -> dict:
        return self.ctx.reports.summary(period or "today")

    @Slot(str, result="QVariantList")
    def incomeByDay(self, period: str) -> list:
        return self.ctx.reports.income_by_day(period or "7d")

    @Slot(str, result="QVariantList")
    def topServices(self, period: str) -> list:
        return self.ctx.reports.top_services(period or "30d", 6)

    @Slot(str, result="QVariantList")
    def barberRanking(self, period: str) -> list:
        return self.ctx.reports.barber_ranking(period or "month")

    @Slot(str, result="QVariantList")
    def appointmentsByStatus(self, period: str) -> list:
        return self.ctx.reports.appointments_by_status(period or "month")

    @Slot(result="QVariantMap")
    def dashboard(self) -> dict:
        data = self.ctx.reports.dashboard()
        data["unread_notifications"] = self.ctx.notifications.unread_count()
        return data
