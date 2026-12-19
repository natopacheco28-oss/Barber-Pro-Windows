/**
 * Comandos ESC/POS para impresoras térmicas (58 mm y 80 mm).
 * Réplica de app/printing/escpos.py
 *
 *     ESC @   → inicializa la impresora
 *     ESC E n → negrita
 *     GS v 0  → imprime imagen rasterizada en blanco y negro
 *     ESC p   → pulso del cajón monetario
 *     GS V    → corte de papel (66 = parcial, 0 = completo)
 */
import { LOGO_PX } from '@shared/constants'
import { encodeCp437 } from './cp437'
import { rasterLogo } from './raster'

const ESC = 0x1b
const GS = 0x1d

export class EscposBuilder {
  private buffer: number[] = []

  /** ESC @ — inicializa la impresora (márgenes y estilo por defecto). */
  reset(): this {
    this.buffer.push(ESC, 0x40)
    return this
  }

  alignCenter(): this {
    this.buffer.push(ESC, 0x61, 0x01)
    return this
  }

  alignLeft(): this {
    this.buffer.push(ESC, 0x61, 0x00)
    return this
  }

  bold(on = true): this {
    this.buffer.push(ESC, 0x45, on ? 0x01 : 0x00)
    return this
  }

  feed(lines = 1): this {
    for (let i = 0; i < Math.max(lines, 0); i += 1) this.buffer.push(0x0a)
    return this
  }

  /** Añade una línea de texto (codificada CP437 para acentos). */
  text(line = ''): this {
    this.buffer.push(...encodeCp437(line), 0x0a)
    return this
  }

  raw(data: Uint8Array): this {
    this.buffer.push(...data)
    return this
  }

  /** ESC p — abre el cajón monetario (pin 2, pulso de 100 ms). */
  drawer(): this {
    this.buffer.push(ESC, 0x70, 0x00, 0x19, 0xfa)
    return this
  }

  /** GS V — corte de papel (parcial por defecto, más seguro). */
  cut(partial = true): this {
    if (partial) this.buffer.push(GS, 0x56, 0x42, 0x00)
    else this.buffer.push(GS, 0x56, 0x00)
    return this
  }

  toBytes(): Uint8Array {
    return new Uint8Array(this.buffer)
  }
}

/** Construye el flujo ESC/POS final del ticket (con logo y periféricos). */
export function buildEscpos(
  ticketText: string,
  options: {
    logoPath?: string | null
    widthChars?: number
    showLogo?: boolean
    autoCut?: boolean
    openDrawer?: boolean
  } = {}
): Uint8Array {
  const {
    logoPath = null,
    widthChars = 48,
    showLogo = true,
    autoCut = true,
    openDrawer = false
  } = options

  const builder = new EscposBuilder()
  builder.reset()

  // Logo PEQUEÑO y centrado, tamaño contenido por formato.
  if (showLogo && logoPath) {
    try {
      const logoPx = LOGO_PX[widthChars] ?? 148
      builder.alignCenter()
      builder.raw(rasterLogo(logoPath, logoPx))
      builder.alignLeft()
    } catch {
      // Un logo problemático nunca debe impedir imprimir el ticket
      builder.alignLeft()
    }
  }
  for (const line of ticketText.split(/\r?\n/)) {
    builder.text(line)
  }

  builder.feed(3)
  if (openDrawer) builder.drawer()
  if (autoCut) builder.cut(true)

  return builder.toBytes()
}