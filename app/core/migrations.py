"""Migraciones versionadas del esquema de Barber Pro Windows.

Cada versión vive en ``MIGRATIONS[version]`` y se aplica en orden usando
``PRAGMA user_version``. Nunca se modifican migraciones publicadas: para
cambios futuros se agrega una versión nueva.
"""
from __future__ import annotations

from typing import Callable

from app.core.database import Database

SCHEMA_V1 = """
-- Barberos (personal de la barbería)
CREATE TABLE IF NOT EXISTS barbers (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT NOT NULL,
    phone           TEXT NOT NULL DEFAULT '',
    specialty       TEXT NOT NULL DEFAULT '',
    color           TEXT NOT NULL DEFAULT '#4778E8',
    commission_type TEXT NOT NULL DEFAULT 'percent'   -- percent | fixed
                      CHECK (commission_type IN ('percent','fixed')),
    commission_value REAL NOT NULL DEFAULT 0 CHECK (commission_value >= 0),
    active          INTEGER NOT NULL DEFAULT 1,
    created_at      TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- Catálogo de servicios
CREATE TABLE IF NOT EXISTS services (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    name         TEXT NOT NULL UNIQUE COLLATE NOCASE,
    description  TEXT NOT NULL DEFAULT '',
    price        REAL NOT NULL DEFAULT 0 CHECK (price >= 0),
    duration_min INTEGER NOT NULL DEFAULT 30 CHECK (duration_min > 0),
    active       INTEGER NOT NULL DEFAULT 1,
    sort_order   INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- Clientes
CREATE TABLE IF NOT EXISTS clients (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    phone      TEXT NOT NULL DEFAULT '',
    notes      TEXT NOT NULL DEFAULT '',
    points     INTEGER NOT NULL DEFAULT 0,
    active     INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_clients_phone ON clients(phone) WHERE phone <> '';
CREATE INDEX IF NOT EXISTS idx_clients_name ON clients(name);

-- Citas
CREATE TABLE IF NOT EXISTS appointments (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id   INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    barber_id   INTEGER REFERENCES barbers(id) ON DELETE SET NULL,
    starts_at   TEXT NOT NULL,              -- 'YYYY-MM-DD HH:MM' hora local
    ends_at     TEXT NOT NULL,
    status      TEXT NOT NULL DEFAULT 'scheduled'
                CHECK (status IN ('scheduled','confirmed','in_progress',
                                  'completed','cancelled','no_show')),
    price       REAL NOT NULL DEFAULT 0,
    discount    REAL NOT NULL DEFAULT 0 CHECK (discount >= 0),
    notes       TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_appt_start   ON appointments(starts_at);
CREATE INDEX IF NOT EXISTS idx_appt_barber  ON appointments(barber_id, starts_at);
CREATE INDEX IF NOT EXISTS idx_appt_client  ON appointments(client_id);
CREATE INDEX IF NOT EXISTS idx_appt_status  ON appointments(status);

CREATE TABLE IF NOT EXISTS appointment_services (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    appointment_id INTEGER NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
    service_id     INTEGER REFERENCES services(id) ON DELETE SET NULL,
    service_name   TEXT NOT NULL,
    price          REAL NOT NULL DEFAULT 0,
    duration_min   INTEGER NOT NULL DEFAULT 30
);
CREATE INDEX IF NOT EXISTS idx_appt_services ON appointment_services(appointment_id);

-- Sesiones de caja
CREATE TABLE IF NOT EXISTS cash_sessions (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    opened_at    TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    closed_at    TEXT,
    initial_fund REAL NOT NULL DEFAULT 0 CHECK (initial_fund >= 0),
    counted      REAL,
    expected     REAL,
    difference   REAL,
    status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
    opened_by    TEXT NOT NULL DEFAULT '',
    closed_by    TEXT NOT NULL DEFAULT '',
    note         TEXT NOT NULL DEFAULT ''
);

-- Ventas (tickets)
CREATE TABLE IF NOT EXISTS sales (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    folio            INTEGER NOT NULL UNIQUE,
    appointment_id   INTEGER REFERENCES appointments(id) ON DELETE SET NULL,
    client_id        INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    barber_id        INTEGER REFERENCES barbers(id) ON DELETE SET NULL,
    subtotal         REAL NOT NULL DEFAULT 0,
    discount         REAL NOT NULL DEFAULT 0,
    total            REAL NOT NULL DEFAULT 0,
    payment_method   TEXT NOT NULL DEFAULT 'cash'
                     CHECK (payment_method IN ('cash','card','transfer')),
    paid             REAL NOT NULL DEFAULT 0,
    change_due       REAL NOT NULL DEFAULT 0,
    cash_session_id  INTEGER REFERENCES cash_sessions(id) ON DELETE SET NULL,
    points_earned    INTEGER NOT NULL DEFAULT 0,
    points_redeemed  INTEGER NOT NULL DEFAULT 0,
    created_at       TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_sales_created  ON sales(created_at);
CREATE INDEX IF NOT EXISTS idx_sales_barber   ON sales(barber_id);
CREATE INDEX IF NOT EXISTS idx_sales_client   ON sales(client_id);
CREATE INDEX IF NOT EXISTS idx_sales_session  ON sales(cash_session_id);

CREATE TABLE IF NOT EXISTS sale_items (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id      INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    service_id   INTEGER REFERENCES services(id) ON DELETE SET NULL,
    service_name TEXT NOT NULL,
    quantity     REAL NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price   REAL NOT NULL DEFAULT 0,
    barber_id    INTEGER REFERENCES barbers(id) ON DELETE SET NULL,
    line_total   REAL NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(sale_id);

-- Movimientos de caja (entradas / salidas / ventas)
CREATE TABLE IF NOT EXISTS cash_movements (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER REFERENCES cash_sessions(id) ON DELETE CASCADE,
    datetime   TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    type       TEXT NOT NULL CHECK (type IN ('in','out','sale')),
    concept    TEXT NOT NULL DEFAULT '',
    amount     REAL NOT NULL DEFAULT 0,
    method     TEXT NOT NULL DEFAULT 'cash'
               CHECK (method IN ('cash','card','transfer')),
    sale_id    INTEGER REFERENCES sales(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_movements_session ON cash_movements(session_id);
CREATE INDEX IF NOT EXISTS idx_movements_datetime ON cash_movements(datetime);

-- Fidelidad: historial de puntos
CREATE TABLE IF NOT EXISTS loyalty_ledger (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id  INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    sale_id    INTEGER REFERENCES sales(id) ON DELETE SET NULL,
    delta      REAL NOT NULL,
    balance    REAL NOT NULL,
    concept    TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_loyalty_client ON loyalty_ledger(client_id, id);

-- Fidelidad: recompensas canjeables
CREATE TABLE IF NOT EXISTS loyalty_rewards (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    name           TEXT NOT NULL,
    description    TEXT NOT NULL DEFAULT '',
    points_cost    INTEGER NOT NULL DEFAULT 100 CHECK (points_cost > 0),
    reward_type    TEXT NOT NULL DEFAULT 'discount'
                   CHECK (reward_type IN ('discount','free_service')),
    value          REAL NOT NULL DEFAULT 0,   -- descuento ($) o precio del servicio gratis
    service_id     INTEGER REFERENCES services(id) ON DELETE SET NULL,
    active         INTEGER NOT NULL DEFAULT 1
);

-- Notificaciones in-app
CREATE TABLE IF NOT EXISTS notifications (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    type           TEXT NOT NULL DEFAULT 'info',  -- reminder|pending|info|loyalty|system
    title          TEXT NOT NULL,
    body           TEXT NOT NULL DEFAULT '',
    client_id      INTEGER REFERENCES clients(id) ON DELETE CASCADE,
    appointment_id INTEGER REFERENCES appointments(id) ON DELETE CASCADE,
    read           INTEGER NOT NULL DEFAULT 0,
    created_at     TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read, id);
"""

MIGRATIONS: dict[int, list[str]] = {
    1: [SCHEMA_V1],
}


def run_migrations(db: Database, log: Callable[[str], None] | None = None) -> int:
    logger = log or (lambda msg: print(f"[migraciones] {msg}"))
    current = db.user_version()
    for version in sorted(MIGRATIONS):
        if version <= current:
            continue
        logger(f"Aplicando migración v{version}…")
        script = (
            "BEGIN IMMEDIATE;\n"
            + "\n".join(MIGRATIONS[version])
            + f"\nPRAGMA user_version = {version};\n"
            + "COMMIT;"
        )
        try:
            db.execute_script(script)
        except Exception:
            try:
                db.conn.execute("ROLLBACK")
            except Exception:
                pass
            raise
        logger(f"Migración v{version} aplicada.")
    return db.user_version()
