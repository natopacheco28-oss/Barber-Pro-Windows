"""Catálogo de servicios de la barbería."""
from __future__ import annotations

from app.core.database import Database

DEFAULT_SERVICES = [
    ("Corte clásico", "Corte de cabello tradicional", 150.0, 30),
    ("Corte + Barba", "Corte de cabello más perfilado de barba", 220.0, 45),
    ("Barba", "Perfilado y arreglo de barba", 100.0, 20),
    ("Afeitado clásico", "Afeitado con navaja y toalla caliente", 180.0, 30),
    ("Arreglo de ceja", "Perfilado de ceja", 80.0, 15),
    ("Tinte / Color", "Coloración profesional", 400.0, 60),
    ("Mechas", "Mechas y estilizado", 500.0, 90),
    ("Corte infantil", "Corte para niños", 120.0, 30),
]


class ServicesService:
    def __init__(self, db: Database):
        self.db = db

    def seed_defaults(self) -> int:
        """Inserta los servicios básicos si el catálogo está vacío."""
        row = self.db.one("SELECT COUNT(*) AS n FROM services")
        if row and row["n"]:
            return 0
        with self.db.transaction() as conn:
            for i, (name, desc, price, duration) in enumerate(DEFAULT_SERVICES):
                conn.execute(
                    "INSERT INTO services (name, description, price, duration_min, sort_order)"
                    " VALUES (?, ?, ?, ?, ?)",
                    (name, desc, price, duration, i),
                )
        return len(DEFAULT_SERVICES)

    def list_services(self, include_inactive: bool = True) -> list[dict]:
        sql = "SELECT * FROM services"
        if not include_inactive:
            sql += " WHERE active = 1"
        return self.db.query(sql + " ORDER BY active DESC, sort_order, name COLLATE NOCASE")

    def get_service(self, service_id: int) -> dict | None:
        return self.db.one("SELECT * FROM services WHERE id = ?", (service_id,))

    def save_service(self, data: dict) -> dict:
        name = (data.get("name") or "").strip()
        if not name:
            raise ValueError("El nombre del servicio es obligatorio.")
        try:
            price = float(data.get("price") or 0)
            duration = int(data.get("duration_min") or 30)
        except (TypeError, ValueError):
            raise ValueError("Precio o duración inválidos.") from None
        if price < 0:
            raise ValueError("El precio no puede ser negativo.")
        if duration <= 0:
            raise ValueError("La duración debe ser mayor a cero.")
        description = (data.get("description") or "").strip()

        service_id = data.get("id")
        if service_id:
            if not self.get_service(int(service_id)):
                raise ValueError("El servicio no existe.")
            try:
                self.db.execute(
                    "UPDATE services SET name=?, description=?, price=?,"
                    " duration_min=? WHERE id=?",
                    (name, description, price, duration, int(service_id)),
                )
            except Exception as exc:
                if "UNIQUE" in str(exc):
                    raise ValueError(f"Ya existe un servicio llamado «{name}».") from None
                raise
            return self.get_service(int(service_id))
        try:
            new_id = self.db.execute(
                "INSERT INTO services (name, description, price, duration_min)"
                " VALUES (?, ?, ?, ?)",
                (name, description, price, duration),
            )
        except Exception as exc:
            if "UNIQUE" in str(exc):
                raise ValueError(f"Ya existe un servicio llamado «{name}».") from None
            raise
        return self.get_service(new_id)

    def set_active(self, service_id: int, active: bool) -> None:
        if not self.get_service(service_id):
            raise ValueError("El servicio no existe.")
        self.db.execute("UPDATE services SET active = ? WHERE id = ?",
                        (1 if active else 0, service_id))

    def delete_service(self, service_id: int) -> None:
        usage = self.db.one(
            "SELECT COUNT(*) AS n FROM appointment_services WHERE service_id = ?",
            (service_id,),
        )
        if usage and usage["n"]:
            self.set_active(service_id, False)
            raise ValueError(
                "El servicio tiene historial; se desactivó en lugar de eliminarse."
            )
        self.db.execute("DELETE FROM services WHERE id = ?", (service_id,))

    def count(self) -> int:
        row = self.db.one("SELECT COUNT(*) AS n FROM services WHERE active = 1")
        return int(row["n"]) if row else 0
