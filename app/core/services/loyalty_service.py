"""Fidelidad: puntos, recompensas y su historial."""
from __future__ import annotations

from app.core.database import Database
from app.core.settings import Settings


class LoyaltyService:
    def __init__(self, db: Database, settings: Settings):
        self.db = db
        self.settings = settings

    # Configuración -------------------------------------------------------

    def get_config(self) -> dict:
        return {
            "enabled": bool(self.settings.get("loyalty.enabled", True)),
            "pesos_per_point": float(self.settings.get("loyalty.pesos_per_point", 100)),
            "points_per_visit": float(self.settings.get("loyalty.points_per_visit", 1)),
            "point_value": float(self.settings.get("loyalty.point_value", 1.0)),
            "min_redeem": int(self.settings.get("loyalty.min_redeem", 50)),
        }

    def update_config(self, cfg: dict) -> dict:
        mapping = {
            "enabled": ("loyalty.enabled", bool),
            "pesos_per_point": ("loyalty.pesos_per_point", float),
            "points_per_visit": ("loyalty.points_per_visit", float),
            "point_value": ("loyalty.point_value", float),
            "min_redeem": ("loyalty.min_redeem", int),
        }
        updates = {}
        for key, value in cfg.items():
            if key in mapping:
                path, cast = mapping[key]
                updates[path] = cast(value)
        self.settings.update(updates)
        return self.get_config()

    # Puntos ---------------------------------------------------------------

    def award_points(self, client_id: int, sale_id: int, total: float,
                     conn=None) -> int:
        cfg = self.get_config()
        if not cfg["enabled"]:
            return 0
        earned = int(total // max(cfg["pesos_per_point"], 0.01)) + int(cfg["points_per_visit"])
        if earned <= 0:
            return 0
        self._add_points(client_id, earned, sale_id, "Compra", conn)
        return earned

    def redeem_points(self, client_id: int, points: int, concept: str,
                      sale_id: int | None = None, conn=None) -> None:
        client = self.db.one("SELECT points FROM clients WHERE id = ?", (client_id,))
        if not client:
            raise ValueError("El cliente no existe.")
        points = int(points)
        if points <= 0:
            return
        if client["points"] < points:
            raise ValueError(
                f"El cliente solo tiene {client['points']} puntos disponibles."
            )
        self._add_points(client_id, -points, sale_id, concept, conn)

    def _add_points(self, client_id: int, delta: int, sale_id: int | None,
                    concept: str, conn=None) -> None:
        executor = conn if conn is not None else self.db.conn
        row = executor.execute(
            "SELECT COALESCE(SUM(delta), 0) FROM loyalty_ledger WHERE client_id = ?",
            (client_id,),
        ).fetchone()
        balance = (row[0] if row else 0) + delta
        executor.execute(
            "INSERT INTO loyalty_ledger (client_id, sale_id, delta, balance, concept)"
            " VALUES (?, ?, ?, ?, ?)",
            (client_id, sale_id, delta, balance, concept),
        )
        executor.execute(
            "UPDATE clients SET points = ? WHERE id = ?", (balance, client_id)
        )

    def history(self, client_id: int) -> list[dict]:
        return self.db.query(
            "SELECT * FROM loyalty_ledger WHERE client_id = ? ORDER BY id DESC LIMIT 200",
            (client_id,),
        )

    def top_clients(self, limit: int = 5) -> list[dict]:
        return self.db.query(
            "SELECT id, name, phone, points FROM clients ORDER BY points DESC, name LIMIT ?",
            (int(limit),),
        )

    # Recompensas -----------------------------------------------------------

    def list_rewards(self, include_inactive: bool = True) -> list[dict]:
        sql = "SELECT * FROM loyalty_rewards"
        if not include_inactive:
            sql += " WHERE active = 1"
        return self.db.query(sql + " ORDER BY active DESC, points_cost, name")

    def save_reward(self, data: dict) -> dict:
        name = (data.get("name") or "").strip()
        if not name:
            raise ValueError("La recompensa necesita un nombre.")
        try:
            points_cost = int(data.get("points_cost") or 0)
            value = float(data.get("value") or 0)
        except (TypeError, ValueError):
            raise ValueError("Puntos o valor inválidos.") from None
        if points_cost <= 0:
            raise ValueError("El costo en puntos debe ser mayor a cero.")
        reward_type = data.get("reward_type") or "discount"
        if reward_type not in ("discount", "free_service"):
            raise ValueError("Tipo de recompensa inválido.")
        service_id = data.get("service_id") or None
        description = (data.get("description") or "").strip()

        reward_id = data.get("id")
        if reward_id:
            self.db.execute(
                "UPDATE loyalty_rewards SET name=?, description=?, points_cost=?,"
                " reward_type=?, value=?, service_id=? WHERE id=?",
                (name, description, points_cost, reward_type, value,
                 service_id, int(reward_id)),
            )
            reward_id = int(reward_id)
        else:
            reward_id = self.db.execute(
                "INSERT INTO loyalty_rewards"
                " (name, description, points_cost, reward_type, value, service_id)"
                " VALUES (?, ?, ?, ?, ?, ?)",
                (name, description, points_cost, reward_type, value, service_id),
            )
        return self.db.one("SELECT * FROM loyalty_rewards WHERE id = ?",
                           (reward_id,))

    def set_reward_active(self, reward_id: int, active: bool) -> None:
        self.db.execute("UPDATE loyalty_rewards SET active = ? WHERE id = ?",
                        (1 if active else 0, reward_id))

    def delete_reward(self, reward_id: int) -> None:
        self.db.execute("DELETE FROM loyalty_rewards WHERE id = ?", (reward_id,))

    def redeemable_value(self, reward: dict) -> float:
        """Valor monetario del descuento que otorga la recompensa."""
        if reward["reward_type"] == "free_service":
            if reward.get("value"):
                return float(reward["value"])
            if reward.get("service_id"):
                row = self.db.one(
                    "SELECT price FROM services WHERE id = ?",
                    (reward["service_id"],))
                return float(row["price"]) if row else 0.0
            return 0.0
        return float(reward.get("value") or 0.0)
