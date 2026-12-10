"""Reportes y métricas: KPIs del panel, por período y por barbero."""
from __future__ import annotations

from datetime import datetime, timedelta

from app.core.database import Database

PERIODS = ("today", "7d", "30d", "month", "prev_month")


def period_range(period: str) -> tuple[str, str]:
    today = datetime.now().date()
    if period == "today":
        start = today
    elif period == "7d":
        start = today - timedelta(days=6)
    elif period == "30d":
        start = today - timedelta(days=29)
    elif period == "month":
        start = today.replace(day=1)
    elif period == "prev_month":
        first_this = today.replace(day=1)
        last_prev = first_this - timedelta(days=1)
        start = last_prev.replace(day=1)
        return start.isoformat(), last_prev.isoformat()
    else:
        start = today
    return start.isoformat(), today.isoformat()


class ReportsService:
    def __init__(self, db: Database):
        self.db = db

    def summary(self, period: str = "today") -> dict:
        start, end = period_range(period)
        row = self.db.one(
            """SELECT COUNT(*) AS tickets,
                      COALESCE(SUM(total), 0) AS income,
                      COALESCE(SUM(discount), 0) AS discounts,
                      COUNT(DISTINCT client_id) AS clients
                 FROM sales WHERE date(created_at) BETWEEN date(?) AND date(?)""",
            (start, end),
        )
        services = self.db.one(
            """SELECT COALESCE(SUM(si.quantity), 0) AS qty
                 FROM sale_items si JOIN sales s ON s.id = si.sale_id
                WHERE date(s.created_at) BETWEEN date(?) AND date(?)""",
            (start, end),
        )
        tickets = int(row["tickets"])
        income = float(row["income"])
        return {
            "period": period,
            "from": start,
            "to": end,
            "tickets": tickets,
            "income": round(income, 2),
            "avg_ticket": round(income / tickets, 2) if tickets else 0.0,
            "clients": int(row["clients"] or 0),
            "services_done": int(services["qty"] if services else 0),
            "discounts": round(float(row["discounts"]), 2),
        }

    def income_by_day(self, period: str = "7d") -> list[dict]:
        start, end = period_range(period)
        return self.db.query(
            """SELECT date(created_at) AS day, COALESCE(SUM(total), 0) AS total,
                      COUNT(*) AS tickets
                 FROM sales WHERE date(created_at) BETWEEN date(?) AND date(?)
                GROUP BY date(created_at) ORDER BY day""",
            (start, end),
        )

    def top_services(self, period: str = "30d", limit: int = 6) -> list[dict]:
        start, end = period_range(period)
        return self.db.query(
            """SELECT si.service_name AS name,
                      SUM(si.quantity) AS times,
                      ROUND(SUM(si.line_total), 2) AS revenue
                 FROM sale_items si JOIN sales s ON s.id = si.sale_id
                WHERE date(s.created_at) BETWEEN date(?) AND date(?)
                GROUP BY si.service_name
                ORDER BY times DESC, revenue DESC
                LIMIT ?""",
            (start, end, int(limit)),
        )

    def barber_ranking(self, period: str = "30d") -> list[dict]:
        start, end = period_range(period)
        rows = self.db.query(
            """SELECT b.id AS barber_id, b.name, b.commission_type, b.commission_value,
                      COUNT(s.id) AS cuts,
                      COALESCE(SUM(s.total), 0) AS revenue
                 FROM barbers b
                 LEFT JOIN sales s ON s.barber_id = b.id
                      AND date(s.created_at) BETWEEN date(?) AND date(?)
                GROUP BY b.id
                ORDER BY revenue DESC, cuts DESC""",
            (start, end),
        )
        ranking = []
        for row in rows:
            if row["commission_type"] == "fixed":
                commission = row["cuts"] * (row["commission_value"] or 0)
            else:
                commission = row["revenue"] * (row["commission_value"] or 0) / 100.0
            ranking.append({
                "barber_id": row["barber_id"],
                "name": row["name"],
                "cuts": int(row["cuts"]),
                "revenue": round(float(row["revenue"]), 2),
                "commission": round(commission, 2),
            })
        return ranking

    def appointments_by_status(self, period: str = "month") -> list[dict]:
        start, end = period_range(period)
        return self.db.query(
            """SELECT status, COUNT(*) AS n FROM appointments
                WHERE substr(starts_at, 1, 10) BETWEEN ? AND ?
                GROUP BY status""",
            (start, end),
        )

    def dashboard(self) -> dict:
        today = datetime.now().strftime("%Y-%m-%d")
        row = self.db.one(
            """SELECT
                 (SELECT COUNT(*) FROM appointments
                   WHERE starts_at LIKE ? || '%') AS today_total,
                 (SELECT COUNT(*) FROM appointments
                   WHERE starts_at LIKE ? || '%'
                     AND status IN ('scheduled', 'confirmed')) AS pending,
                 (SELECT COALESCE(SUM(total), 0) FROM sales
                   WHERE date(created_at) = date('now', 'localtime')) AS income_today,
                 (SELECT COUNT(*) FROM clients) AS clients,
                 (SELECT COUNT(*) FROM sales
                   WHERE date(created_at) = date('now', 'localtime')) AS cuts_today
            """,
            (today, today),
        )
        week_start = (datetime.now().date() - timedelta(days=6)).isoformat()
        income_week = self.db.one(
            "SELECT COALESCE(SUM(total), 0) AS t FROM sales WHERE date(created_at) >= date(?)",
            (week_start,),
        )
        return {
            "today_total": int(row["today_total"]),
            "pending": int(row["pending"]),
            "income_today": round(float(row["income_today"]), 2),
            "income_week": round(float(income_week["t"]), 2),
            "clients": int(row["clients"]),
            "cuts_today": int(row["cuts_today"]),
        }
