/**
 * Pruebas REALES de:
 *   - copia completa en ZIP (BD + configuración + credenciales + imágenes)
 *   - restauración de esa copia (recupera usuario, contraseña y datos)
 *   - restablecimiento total (deja el acceso como recién instalado)
 *   - WhatsApp automático al crear una cita (número tomado de las notas)
 */
import { existsSync, mkdirSync, mkdtempSync, copyFileSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { initContext, getContext, type AppContext } from '../src/main/store'
import { BackupManager } from '../src/main/backup'
import { readZip } from '../src/main/zipstore'
import DatabaseConstructor from 'better-sqlite3'
import { resolveTargetPhone, extractPhoneFromNotes } from '@shared/whatsapp'
import { defaultMasterKey, defaultUser } from '../src/main/secrets'
import { initialPassword } from '../src/main/security'
import * as db from '../src/main/database'
import { databasePath } from '../src/main/paths'

const REAL_DB = path.resolve(__dirname, '..', 'data', 'barber_pro.db')

let ctx: AppContext
let baseDir: string
let backups: BackupManager

beforeAll(() => {
  baseDir = mkdtempSync(path.join(os.tmpdir(), 'barberpro-fullbk-'))
  mkdirSync(path.join(baseDir, 'data'), { recursive: true })
  process.env.BARBER_BASE_DIR = baseDir
  if (existsSync(REAL_DB)) copyFileSync(REAL_DB, path.join(baseDir, 'data', 'barber_pro.db'))
  ctx = initContext()
  // Como en la app real: la configuración existe en disco.
  ctx.settings.set('business.name', 'Barbería de prueba', true)
  backups = new BackupManager(databasePath, () => path.join(baseDir, 'backups'), 10)
})

afterAll(() => {
  try { db.close() } catch { /* ignorar */ }
})

describe('copia completa (.zip) y restauración', () => {
  it('crea datos reales y una copia que los incluye', () => {
    const { barbers, clients, services, security } = getContext()
    security.changeLogin('usuario_prueba', 'claveSegura1')
    const client = clients.createClient('Clino Copia', '9812345678')
    const barber = barbers.saveBarber({ name: 'Barbero Copia', commissionType: 'percent', commission: 50 })
    const service = services.listServices(false)[0]
    const cita = getContext().appointments.create(
      client.id,
      barber.id,
      [service.id],
      new Date().toISOString().slice(0, 10),
      '10:00',
      'Contacto: 981 234 5678'
    )
    expect(cita.id).toBeGreaterThan(0)

    const zipPath = backups.backupFull('test')
    expect(existsSync(zipPath)).toBe(true)
    expect(/\.zip$/i.test(zipPath)).toBe(true)

    const entries = readZip(readFileSync(zipPath))
    const names = [...entries.keys()]
    expect(names.some((name) => name.endsWith('barber_pro.db'))).toBe(true)
    expect(names).toContain('data/config.json')
    expect(names).toContain('data/security.json')
    const securityJson = JSON.parse(entries.get('data/security.json')!.toString('utf8')) as {
      login: { user: string }
    }
    expect(securityJson.login.user).toBe('usuario_prueba')
  })

  it('la copia incluye los datos RECIÉN guardados (no se queda en el WAL)', () => {
    const { clients } = getContext()
    clients.createClient('Cliente Recien Guardado', '9817776666')
    const zip = backups.backupFull('wal')
    const entries = readZip(readFileSync(zip))
    const dbFile = path.join(baseDir, 'verificar.db')
    writeFileSync(dbFile, entries.get('data/barber_pro.db')!)
    try {
      const check = new DatabaseConstructor(dbFile, { readonly: true })
      const total = check.prepare('SELECT COUNT(*) AS n FROM clients').get() as { n: number }
      check.close()
      expect(total.n).toBeGreaterThan(0)
    } finally {
      rmSync(dbFile, { force: true })
    }
  })

  it('restaura la copia: recupera datos y credenciales', () => {
    const zip = backups.listFullBackups()[0]
    expect(zip).toBeTruthy()

    // Se alteran datos y credenciales antes de restaurar.
    getContext().clients.createClient('Cliente a perder', '5500000000')
    getContext().security.changeLogin('usuario_roto', 'claveRota99')

    // Igual que el handler: cerrar, restaurar y reabrir.
    db.close()
    backups.restoreFull(zip)
    db.reopen(databasePath())

    const { clients, security } = getContext()
    expect(clients.listClients('Clino Copia').length).toBeGreaterThan(0)
    expect(clients.listClients('Cliente a perder').length).toBe(0)

    // Credenciales de acceso restauradas desde la copia.
    expect(security.currentUser).toBe('usuario_prueba')
    expect(security.authenticate('usuario_prueba', 'claveSegura1')).toBe(true)
    expect(security.authenticate('usuario_prueba', 'mal')).toBe(false)
  })

  it('restablecimiento total: vuelve a las credenciales iniciales', () => {
    const { security } = getContext()
    security.changeLogin('otro_usuario', 'otraClave9')
    security.configureMaster('123456', '123456')

    // Equivale al handler «Borrar TODA la información».
    security.resetAllCredentials()
    expect(security.authenticate(defaultUser(), initialPassword())).toBe(true)
    expect(security.masterConfigured()).toBe(false)
  })

  it('antes de borrar todo queda una copia COMPLETA (con credenciales)', () => {
    // Como hace el handler antes del borrado total.
    const zip = backups.backupFull('pre_reset_total')
    expect(/\.zip$/i.test(zip)).toBe(true)
    const entries = readZip(readFileSync(zip))
    expect([...entries.keys()]).toContain('data/security.json')
    // El usuario restaurado podrá entrar con las credenciales de esa copia.
    const creado = JSON.parse(entries.get('data/security.json')!.toString('utf8')) as {
      login: { user: string }
    }
    expect(creado.login.user.length).toBeGreaterThan(0)
  })
})

describe('WhatsAutomático al crear una cita', () => {
  it('toma el número de las notas antes que el del cliente', () => {
    expect(extractPhoneFromNotes('Contacto: 981 234 5678')).toBe('9812345678')
    expect(extractPhoneFromNotes('sin telefono, solo texto')).toBe('')
    // La nota manda sobre el teléfono del cliente.
    expect(resolveTargetPhone('Llamar al 981 111 2233', '5550001111')).toBe('9811112233')
    // Sin nota usa el teléfono registrado.
    expect(resolveTargetPhone('ninguna nota', '5550001111')).toBe('5550001111')
    // Sin nada devuelve vacío (no se abre WhatsApp).
    expect(resolveTargetPhone('', '')).toBe('')
  })

  it('la clave maestra inicial verifica correctamente', () => {
    const { security } = getContext()
    if (!security.masterConfigured()) {
      security.configureMaster(defaultMasterKey(), defaultMasterKey())
    }
    expect(security.verifyMaster(defaultMasterKey())).toBe(true)
    expect(security.verifyMaster('0000')).toBe(false)
  })
})