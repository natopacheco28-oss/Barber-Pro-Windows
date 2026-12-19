/**
 * Acceso a la base de datos SQLite de Barber Pro (réplica de app/core/database.py).
 *
 * Conexión única con PRAGMAs de integridad (claves foráneas + WAL) para
 * resistir cortes de energía. Las transacciones se controlan explícitamente
 * con `transaction()`.
 */
import fs from 'node:fs'
import path from 'node:path'
import DatabaseConstructor from 'better-sqlite3'

export type Db = DatabaseConstructor.Database
export type Row = Record<string, unknown>

let instance: Db | null = null

export function connect(databaseFilePath: string): Db {
  fs.mkdirSync(path.dirname(databaseFilePath), { recursive: true })
  const db = new DatabaseConstructor(databaseFilePath)
  db.pragma('foreign_keys = ON')
  db.pragma('journal_mode = WAL')
  db.pragma('synchronous = NORMAL')
  instance = db
  return db
}

export function getDb(): Db {
  if (!instance) throw new Error('La base de datos no está abierta; llama a connect().')
  return instance
}

export function close(): void {
  if (instance) {
    instance.close()
    instance = null
  }
}

export function reopen(databaseFilePath: string): Db {
  close()
  return connect(databaseFilePath)
}

// ---------------------------------------------------------------------------
// API cómoda (mismos nombres que el servicio Python)
// ---------------------------------------------------------------------------

export function query<T = Row>(sql: string, params: unknown[] = []): T[] {
  return getDb().prepare(sql).all(...params) as T[]
}

export function one<T = Row>(sql: string, params: unknown[] = []): T | null {
  const row = getDb().prepare(sql).get(...params)
  return (row as T | undefined) ?? null
}

/** Ejecuta una sentencia y devuelve el lastInsertRowid. */
export function execute(sql: string, params: unknown[] = []): number {
  const result = getDb().prepare(sql).run(...params)
  return Number(result.lastInsertRowid ?? 0)
}

/** Devuelve el número de filas afectadas (equivalente a cursor.rowcount). */
export function executeCount(sql: string, params: unknown[] = []): number {
  const result = getDb().prepare(sql).run(...params)
  return Number(result.changes ?? 0)
}

export function executeMany(sql: string, seq: unknown[][]): void {
  const stmt = getDb().prepare(sql)
  const run = getDb().transaction((rows: unknown[][]) => {
    for (const params of rows) stmt.run(...params)
  })
  run(seq)
}

export function executeScript(sqlScript: string): void {
  getDb().exec(sqlScript)
}

/** Transacción explícita (todo o nada). Equivale a BEGIN IMMEDIATE de Python. */
export function transaction<T>(fn: () => T): T {
  const db = getDb()
  const runner = db.transaction(fn)
  return runner()
}

// ---------------------------------------------------------------------------
// Versión de esquema (migraciones)
// ---------------------------------------------------------------------------

export function userVersion(): number {
  const row = getDb().prepare('PRAGMA user_version').get() as { user_version: number }
  return Number(row.user_version ?? 0)
}

export function setUserVersion(version: number): void {
  getDb().exec(`PRAGMA user_version = ${Math.floor(version)}`)
}