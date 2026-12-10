"""Caja: sesiones de caja, ventas (cobro) y movimientos.

Flujo típico:
1. ``open_session`` al iniciar el día (fondo inicial).
2. ``checkout`` registra cada venta (crea ticket, descuenta stock de
   puntos si aplica, genera movimiento de caja si la sesión está abierta).
3. ``close_session`` al corte: esperado = fondo + ventas en efectivo +
   entradas − salidas; diferencia = contado − esperado.
"""
from __future__ import annotations

from datetime import datetime

from app.core.database import Database
from app.core.services.loyalty_service import LoyaltyService

PAYMENT_METHODS = ("cash", "card", "transfer")
PAYMENT_LABELS = {"cash": "Efectivo", "card": "Tarjeta", "transfer": "Transferencia"}


class CashService:
    def __init__(self, db: Database, loyalty: LoyaltyService | None = None):
        self.db = db
        self.loyalty = loyalty

    # --------------------------------------------------------------
    # Sesión de caja
    # --------------------------------------------------------------

    def current_session(self) -> dict | None:
        return self.db.one(
            "SELECT * FROM cash_sessions WHERE status = 'open' ORDER BY id DESC LIMIT 1"
        )

    def open_session(self, initial_fund: float, opened_by: str = "") -> dict:
        if self.current_session():
            raise ValueError("Ya hay una caja abierta. Ciérrala antes de abrir otra.")
        initial_fund = float(initial_fund)
        if initial_fund < 0:
            raise ValueError("El fondo inicial no puede ser negativo.")
        self.db.execute(
            "INSERT INTO cash_sessions (initial_fund, opened_by) VALUES (?, ?)",
            (initial_fund, (opened_by or "").strip()),
        )
        return self.current_session()

    def close_session(self, counted: float, closed_by: str = "",
                      note: str = "") -> dict:
        session = self.current_session()
        if not session:
            raise ValueError("No hay una caja abierta.")
        counted = float(counted)
        if counted < 0:
            raise ValueError("El monto contado no puede ser negativo.")
        expected = self._expected_cash(session["id"], session["initial_fund"])
        difference = round(counted - expected, 2)
        self.db.execute(
            """UPDATE cash_sessions
                  SET status = 'closed', closed_at = datetime('now','localtime'),
                      counted = ?, expected = ?, difference = ?,
                      closed_by = ?, note = ?
                WHERE id = ?""",
            (counted, expected, difference, (closed_by or "").strip(),
             (note or "").strip(), session["id"]),
        )
        return self.db.one("SELECT * FROM cash_sessions WHERE id = ?",
                           (session["id"],))

    def _expected_cash(self, session_id: int, initial_fund: float) -> float:
        row = self.db.one(
            """SELECT COALESCE(SUM(CASE WHEN type = 'out' THEN -amount ELSE amount END), 0) AS net
                 FROM cash_movements
                WHERE session_id = ? AND method = 'cash'""",
            (session_id,),
        )
        return round(float(initial_fund) + float(row["net"] if row else 0), 2)

    def add_movement(self, type_: str, concept: str, amount: float,
                     method: str = "cash") -> dict:
        if type_ not in ("in", "out"):
            raise ValueError("Tipo de movimiento inválido (usa 'in' o 'out').")
        if method not in PAYMENT_METHODS:
            raise ValueError("Método de pago inválido.")
        concept = (concept or "").strip()
        if not concept:
            raise ValueError("El concepto es obligatorio.")
        amount = float(amount)
        if amount <= 0:
            raise ValueError("El monto debe ser mayor a cero.")
        session = self.current_session()
        cur = self.db.execute(
            "INSERT INTO cash_movements (session_id, type, concept, amount, method)"
            " VALUES (?, ?, ?, ?, ?)",
            (session["id"] if session else None, type_, concept, amount, method),
        )
        return self.db.one("SELECT * FROM cash_movements WHERE id = ?", (cur,))

    def movements(self, session_id: int) -> list[dict]:
        return self.db.query(
            "SELECT * FROM cash_movements WHERE session_id = ? ORDER BY id",
            (session_id,),
        )

    def sessions_history(self, limit: int = 30) -> list[dict]:
        return self.db.query(
            "SELECT * FROM cash_sessions ORDER BY id DESC LIMIT ?", (int(limit),)
        )

    # --------------------------------------------------------------
    # Ventas
    # --------------------------------------------------------------

    def checkout(self, items: list[dict], payment_method: str,
                 client_id: int | None = None,
                 discount: float = 0.0,
                 reward_id: int | None = None,
                 paid: float | None = None,
                 appointment_id: int | None = None,
                 barber_id: int | None = None) -> dict:
        """Registra una venta.

        items: [{service_id?, name?, quantity, unit_price, barber_id?}]
        """
        if not items:
            raise ValueError("Agrega al menos un servicio a la venta.")
        if payment_method not in PAYMENT_METHODS:
            raise ValueError("Método de pago inválido.")

        normalized = []
        subtotal = 0.0
        for item in items:
            qty = float(item.get("quantity") or 1)
            price = float(item.get("unit_price") or 0)
            if qty <= 0:
                raise ValueError("La cantidad debe ser mayor a cero.")
            if price < 0:
                raise ValueError("El precio no puede ser negativo.")
            name = (item.get("name") or "").strip()
            service_id = item.get("service_id")
            if service_id and not name:
                row = self.db.one("SELECT name FROM services WHERE id = ?",
                                  (int(service_id),))
                name = row["name"] if row else "Servicio"
            if not name:
                raise ValueError("Cada partida necesita un servicio o descripción.")
            line = round(qty * price, 2)
            subtotal += line
            normalized.append({
                "service_id": int(service_id) if service_id else None,
                "name": name,
                "quantity": qty,
                "unit_price": price,
                "barber_id": item.get("barber_id") or barber_id,
                "line_total": line,
            })
        subtotal = round(subtotal, 2)

        # Recompensa de fidelidad (descuento o servicio gratis)
        reward = None
        reward_discount = 0.0
        if reward_id:
            if not client_id:
                raise ValueError("Para canjear una recompensa el cliente debe estar identificado.")
            reward = self.db.one(
                "SELECT * FROM loyalty_rewards WHERE id = ? AND active = 1",
                (int(reward_id),),
            )
            if not reward:
                raise ValueError("La recompensa no existe o está inactiva.")
            client = self.db.one("SELECT points FROM clients WHERE id = ?",
                                 (client_id,))
            if not client or client["points"] < reward["points_cost"]:
                raise ValueError("El cliente no tiene puntos suficientes.")
            if self.loyalty is not None:
                reward_discount = self.loyalty.redeemable_value(reward)
            else:
                reward_discount = float(reward.get("value") or 0)

        discount = max(0.0, float(discount or 0)) + reward_discount
        discount = min(discount, subtotal)
        total = round(subtotal - discount, 2)

        if paid is None:
            paid = total
        paid = float(paid)
        if payment_method == "cash" and paid < total:
            raise ValueError("El efectivo recibido es menor al total.")
        change = round(paid - total, 2) if payment_method == "cash" else 0.0

        session = self.current_session()

        with self.db.transaction() as conn:
            folio = (conn.execute(
                "SELECT COALESCE(MAX(folio), 0) + 1 FROM sales").fetchone()[0])
            cur = conn.execute(
                """INSERT INTO sales
                   (folio, appointment_id, client_id, barber_id, subtotal,
                    discount, total, payment_method, paid, change_due,
                    cash_session_id)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (folio, appointment_id, client_id, normalized[0]["barber_id"],
                 subtotal, discount, total, payment_method, paid, change,
                 session["id"] if session else None),
            )
            sale_id = cur.lastrowid
            for item in normalized:
                conn.execute(
                    """INSERT INTO sale_items
                       (sale_id, service_id, service_name, quantity,
                        unit_price, barber_id, line_total)
                       VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    (sale_id, item["service_id"], item["name"], item["quantity"],
                     item["unit_price"], item["barber_id"], item["line_total"]),
                )
            if session:
                conn.execute(
                    """INSERT INTO cash_movements
                       (session_id, type, concept, amount, method, sale_id)
                       VALUES (?, 'sale', ?, ?, ?, ?)""",
                    (session["id"], f"Venta folio #{folio}", total,
                     payment_method, sale_id),
                )
            points_earned = 0
            if client_id and self.loyalty is not None:
                if reward is not None:
                    self.loyalty.redeem_points(
                        client_id, int(reward["points_cost"]),
                        f"Canje: {reward['name']} (folio #{folio})",
                        sale_id=sale_id, conn=conn)
                points_earned = self.loyalty.award_points(
                    client_id, sale_id, total, conn=conn)
                conn.execute(
                    "UPDATE sales SET points_earned = ?, points_redeemed = ? WHERE id = ?",
                    (points_earned,
                     int(reward["points_cost"]) if reward else 0,
                     sale_id),
                )
            if appointment_id:
                conn.execute(
                    "UPDATE appointments SET status = 'completed',"
                    " updated_at = datetime('now','localtime') WHERE id = ?",
                    (appointment_id,),
                )

        return self.get_sale(sale_id)

    def get_sale(self, sale_id: int) -> dict | None:
        sale = self.db.one(
            """SELECT s.*, c.name AS client_name, b.name AS barber_name
                 FROM sales s
            LEFT JOIN clients c ON c.id = s.client_id
            LEFT JOIN barbers b ON b.id = s.barber_id
                WHERE s.id = ?""",
            (sale_id,),
        )
        if not sale:
            return None
        sale["items"] = self.db.query(
            """SELECT si.*, b.name AS barber_name
                 FROM sale_items si
            LEFT JOIN barbers b ON b.id = si.barber_id
                WHERE si.sale_id = ? ORDER BY si.id""",
            (sale_id,),
        )
        return sale

    def sales_history(self, limit: int = 100, start: str | None = None,
                      end: str | None = None) -> list[dict]:
        sql = """
            SELECT s.*, c.name AS client_name, b.name AS barber_name
              FROM sales s
         LEFT JOIN clients c ON c.id = s.client_id
         LEFT JOIN barbers b ON b.id = s.barber_id
             WHERE 1 = 1
        """
        params: list = []
        if start:
            sql += " AND date(s.created_at) >= date(?)"
            params.append(start)
        if end:
            sql += " AND date(s.created_at) <= date(?)"
            params.append(end)
        sql += " ORDER BY s.id DESC LIMIT ?"
        params.append(int(limit))
        return self.db.query(sql, tuple(params))

    # --------------------------------------------------------------
    # Corte de caja
    # --------------------------------------------------------------

    def cut_summary(self, session_id: int | None = None) -> dict:
        if session_id is None:
            session = self.current_session()
            if not session:
                return {"open": False}
            session_id = session["id"]
        session = self.db.one("SELECT * FROM cash_sessions WHERE id = ?", (session_id,))
        by_method = self.db.query(
            """SELECT method, COUNT(*) AS tickets, COALESCE(SUM(total), 0) AS total
                 FROM sales WHERE cash_session_id = ? GROUP BY method""",
            (session_id,),
        )
        totals = self.db.one(
            """SELECT COUNT(*) AS tickets, COALESCE(SUM(total), 0) AS total,
                      COALESCE(SUM(discount), 0) AS discounts
                 FROM sales WHERE cash_session_id = ?""",
            (session_id,),
        )
        movements = self.db.query(
            "SELECT * FROM cash_movements WHERE session_id = ? ORDER BY id",
            (session_id,),
        )
        return {
            "open": session["status"] == "open",
            "session": session,
            "by_method": by_method,
            "tickets": int(totals["tickets"]) if totals else 0,
            "total": float(totals["total"]) if totals else 0.0,
            "discounts": float(totals["discounts"]) if totals else 0.0,
            "movements": movements,
            "expected_cash": (
                self._expected_cash(session_id, session["initial_fund"])
                if session else 0.0
            ),
        }
