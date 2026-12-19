/**
 * Pruebas REALES de citas y WhatsApp sobre el motor de la app (sin UI):
 *   - agenda una cita real (barbero, cliente, servicios, notas con teléfono)
 *   - la consulta, reprograma y cambia de estado (confirmar / cancelar)
 *   - detecta choque de horario del barbero
 *   - verifica normalización de teléfonos y las URLs de WhatsApp (app / web)
 */
import { existsSync, mkdirSync, mkdtempSync, copyFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { initContext, getContext, type AppContext } from '../src/main/store'
import { buildWebUrl, buildDesktopUrl, extractPhoneFromNotes, normalizePhone, renderTemplate, resolveTargetPhone } from '@shared/whatsapp'
import { whatsappDesktopInstalled } from '../src/main/whatsapp'
import * as db from '../src/main/database'

const REAL_DB = path.resolve(__dirname, '..', 'data', 'barber_pro.db')

let ctx: AppContext
let appointmentId = 0

beforeAll(() => {
  const baseDir = mkdtempSync(path.join(os.tmpdir(), 'barberpro-real-'))
  mkdirSync(path.join(baseDir, 'data'), { recursive: true })
  process.env.BARBER_BASE_DIR = baseDir
  if (existsSync(REAL_DB)) copyFileSync(REAL_DB, path.join(baseDir, 'data', 'barber_pro.db'))
  ctx = initContext()
})

afterAll(() => {
  try { db.close() } catch { /* ignorar */ }
})

describe('agenda real: alta de citas', () => {
  it('crea cliente, barbero y cita con el teléfono en las notas', () => {
    const { barbers, clients, services, appointments } = getContext()

    const service = services.listServices().find((item) => item.active)!
    const barber = barbers.saveBarber({ name: 'Barbero Prueba', commissionType: 'percent', commission: 50 })
    const client = clients.createClient('Cliente WhatsApp', '9812345678')

    const day = new Date()
    day.setDate(day.getDate() + 3)
    const date = day.toISOString().slice(0, 10)
    // El número del cliente se deja también en las notas de la cita.
    const notes = 'Corte clásico. Contacto: 981 234 5678'

    const created = appointments.create(client.id, barber.id, [service.id], date, '11:30', notes)
    appointmentId = created.id

    const detail = appointments.get(appointmentId)
    expect(detail).not.toBeNull()
    expect(detail!.notes).toContain('981 234 5678')
    expect(detail!.client_phone).toBe('9812345678')
    expect(detail!.barber_name).toBe('Barbero Prueba')
    expect(detail!.services).toContain(service.name)
    expect(detail!.status).toBe('scheduled')
  })

  it('la cita aparece en el día y en el mes', () => {
    const { appointments } = getContext()
    const detail = appointments.get(appointmentId)!
    const day = detail.starts_at.slice(0, 10)
    const list = appointments.listDay(day)
    expect(list.some((row) => row.id === appointmentId)).toBe(true)
    const counts = appointments.monthCounts(Number(day.slice(0, 4)), Number(day.slice(5, 7)))
    expect(Object.values(counts).some((value) => value > 0)).toBe(true)
  })

  it('reprograma la cita a otra fecha', () => {
    const { appointments } = getContext()
    const next = new Date()
    next.setDate(next.getDate() + 5)
    const date = next.toISOString().slice(0, 10)
    appointments.reschedule(appointmentId, date, '16:00')
    const moved = appointments.get(appointmentId)!
    expect(moved.starts_at.slice(0, 10)).toBe(date)
    expect(moved.starts_at.slice(11, 16)).toBe('16:00')
  })

  it('confirma la cita y luego la cancela', () => {
    const { appointments } = getContext()
    appointments.setStatus(appointmentId, 'confirmed')
    expect(appointments.get(appointmentId)!.status).toBe('confirmed')
    appointments.setStatus(appointmentId, 'cancelled')
    expect(appointments.get(appointmentId)!.status).toBe('cancelled')
  })

  it('rechaza doble reserva del mismo barbero (no superpone)', () => {
    const { appointments, barbers, clients, services } = getContext()
    const barber = barbers.saveBarber({ name: 'Barbero Choque', commissionType: 'percent', commission: 50 })
    const client = clients.createClient('Cliente Choque', '9819998888')
    const service = services.listServices().find((item) => item.active)!
    const date = new Date().toISOString().slice(0, 10)
    const primera = appointments.create(client.id, barber.id, [service.id], date, '13:00', 'uno')
    expect(primera.id).toBeGreaterThan(0)
    expect(() =>
      appointments.create(client.id, barber.id, [service.id], date, '13:00', 'dos')
    ).toThrow(/ya tiene una cita/i)
  })
})

describe('WhatsApp: teléfono de las notas y URLs', () => {
  it('toma el número del cliente desde las notas de la cita', () => {
    const { appointments } = getContext()
    const detail = appointments.get(appointmentId)!
    const numbers = (detail.notes.match(/\d{2,4}[\s-]?\d{2,4}[\s-]?\d{4}/g) ?? []).map((n) =>
      n.replace(/\D/g, '')
    )
    const chosen = numbers.find((n) => n.length === 10) ?? detail.client_phone ?? ''
    expect(chosen).toBe('9812345678')
  })

  it('normaliza números nacionales a formato internacional', () => {
    expect(normalizePhone('9812345678')).toBe('529812345678')
    expect(normalizePhone('981 234 5678')).toBe('529812345678')
    expect(normalizePhone('+52 981 234 5678')).toBe('529812345678')
    expect(normalizePhone('(0981) 234-5678')).toBe('529812345678')
  })

  it('renderiza la plantilla de confirmación con datos reales', () => {
    const message = renderTemplate(
      'Hola {cliente}, te confirmamos tu cita en {negocio} el {fecha} a las {hora} ({servicio}).',
      { cliente: 'Cliente WhatsApp', negocio: 'Barbería de prueba', fecha: '2026-12-19', hora: '11:30', servicio: 'Corte clásico' }
    )
    expect(message).toContain('Hola Cliente WhatsApp')
    expect(message).toContain('Barbería de prueba')
    expect(message).toContain('2026-12-19')
    expect(message).toContain('11:30')
    expect(message).toContain('Corte clásico')
    expect(message).not.toContain('{')
  })

  it('genera la URL de WhatsApp Web con el número del cliente', () => {
    const url = buildWebUrl('9812345678', 'Hola, tu cita está confirmada')
    expect(url).toBe('https://wa.me/529812345678?text=Hola%2C%20tu%20cita%20est%C3%A1%20confirmada')
    expect(() => buildWebUrl('', 'sin numero')).toThrow()
  })

  it('genera el enlace de la app de escritorio con el mismo número', () => {
    const url = buildDesktopUrl('9812345678', 'Hola')
    expect(url).toBe('whatsapp://send?phone=529812345678&text=Hola')
  })

  it('detecta si está instalada la app de WhatsApp en este equipo', () => {
    // Debe devolver un booleano sin lanzar errores (busca en disco).
    expect(typeof whatsappDesktopInstalled()).toBe('boolean')
  })
})