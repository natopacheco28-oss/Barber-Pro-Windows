/**
 * Prueba REAL del envío RAW a una impresora Windows (winspool vía koffi).
 * Usa la impresora configurada/predeterminada: sólo verifica que las llamadas
 * nativas devuelven éxito y escriben los bytes, sin depurar el papel.
 */
import { describe, expect, it } from 'vitest'
import { resolvePrinter, listPrinters, printRawWindows } from '../src/main/printing/printer'
import { devmodePaperWidth } from '../src/main/printing/printer'

describe('impresión RAW real (winspool.drv)', () => {
  it('enumera impresoras del sistema', () => {
    const printers = listPrinters(true)
    expect(Array.isArray(printers)).toBe(true)
    for (const printer of printers) {
      expect(typeof printer.name).toBe('string')
      expect(printer.name.length).toBeGreaterThan(0)
    }
  })

  it('resuelve la impresora configurada sin abrir ventanas', () => {
    const [name, format] = resolvePrinter('')
    if (!name) return // sin impresoras instaladas: nada que probar
    expect(name.length).toBeGreaterThan(0)
    expect(['', '58mm', '80mm']).toContain(format)
  })

  it('lee el ancho del DEVMODE (0 si el controlador no lo expone)', () => {
    const [name] = resolvePrinter('')
    if (!name) return
    const width = devmodePaperWidth(name)
    expect(Number.isFinite(width)).toBe(true)
    expect(width).toBeGreaterThanOrEqual(0)
  })

  it('envía un ticket mínimo por la ruta real (winspool + ESC/POS)', () => {
    const [printer] = resolvePrinter('')
    expect(printer).toBeTruthy()
    const data = Uint8Array.from([
      0x1b, 0x40, 0x48, 0x6f, 0x6c, 0x61, 0x2c, 0x20, 0x70, 0x72, 0x75, 0x65, 0x62,
      0x61, 0x20, 0x64, 0x65, 0x20, 0x69, 0x6d, 0x70, 0x72, 0x65, 0x73, 0x69, 0x6f,
      0x6e, 0x2e, 0x0a, 0x0a, 0x1d, 0x56, 0x42, 0x00
    ])
    expect(() => printRawWindows(printer, data)).not.toThrow()
  })
})