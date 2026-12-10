"""Clientes: alta, edición, baja, historial y puntos."""
from __future__ import annotations

from app.core.database import Database


def _clean(text, default="") -> str:
    return (text or default).strip()


class ClientsService:
    def __init__(self, db: Database):
        self.db = db

    # ------------------------------------------------------------------
    def list_clients(self, search: str = "") -> list[dict]:
        sql = """
            SELECT c.*,
                   (SELECT COUNT(*) FROM appointments a
                     WHERE a.client_id = c.id AND a.status = 'completed') AS visits,
                   (SELECT COALESCE(SUM(s.total), 0) FROM sales s
                     WHERE s.client_id = c.id) AS total_spent
            FROM clients c
        """
        params: tuple = ()
        if search.strip():
            like = f"%{search.strip()}%"
            sql += " WHERE c.name LIKE ? OR c.phone LIKE ?"
            params = (like, like)
        sql += " ORDER BY c.name COLLATE NOCASE"
        return self.db.query(sql, params)

    def get_client(self, client_id: int) -> dict | None:
        return self.db.one(
            """SELECT c.*,
                      (SELECT COUNT(*) FROM appointments a
                        WHERE a.client_id = c.id AND a.status = 'completed') AS visits,
                      (SELECT COALESCE(SUM(s.total), 0) FROM sales s
                        WHERE s.client_id = c.id) AS total_spent
               FROM clients c WHERE c.id = ?""",
            (client_id,),
        )

    def find_by_phone(self, phone: str) -> dict | None:
        phone = _clean(phone)
        if not phone:
            return None
        return self.db.one("SELECT * FROM clients WHERE phone = ?", (phone,))

    def create_client(self, name: str, phone: str = "", notes: str = "") -> dict:
        name = _clean(name)
        phone = _clean(phone)
        if not name:
            raise ValueError("El nombre del cliente es obligatorio.")
        if phone and self.find_by_phone(phone):
            raise ValueError(f"Ya existe un cliente con el teléfono {phone}.")
        client_id = self.db.execute(
            "INSERT INTO clients (name, phone, notes) VALUES (?, ?, ?)",
            (name, phone, _clean(notes)),
        )
        return self.get_client(client_id)

    def update_client(self, client_id: int, name: str, phone: str = "",
                      notes: str = "") -> dict:
        existing = self.get_client(client_id)
        if not existing:
            raise ValueError("El cliente no existe.")
        name = _clean(name)
        phone = _clean(phone)
        if not name:
            raise ValueError("El nombre del cliente es obligatorio.")
        other = self.find_by_phone(phone) if phone else None
        if other and other["id"] != client_id:
            raise ValueError(f"Ya existe otro cliente con el teléfono {phone}.")
        self.db.execute(
            "UPDATE clients SET name = ?, phone = ?, notes = ? WHERE id = ?",
            (name, phone, _clean(notes), client_id),
        )
        return self.get_client(client_id)

    def delete_client(self, client_id: int) -> None:
        if not self.get_client(client_id):
            raise ValueError("El cliente no existe.")
        with self.db.transaction() as conn:
            conn.execute("DELETE FROM loyalty_ledger WHERE client_id = ?", (client_id,))
            conn.execute("UPDATE appointments SET client_id = NULL WHERE client_id = ?",
                         (client_id,))
            conn.execute("UPDATE sales SET client_id = NULL WHERE client_id = ?",
                         (client_id,))
            conn.execute("DELETE FROM notifications WHERE client_id = ?",
                         (client_id,))
            conn.execute("DELETE FROM clients WHERE id = ?", (client_id,))

    # ------------------------------------------------------------------
    def history(self, client_id: int) -> list[dict]:
        """Citas completadas y ventas del cliente, más recientes primero."""
        appointments = self.db.query(
            """SELECT a.id, a.starts_at, a.status, a.price, a.discount,
                      b.name AS barber,
                      (SELECT GROUP_CONCAT(s.service_name, ', ')
                         FROM appointment_services s
                        WHERE s.appointment_id = a.id) AS services
               FROM appointments a
               LEFT JOIN barbers b ON b.id = a.barber_id
              WHERE a.client_id = ?
              ORDER BY a.starts_at DESC LIMIT 100""",
            (client_id,),
        )
        return appointments

    def sales_history(self, client_id: int) -> list[dict]:
        return self.db.query(
            """SELECT s.id, s.folio, s.created_at, s.total, s.payment_method,
                      b.name AS barber
                 FROM sales s
            LEFT JOIN barbers b ON b.id = s.barber_id
                WHERE s.client_id = ?
             ORDER BY s.created_at DESC LIMIT 100""",
            (client_id,),
        )

    def loyalty_history(self, client_id: int) -> list[dict]:
        return self.db.query(
            "SELECT * FROM loyalty_ledger WHERE client_id = ? ORDER BY id DESC LIMIT 100",
            (client_id,),
        )

    def count(self) -> int:
        row = self.db.one("SELECT COUNT(*) AS n FROM clients")
        return int(row["n"]) if row else 0
