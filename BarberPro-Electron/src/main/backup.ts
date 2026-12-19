/**
 * Respaldos de Barber Pro — réplica de app/core/backup.py.
 *
 * - Respaldo automático al cerrar el programa y respaldos manuales (BD).
 * - Copia COMPLETA en ZIP: añade `security.json` (usuario y contraseña de
 *   acceso) y `config.json` (configuración del negocio, ticket, WhatsApp…) más
 *   las imágenes, para poder restaurar el usuario tal como estaba.
 * - Restauración segura: antes de sobrescribir se guarda una copia previa.
 * - Retención configurable (por defecto se conservan los últimos 10).
 */
import fs from 'node:fs'
import path from 'node:path'
import { configFile, imagesDir, securityFile, dataDir } from './paths'
import * as dbModule from './database'
import { createZip, readZip, listFiles, type ZipEntry } from './zipstore'

/** Archivos que componen una copia completa (rutas relativas al ZIP). */
export const FULL_BACKUP_FILES = [
  'data/barber_pro.db',
  'data/config.json',
  'data/security.json'
] as const

/** El ZIP siempre incluye `data/imgs/` si existe. */
const IMAGES_PREFIX = 'data/imgs/'

function stampNow(): string {
  const now = new Date()
  const pad = (n: number): string => String(n).padStart(2, '0')
  return (
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  )
}

export function safeLabel(label: string): string {
  return (label ?? '')
    .split('')
    .map((c) => (/[0-9A-Za-z_-]/.test(c) ? c : '_'))
    .join('')
}

export class BackupManager {
  private dbPath: () => string
  private backupDir: () => string
  keep: number

  constructor(dbPath: () => string, backupDir: () => string, keep = 10) {
    this.dbPath = dbPath
    this.backupDir = backupDir
    this.keep = keep
  }

  /** Cierra la base antes de restaurar (evita EPERM al reemplazar el WAL). */
  private closeDatabase(): void {
    try {
      dbModule.close()
    } catch {
      /* sin base abierta */
    }
  }

  /**
   * Copia consistente y síncrona de la base de datos con `VACUUM INTO`
   * (atómica: no depende de los archivos -wal/-shm del momento).
   * Si no se puede (p. ej. base no abierta), cae en la copia directa.
   */
  private snapshotDatabase(dbPath: string): string {
    const tmp = `${dbPath}.snapshot-${process.pid}-${Date.now()}`
    try {
      const db = dbModule.getDb()
      const escaped = tmp.replace(/'/g, "''")
      db.exec(`VACUUM INTO '${escaped}'`)
      if (!fs.existsSync(tmp) || fs.statSync(tmp).size === 0) {
        throw new Error('respaldo vacío')
      }
      return tmp
    } catch {
      // Alternativa: copia directa del archivo (mejor que no respaldar nada).
      fs.rmSync(tmp, { force: true })
      fs.copyFileSync(dbPath, tmp)
      return tmp
    }
  }

  backupNow(label = 'manual'): string {
    const src = this.dbPath()
    if (!fs.existsSync(src)) {
      throw new Error(`No existe la base de datos: ${src}`)
    }
    const destDir = this.backupDir()
    fs.mkdirSync(destDir, { recursive: true })
    const stamp = stampNow()
    let dest = path.join(destDir, `backup_${stamp}_${safeLabel(label)}.db`)
    let counter = 1
    while (fs.existsSync(dest)) {
      dest = path.join(destDir, `backup_${stamp}_${counter}_${safeLabel(label)}.db`)
      counter += 1
    }
    fs.copyFileSync(src, dest, fs.constants.COPYFILE_FICLONE)
    this.prune()
    return dest
  }

  /**
   * Copia COMPLETA: base de datos + configuración + credenciales + imágenes,
   * todo dentro de un `.zip` en la carpeta de respaldos.
   */
  backupFull(label = 'completo'): string {
    const dbPath = this.dbPath()
    if (!fs.existsSync(dbPath)) {
      throw new Error(`No existe la base de datos: ${dbPath}`)
    }
    const entries: ZipEntry[] = []
    const add = (absolutePath: string, zipName: string): void => {
      if (fs.existsSync(absolutePath)) {
        entries.push({ name: zipName, data: fs.readFileSync(absolutePath) })
      }
    }
    // Copia ATÓMICA de la base: la API de backup de SQLite evita que el .db y
    // el -wal queden de momentos distintos (respaldo inconsistente).
    const snapshot = this.snapshotDatabase(dbPath)
    entries.push({ name: 'data/barber_pro.db', data: fs.readFileSync(snapshot) })
    fs.rmSync(snapshot, { force: true })
    add(configFile(), 'data/config.json')
    add(securityFile(), 'data/security.json')
    for (const relative of listFiles(imagesDir())) {
      entries.push({
        name: `${IMAGES_PREFIX}${relative}`,
        data: fs.readFileSync(path.join(imagesDir(), relative))
      })
    }
    if (!entries.some((entry) => entry.name.endsWith('barber_pro.db'))) {
      throw new Error('No se pudo incluir la base de datos en la copia completa.')
    }

    const destDir = this.backupDir()
    fs.mkdirSync(destDir, { recursive: true })
    let dest = path.join(destDir, `backup_${stampNow()}_${safeLabel(label)}.zip`)
    let counter = 1
    while (fs.existsSync(dest)) {
      dest = path.join(destDir, `backup_${stampNow()}_${counter}_${safeLabel(label)}.zip`)
      counter += 1
    }
    fs.writeFileSync(dest, createZip(entries))
    this.prune()
    return dest
  }

  prune(): void {
    const backups = this.listAllBackups()
    for (const old of backups.slice(Math.max(0, this.keep))) {
      try {
        fs.unlinkSync(old)
      } catch {
        /* silencioso */
      }
    }
  }

  /** Respaldos (BD y copias completas), más recientes primero. */
  listAllBackups(): string[] {
    const dir = this.backupDir()
    if (!fs.existsSync(dir)) return []
    return fs
      .readdirSync(dir)
      .filter((name) => name.startsWith('backup_') && /\.(db|zip)$/i.test(name))
      .map((name) => path.join(dir, name))
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)
  }

