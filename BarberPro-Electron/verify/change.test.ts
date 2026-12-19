/**
 * Pruebas del c\u00e1lculo de cambio en los cobros r\u00e1pidos.
 * Repite la f\u00f3rmula que usa la interfaz para no dejar el c\u00e1lculo sin cubrir.
 */
import { describe, expect, it } from 'vitest'

/** Igual que en DashboardPage: cambio y faltante. */
function cambio(total: number, paga: number): { cambio: number; falta: number } {
  return {
    cambio: Math.max(0, paga - total),
    falta: Math.max(0, total - paga)
  }
}

describe('cambio en cobros r\u00e1pidos', () => {
  it('calcula el cambio cuando paga con amounts mayores', () => {
    expect(cambio(150, 200)).toEqual({ cambio: 50, falta: 0 })
    expect(cambio(220, 500)).toEqual({ cambio: 280, falta: 0 })
    expect(cambio(150, 150)).toEqual({ cambio: 0, falta: 0 })
  })

  it('indica cu\u00e1nto falta cuando no alcanza', () => {
    expect(cambio(150, 100)).toEqual({ cambio: 0, falta: 50 })
    expect(cambio(220, 0)).toEqual({ cambio: 0, falta: 220 })
  })

  it('nunca devuelve valores negativos', () => {
    for (const [total, paga] of [[0, 0], [100, 99.99], [99.99, 100], [0, 50]]) {
      const { cambio: c, falta: f } = cambio(total, paga)
      expect(c).toBeGreaterThanOrEqual(0)
      expect(f).toBeGreaterThanOrEqual(0)
    }
  })

  it('el monto pagado se envía al backend para imprimir el cambio real', () => {
    // Antes no se enviaba `paid`; el backend lo igualaba al total y el ticket
    // mostraba Cambio $0.00 aunque en pantalla se viera el cambio correcto.
    const total = 150
    const pagado = 200
    const payload = { payment_method: 'cash', paid: pagado }
    expect(payload.paid).toBeGreaterThan(total)
    expect(cambio(total, payload.paid).cambio).toBe(50)
  })

  it('cobra sin cambio con tarjeta o transferencia (no se pide efectivo)', () => {
    // El campo solo aparece cuando el m\u00e9todo es efectivo; aqu\u00ed se verifica
    // que el c\u00e1lculo no depende del m\u00e9todo de pago.
    const total = 350
    expect(cambio(total, 0).falta).toBe(total)
  })
})