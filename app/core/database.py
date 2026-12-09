import sqlite3
from app.core.paths import DB_PATH, ensure_directories
SCHEMA = """
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS clients(id INTEGER PRIMARY KEY,name TEXT NOT NULL,phone TEXT DEFAULT '',notes TEXT DEFAULT '',created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS barbers(id INTEGER PRIMARY KEY,name TEXT NOT NULL,phone TEXT DEFAULT '',active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS services(id INTEGER PRIMARY KEY,name TEXT NOT NULL,duration_min INTEGER NOT NULL DEFAULT 30,price REAL NOT NULL DEFAULT 0,active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS appointments(id INTEGER PRIMARY KEY,client_id INTEGER REFERENCES clients(id),barber_id INTEGER REFERENCES barbers(id),service_id INTEGER REFERENCES services(id),starts_at TEXT NOT NULL,ends_at TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'scheduled',notes TEXT DEFAULT '',created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sales(id INTEGER PRIMARY KEY,appointment_id INTEGER REFERENCES appointments(id),barber_id INTEGER REFERENCES barbers(id),total REAL NOT NULL DEFAULT 0,payment_method TEXT DEFAULT 'cash',created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS loyalty_ledger(id INTEGER PRIMARY KEY,client_id INTEGER NOT NULL REFERENCES clients(id),points REAL NOT NULL,reason TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
"""
def connect():
    ensure_directories()
    db=sqlite3.connect(DB_PATH); db.row_factory=sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    return db
def initialize_database():
    with connect() as db: db.executescript(SCHEMA)
