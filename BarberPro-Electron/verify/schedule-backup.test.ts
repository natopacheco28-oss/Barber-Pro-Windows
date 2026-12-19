/**
 * Pruebas REALES de:
 *   - horario del negocio en formato 12 h (apertura, salida/regreso de comer, cierre)
 *   - respaldo completo de datos (todo en un solo .zip)
 */
import { existsSync, mkdirSync, mkdtempSync, copyFileSync, readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { initContext, getContext, type AppContext } from '../src/main/store'
import { BackupManager } from '../src/main/backup'
import {
  to12h,
  formatHour,
  parseHourInput
} from '../src/renderer/src/lib/format'
import { scheduleWarning } from '@shared/whatsapp'
import { DEFAULT_SETTINGS } from '@shared/constants'
import { readZip } from '../src/main/zipstore'
import * as db from '../src/main/database'
import { databasePath } from '../src/main/paths'

const REAL_DB = path.resolve(__dirname, '..', 'data', 'barber_pro.db')

let ctx: AppContext
let baseDir: string
let backups: BackupManager

beforeAll(() => {
  baseDir = mkdtempSync(path.join(os.tmpdir(), 'barberpro-horario-'))
  mkdirSync(path.join(baseDir, 'data'), { recursive: true })
  process.env.BARBER_BASE_DIR = baseDir
  if (existsSync(REAL_DB)) copyFileSync(REAL_DB, path.join(baseDir, 'data', 'barber_pro.db'))
  ctx = initContext()
  backups = new BackupManager(databasePath, () => path.join(baseDir, 'backups'), 10)
})

afterAll(() => {
  try { db.close() } catch { /* ignorar */ }
})

describe('horario del negocio (12 h)', () => {
  it('convierte horas a formato 12 h con a. m./p. m.', () => {
    expect(to12h('09:00')).toBe('9:00 a. m.')
    expect(to12h('12:00')).toBe('12:00 p. m.')
    expect(to12h('00:30')).toBe('12:30 a. m.')
    expect(to12h('13:45')).toBe('1:45 p. m.')
    expect(to12h('20:00')).toBe('8:00 p. m.')
  })

  it('respeta el formato configurado (12 h o 24 h)', () => {
    expect(formatHour('09:00', '12')).toBe('9:00 a. m.')
    expect(formatHour('09:00', '24')).toBe('09:00')
    expect(formatHour('19:30', '12')).toBe('7:30 p. m.')
  })

  it('acepta entradas en 12 h y las guarda en 24 h', () => {
    expect(parseHourInput('9:00 am')).toBe('09:00')
    expect(parseHourInput('9:00 a.m.')).toBe('09:00')
    expect(parseHourInput('8:00 pm')).toBe('20:00')
    expect(parseHourInput('8:00 p. m.')).toBe('20:00')
    expect(parseHourInput('12:00 am')).toBe('00:00')
    expect(parseHourInput('09:00')).toBe('09:00')
    expect(parseHourInput('basura')).toBe('')
    expect(parseHourInput('25:00')).toBe('')
  })

  it('guarda los 4 horarios en la configuración', () => {
    const { settings } = getContext()
    settings.update({
      'business.open_time': '09:00',
      'business.lunch_out': '14:00',
      'business.lunch_in': '16:00',
      'business.close_time': '20:00',
      'business.time_format': '12'
    })
    expect(settings.get('business.open_time')).toBe('09:00')
    expect(settings.get('business.lunch_out')).toBe('14:00')
    expect(settings.get('business.lunch_in')).toBe('16:00')
    expect(settings.get('business.close_time')).toBe('20:00')
    expect(settings.get('business.time_format')).toBe('12')
  })

  it('los valores por defecto incluyen los horarios de comida', () => {
    expect(DEFAULT_SETTINGS.business.lunch_out).toBe('14:00')
    expect(DEFAULT_SETTINGS.business.lunch_in).toBe('16:00')
    expect(DEFAULT_SETTINGS.business.time_format).toBe('12')
  })

  it('avisa cuando la cita cae fuera del horario o en la hora de comer', () => {
    const hours = {
      open_time: '09:00',
      lunch_out: '14:00',
      lunch_in: '16:00',
      close_time: '20:00'
    }
    expect(scheduleWarning('10:00', hours)).toBe('')
    expect(scheduleWarning('13:30', hours)).toBe('')
    expect(scheduleWarning('19:59', hours)).toBe('')
    // Antes de abrir
    expect(scheduleWarning('08:30', hours)).toMatch(/antes de la apertura/)
    // Después del cierre
    expect(scheduleWarning('20:00', hours)).toMatch(/despu.s del cierre/)
    expect(scheduleWarning('21:15', hours)).toMatch(/despu.s del cierre/)
    // Hora de comer
    expect(scheduleWarning('14:00', hours)).toMatch(/hora de comer/)
    expect(scheduleWarning('15:30', hours)).toMatch(/hora de comer/)
    // Justo al regresar de comer ya está permitido
    expect(scheduleWarning('16:00', hours)).toBe('')
  })

  it('no avisa si los horarios no están definidos o están vacíos', () => {
    expect(scheduleWarning('03:00', { open_time: '', lunch_out: '', lunch_in: '', close_time: '' })).toBe('')
    expect(scheduleWarning('03:00', { open_time: '00:00', lunch_out: '', lunch_in: '', close_time: '' })).toBe('')
    expect(scheduleWarning('basura', { open_time: '09:00', lunch_out: '14:00', lunch_in: '16:00', close_time: '20:00' })).toBe('')
  })
})

describe('respaldar datos (todo en un .zip)', () => {
  it('crea una copia con datos, configuración y credenciales', () => {
    const { clients, appointments, barbers, services, security, settings } = getContext()
    security.changeLogin('usuario_horario', 'claveHorario1')
    clients.createClient('Cliente Horario', '9812345678')
    const barber = barbers.saveBarber({ name: 'Barbero Horario', commissionType: 'percent', commission: 50 })
    const service = services.listServices(false)[0]
    appointments.create(
      clients.getClient(1)?.id ?? 1,
      barber.id,
      [service.id],
      new Date().toISOString().slice(0, 10),
      '11:00',
      'Contacto: 981 234 5678'
    )

    const zip = backups.backupFull('respaldo')
    expect(existsSync(zip)).toBe(true)

    const entries = readZip(readFileSync(zip))
    const nombres = [...entries.keys()]
    expect(nombres.some((n) => n.endsWith('barber_pro.db'))).toBe(true)
    expect(nombres).toContain('data/config.json')
    expect(nombres).toContain('data/security.json')

    // La configuración guardada con los horarios viaja en la copia.
    const config = JSON.parse(entries.get('data/config.json')!.toString('utf8')) as {
      business: { lunch_out: string; lunch_in: string; time_format: string }
    }
    expect(config.business.lunch_out).toBe('14:00')
    expect(config.business.lunch_in).toBe('16:00')
    expect(config.business.time_format).toBe('12')

    // Las credenciales de acceso también.
    const securityJson = JSON.parse(entries.get('data/security.json')!.toString('utf8')) as {
      login: { user: string }
    }
    expect(securityJson.login.user).toBe('usuario_horario')
  })

  it('restaura la copia y recupera horarios y credenciales', () => {
    const zip = backups.listFullBackups()[0]
    db.close()
    backups.restoreFull(zip)
    db.reopen(databasePath())
    const { settings, security } = getContext()
    expect(settings.get('business.lunch_out')).toBe('14:00')
    expect(settings.get('business.lunch_in')).toBe('16:00')
    expect(security.currentUser).toBe('usuario_horario')
    expect(security.authenticate('usuario_horario', 'claveHorario1')).toBe(true)
  })
})