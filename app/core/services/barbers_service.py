"""Barberos: alta, edición, baja y estadísticas de productividad."""
from __future__ import annotations

from app.core.database import Database


class BarbersService:
    def __init__(self, db: Database):
        self.db = db

    def list_barbers(self, include_inactive: bool = True) -> list[dict]:
        sql = "SELECT * FROM barbers"
        if not include_inactive:
            sql += " WHERE active = 1"
        return self.db.query(sql + " ORDER BY active DESC, name COLLATE NOCASE")

    def get_barber(self, barber_id: int) -> dict | None:
        return self.db.one("SELECT * FROM barbers WHERE id = ?", (barber_id,))

    def save_barber(self, data: dict) -> dict:
        name = (data.get("name") or "").strip()
        if not name:
            raise ValueError("El nombre del barbero es obligatorio.")
        phone = (data.get("phone") or "").strip()
        specialty = (data.get("specialty") or "").strip()
        color = (data.get("color") or "#4778E8").strip()
        commission_type = data.get("commission_type") or "percent"
        if commission_type not in ("percent", "fixed"):
            raise ValueError("Tipo de comisión inválido.")
        try:
            commission_value = float(data.get("commission_value") or 0)
        except (TypeError, ValueError):
            raise ValueError("La comisión debe ser un número.") from None
        if commission_value < 0:
            raise ValueError("La comisión no puede ser negativa.")

        barber_id = data.get("id")
        if barber_id:
            if not self.get_barber(int(barber_id)):
                raise ValueError("El barbero no existe.")
            self.db.execute(
                """UPDATE barbers SET name=?, phone=?, specialty=?, color=?,
                       commission_type=?, commission_value=? WHERE id=?""",
                (name, phone, specialty, color, commission_type,
                 commission_value, int(barber_id)),
            )
            return self.get_barber(int(barber_id))
        new_id = self.db.execute(
            """INSERT INTO barbers (name, phone, specialty, color,
                                     commission_type, commission_value)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (name, phone, specialty, color, commission_type, commission_value),
        )
        return self.get_barber(new_id)

    def set_active(self, barber_id: int, active: bool) -> None:
        if not self.get_barber(barber_id):
            raise ValueError("El barbero no existe.")
        self.db.execute("UPDATE barbers SET active = ? WHERE id = ?",
                        (1 if active else 0, barber_id))

    def delete_barber(self, barber_id: int) -> None:
        """
        Elimina el barbero si no tiene historial; si tiene citas o ventas
        registradas se desactiva para conservar la integridad histórica.
        """
        usage = self.db.one(
            """SELECT
                 (SELECT COUNT(*) FROM appointments WHERE barber_id = ?) AS appts,
                 (SELECT COUNT(*) FROM sales WHERE barber_id = ?) AS sales""",
            (barber_id, barber_id),
        )
        if usage and (usage["appts"] or usage["sales"]):
            self.set_active(barber_id, False)
            raise ValueError(
                "El barbero tiene historial (citas o ventas); se desactivó "
                "en lugar de eliminarse para conservar los reportes."
            )
        self.db.execute("DELETE FROM barbers WHERE id = ?", (barber_id,))

    # ------------------------------------------------------------------
    def stats(self, barber_id: int, since: str | None = None) -> dict:
        """Cortes, ingresos y comisión de un barbero desde `since` (YYYY-MM-DD)."""
        params: list = [barber_id]
        where = "s.barber_id = ?"
        if since:
            where += " AND date(s.created_at) >= date(?)"
            params.append(since)
        row = self.db.one(
            f"""SELECT COUNT(*) AS cuts,
                       COALESCE(SUM(s.total), 0) AS revenue
                  FROM sales s WHERE {where}""",
            tuple(params),
        )
        barber = self.get_barber(barber_id) or {}
        cuts = int(row["cuts"]) if row else 0
        revenue = float(row["revenue"]) if row else 0.0
        if barber.get("commission_type") == "fixed":
            commission = cuts * float(barber.get("commission_value", 0) or 0)
        else:
            commission = revenue * float(barber.get("commission_value", 0) or 0) / 100.0
        return {
            "barber_id": barber_id,
            "cuts": cuts,
            "revenue": round(revenue, 2),
            "commission": round(commission, 2),
        }

    def count(self) -> int:
        row = self.db.one("SELECT COUNT(*) AS n FROM barbers WHERE active = 1")
        return int(row["n"]) if row else 0
