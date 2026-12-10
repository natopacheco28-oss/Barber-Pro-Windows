"""Mantenimiento y restablecimiento de Barber Pro Windows.

Dos niveles, ambos con respaldo automático previo y transacción única:

- **Restablecer parcial** («BORRAR»): vacía la operación (citas, ventas,
  caja, movimientos, puntos y notificaciones) pero CONSERVA la
  configuración comercial, el catálogo de servicios, los barberos y los
  clientes.

- **Restablecer TODO** («REINICIAR»): deja el programa como recién
  instalado: borra clientes, barberos, servicios, citas, ventas, caja,
  puntos, recompensas, notificaciones y la configuración; borra la clave
  maestra y las credenciales (vuelven a nato / 1208) y restaura el
  asistente inicial.
"""
from __future__ import annotations

from app.core.database import Database
from app.core.settings import Settings

# Tablas operativas (hijos antes que padres por las FK)
OPERATIONAL_WIPE_ORDER = (
    "notifications",
    "loyalty_ledger",
    "sale_items",
    "sales",
    "appointment_services",
    "appointments",
    "cash_movements",
    "cash_sessions",
)

# Tablas que se borran además en el restablecimiento total.
# ORDEN IMPORTANTE con PRAGMA foreign_keys = ON: el borrado de
# "clients"/"barbers"/"services" debe ir DESPUÉS de todo lo que los
# referencia (appointments, sales, sale_items, appointment_services,
# loyalty_rewards, notifications, cash_movements, loyalty_ledger),
# si no SQLite rechaza el DELETE y la transacción se revierte.
FULL_WIPE_EXTRA = (
    "loyalty_rewards",
    "clients",
    "barbers",
    "services",
)


def reset_operational_data(db: Database) -> dict[str, int]:
    """Borra la operación y conserva negocio, catálogo y clientes."""
    counts: dict[str, int] = {}
    with db.transaction() as conn:
        for table in OPERATIONAL_WIPE_ORDER:
            cursor = conn.execute(f"DELETE FROM {table}")
            counts[table] = max(cursor.rowcount, 0)
        conn.execute("UPDATE clients SET points = 0")
    return counts


def factory_reset(db: Database, settings: Settings) -> dict[str, int]:
    """Deja el programa como recién instalado (sin tocar esquema ni archivos).

    El respaldo automático lo realiza el llamador ANTES de invocar esta
    función. La clave maestra y las credenciales se restablecen aparte
    (SecurityService.reset_all_credentials) para que el próximo arranque
    muestre el asistente inicial.
    """
    counts: dict[str, int] = {}
    with db.transaction() as conn:
        for table in OPERATIONAL_WIPE_ORDER + FULL_WIPE_EXTRA:
            cursor = conn.execute(f"DELETE FROM {table}")
            counts[table] = max(cursor.rowcount, 0)
        # Reiniciar secuencias para que los folios/IDs empiecen de cero
        for table in OPERATIONAL_WIPE_ORDER + FULL_WIPE_EXTRA:
            conn.execute(
                "DELETE FROM sqlite_sequence WHERE name = ?", (table,)
            )
    settings.reset_to_defaults()
    return counts
