/**
 * Verificación de paridad byte a byte con la implementación Python original.
 * Las referencias se generaron con verify/refgen.py (app Python real).
 * La fecha/hora del ticket de prueba se enmascara: el resto debe ser IDÉNTICO.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { Settings } from '../src/main/settings'
import { buildEscpos } from '../src/main/printing/escpos'
import { buildTestTicketText, realignTicketText, money, ticketSourceWidth } from '../src/main/printing/ticket'

const OUT = path.resolve(__dirname, 'out')

function settingsForTest(): Settings {
  // data/config.json del repo Python tiene exactamente los valores por defecto,
  // así que un archivo inexistente reproduce la misma configuración.
  return new Settings(path.join(OUT, 'no-such-settings.json'))
}

/** Enmascara la fecha/hora del ticket de prueba para comparar. */
function maskDate(text: string): string {
  return text.replace(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g, 'FECHA')
}

describe('ticket de prueba — paridad byte a byte con Python', () => {
  it('genera el mismo texto de ticket (32 y 48 columnas)', () => {
    const settings = settingsForTest()
    for (const width of [32, 48]) {
      const expected = maskDate(
        readFileSync(path.join(OUT, `ticket_test_${width}.txt`), 'utf-8').replace(/\r\n/g, '\n')
      )
      const actual = maskDate(buildTestTicketText(settings, width))
      expect(actual).toBe(expected)
    }
  })

  it('genera los mismos bytes ESC/POS sin logo', () => {
    const settings = settingsForTest()
    for (const width of [32, 48]) {
      const text = buildTestTicketText(settings, width)
      const expected = maskDate(
        readFileSync(path.join(OUT, `escpos_test_nologo_${width}.bin`)).toString('latin1')
      )
      const actual = maskDate(Buffer.from(buildEscpos(text, { widthChars: width, showLogo: false })).toString('latin1'))
      expect(actual).toBe(expected)
      expect(actual.length).toBe(expected.length)
    }
  })
})

describe('utilidades del ticket', () => {
  it('money formatea como Python', () => {
    expect(money(1500)).toBe('$1,500.00')
    expect(money(0)).toBe('$0.00')
    expect(money(1234567.891)).toBe('$1,234,567.89')
    expect(money(-50.5)).toBe('$-50.50')
  })

  it('ticketSourceWidth calcula el ancho máximo', () => {
    expect(ticketSourceWidth('abc\nabcdef\nab')).toBe(6)
    expect(ticketSourceWidth('')).toBe(0)
  })

  it('realign es idempotente al ancho propio', () => {
    const settings = settingsForTest()
    const text = buildTestTicketText(settings, 48)
    expect(realignTicketText(text, 48)).toBe(text)
  })
})