  listBackups(): string[] {
    return this.listAllBackups().filter((file) => /\.db$/i.test(file))
  }

  /** Copias completas (.zip), más recientes primero. */
  listFullBackups(): string[] {
    return this.listAllBackups().filter((file) => /\.zip$/i.test(file))
  }

  restore(backup: string): string {
    if (!fs.existsSync(backup)) {
      throw new Error(`El respaldo no existe: ${backup}`)
    }
    // Validación mínima: que sea un archivo SQLite (cabecera "SQLite format 3\0").
    const fd = fs.openSync(backup, 'r')
    try {
      const header = Buffer.alloc(16)
      fs.readSync(fd, header, 0, 16, 0)
      if (header.toString('latin1') !== 'SQLite format 3\0') {
        throw new Error('El archivo no es una base de datos válida.')
      }
    } finally {
      fs.closeSync(fd)
    }
    const preRestore = this.backupNow('pre_restore')
    fs.copyFileSync(backup, this.dbPath())
    return preRestore
  }

  /**
   * Restaura una copia COMPLETA: base de datos, configuración, credenciales de
   * acceso e imágenes. Devuelve el respaldo previo creado por seguridad.
   */
  restoreFull(zipPath: string): string {
    if (!fs.existsSync(zipPath)) {
      throw new Error(`La copia no existe: ${zipPath}`)
    }
    const entries = readZip(fs.readFileSync(zipPath))
    const dbEntry = entries.get('data/barber_pro.db')
    if (!dbEntry) {
      throw new Error('La copia no contiene la base de datos.')
    }
    // Copia previa completa antes de sobrescribir.
    const preRestore = this.backupFull('pre_restore')

    const dataFolder = dataDir()
    fs.mkdirSync(dataFolder, { recursive: true })
    fs.mkdirSync(imagesDir(), { recursive: true })

    // Limpieza: se restaura «tal cual», no se mezclan datos viejos y nuevos.
    // La base debe estar cerrada para poder borrar el WAL sin EPERM.
    this.closeDatabase()
    for (const suffix of ['-wal', '-shm']) {
      const candidate = `${this.dbPath()}${suffix}`
      try {
        if (fs.existsSync(candidate)) fs.rmSync(candidate, { force: true })
      } catch {
        /* el llamador cerrará la base y reintentará */
      }
    }
    for (const [name, data] of entries) {
      if (name.startsWith('data/imgs/')) {
        fs.mkdirSync(imagesDir(), { recursive: true })
        fs.writeFileSync(path.join(imagesDir(), name.slice(IMAGES_PREFIX.length)), data)
      } else if (name.startsWith('data/')) {
        fs.writeFileSync(path.join(dataFolder, name.slice('data/'.length)), data)
      }
    }
    return preRestore
  }
}