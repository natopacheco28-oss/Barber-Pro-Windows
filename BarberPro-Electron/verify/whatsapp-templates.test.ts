/**
 * Plantillas de WhatsApp de la versión 1.3.0: texto exacto, UTF-8 y enlaces
 * codificados una sola vez.
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../src/shared/constants'
import { generarEnlaceWhatsApp, normalizePhone, renderTemplate } from '../src/shared/whatsapp'

const confirm = DEFAULT_SETTINGS.whatsapp.confirm_template
const reminder = DEFAULT_SETTINGS.whatsapp.reminder_template

describe('plantillas de WhatsApp', () => {
  it('confirmación usa la cabecera, los campos y el cierre exactos', () => {
    expect(confirm.startsWith('💈 *¡CITA CONFIRMADA!* 💈')).toBe(true)
    expect(confirm.trimEnd().endsWith('¡Te esperamos! ✨')).toBe(true)
    for (const field of [
      'cliente',
      'negocio',
      'fecha',
      'hora',
      'servicio',
      'barbero',
      'duracion',
      'precio',
      'direccion',
      'telefono_negocio'
    ]) {
      expect(confirm).toContain(`{${field}}`)
    }
    expect(confirm).toContain('\n')
    expect(confirm).toContain('*')
  })

  it('recordatorio usa la cabecera, los campos y el cierre exactos', () => {
    expect(reminder.startsWith('⏰ *RECORDATORIO DE CITA* ⏰')).toBe(true)
    expect(reminder.trimEnd().endsWith('¡Te esperamos! 💈✨')).toBe(true)
    for (const field of ['cliente', 'negocio', 'hora', 'servicio', 'barbero', 'direccion']) {
      expect(reminder).toContain(`{${field}}`)
    }
    expect(reminder).not.toContain('{fecha}')
    expect(reminder).not.toContain('{precio}')
  })

  it('conserva emojis UTF-8, acentos, negritas y saltos de línea', () => {
    for (const template of [confirm, reminder]) {
      expect(template).not.toMatch(/[\uFFFD?]/)
      expect(template).not.toContain('□')
      expect(template.split('\n').length).toBeGreaterThan(5)
    }
    expect(confirm).toContain('💈')
    expect(reminder).toContain('⏰')

    const message = renderTemplate(confirm, {
      cliente: 'José María Muñoz González',
      negocio: 'Barbería El Estilo',
      fecha: '2026-12-20',
      hora: '10:30',
      servicio: 'Corte y barba',
      barbero: 'María',
      duracion: '45 min',
      precio: '$250.00',
      direccion: 'Calle Ángel Flores 123',
      telefono_negocio: '981 234 5678'
    })
    expect(message).toContain('José María Muñoz González')
    expect(message).toContain('Calle Ángel Flores 123')
    expect(message).toContain('*¡CITA CONFIRMADA!*')
    expect(message).not.toContain('{cliente}')
    expect(message).not.toContain('{direccion}')
  })

  it('genera el enlace con un solo encodeURIComponent y sin duplicar el país', () => {
    const message = renderTemplate(confirm, {
      cliente: 'José',
      negocio: 'Barber Pro',
      fecha: '2026-12-20',
      hora: '09:00',
      servicio: 'Corte',
      barbero: 'María',
      duracion: '30 min',
      precio: '$150.00',
      direccion: 'Calle González 1',
      telefono_negocio: '9812345678'
    })
    const url = generarEnlaceWhatsApp(normalizePhone('981 234 5678'), message)
    expect(url).toBe(`https://wa.me/529812345678?text=${encodeURIComponent(message)}`)
    expect(url).not.toContain('%25')
    expect(decodeURIComponent(url.split('?text=')[1])).toBe(message)
    expect(generarEnlaceWhatsApp(normalizePhone('52 9812345678'), 'Hola').split('?')[0]).toBe(
      'https://wa.me/529812345678'
    )
  })
})
