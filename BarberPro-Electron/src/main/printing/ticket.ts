/**
 * Constructor del texto del ticket térmico (58/80 mm).
 * Réplica de app/printing/ticket_builder.py
 *
 * Genera texto alineado por caracteres; el mismo texto se usa para la vista
 * previa en pantalla y para la impresión ESC/POS.
 */
import type { Settings } from '../settings'

const SEP_MAIN = '='
const SEP_THIN = '-'

/** $1,500.00 — coma de miles y 2 decimales, como f"{v:,.2f}". */
export function money(value: number, currency = '$'): string {
  const amount = Number.isFinite(value) ? value : 0
  const fixed = Math.abs(amount).toFixed(2)
  const [intPart, decPart] = fixed.split('.')
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${currency}${amount < 0 ? '-' : ''}${withCommas}.${decPart}`
}

function center(text: string, width: number): string {
  const trimmed = text.trim()
  if (trimmed.length === 0) return ''
  if (trimmed.length >= width) return trimmed.slice(0, width)
  return ' '.repeat(Math.floor((width - trimmed.length) / 2)) + trimmed
}

/** Python: str.center(width) */
function pyCenter(text: string, width: number): string {
  const stripped = text.trim()
  if (stripped.length >= width) return stripped
  const left = Math.floor((width - stripped.length) / 2)
  const right = width - stripped.length - left
  return ' '.repeat(left) + stripped + ' '.repeat(right)
}

function splitLr(left: string, right: string, width: number): string {
  const l = left.trim()
  const r = right.trim()
  const space = width - r.length
  if (space <= 0 || l.length > space - 1) {
    return `${l} ${r}`.replace(/\s+$/, '')
  }
  return l + ' '.repeat(space - l.length) + r
}

/** Envoltura por palabras (equivalente a textwrap.wrap con los flags por defecto). */
export function wrapText(text: string, width: number): string[] {
  const trimmed = String(text ?? '').trim()
  if (!trimmed) return []
  if (width <= 0) return []
  // Chunks: separa por espacios y por guiones (break_on_hyphens)
  const chunks: string[] = []
  for (const word of trimmed.split(/\s+/)) {
    const pieces = word.split(/(?<=-)/).filter((piece) => piece.length > 0)
    chunkPush(chunks, pieces.length ? pieces : [word])
  }
  const lines: string[] = []
  let current = ''
  for (let chunk of chunks) {
    while (chunk.length > width) {
      if (current) {
        lines.push(current)
        current = ''
      }
      lines.push(chunk.slice(0, width))
      chunk = chunk.slice(width)
    }
    if (current.length + (current ? 1 : 0) + chunk.length <= width) {
      current = current ? `${current} ${chunk}` : chunk
    } else {
      if (current) lines.push(current)
      current = chunk
    }
  }
  if (current) lines.push(current)
  return lines
}

function chunkPush(target: string[], pieces: string[]): void {
  // Los trozos conservan el guión final (textwrap break_on_hyphens)
  for (const piece of pieces) {
    if (piece.length > 0) target.push(piece)
  }
}

function stripEnd(text: string): string {
  return text.replace(/\s+$/, '')
}

function qtyText(quantity: number): string {
  // f"{qty:.2f}".rstrip("0").rstrip(".")
  const fixed = quantity.toFixed(2)
  const trimmed = fixed.replace(/0+$/, '').replace(/\.$/, '')
  return trimmed
}

export interface TicketSale {
  folio?: number
  created_at?: string
  barber_name?: string | null
  client_name?: string | null
  items?: Array<{
    service_name?: string
    quantity?: number
    unit_price?: number
    line_total?: number
  }>
  subtotal?: number
  discount?: number
  total?: number
  payment_method?: string
  paid?: number
  change_due?: number
  points_earned?: number
  points_balance?: number | null
}

/** Texto completo del ticket de una venta. */
export function buildSaleTicketText(
  sale: TicketSale,
  settings: Settings,
  width?: number
): string {
  const chars = width ?? settings.get<number>('ticket.width_chars', 48)
  const currency = settings.get<string>('ticket.currency', '$')
  const business = settings.get<string>('business.name', 'Barber Pro')
  const address = settings.get<string>('business.address', '')
  const phone = settings.get<string>('business.phone', '')
  const footer = settings.get<string>('ticket.footer', '')
  const headerNote = settings.get<string>('ticket.header_note', '')

  const lines: string[] = []

  // Encabezado del negocio
  for (const line of wrapText(String(business).toUpperCase(), chars)) {
    lines.push(center(line, chars))
  }
  if (address) {
    for (const line of wrapText(String(address), chars)) {
      lines.push(center(line, chars))
    }
  }
  if (phone) {
    lines.push(center(`Tel: ${phone}`, chars))
  }
  if (headerNote) {
    for (const line of wrapText(String(headerNote), chars)) {
      lines.push(center(line, chars))
    }
  }

  lines.push(SEP_MAIN.repeat(chars))

  // Datos de la venta
  const folio = Number(sale.folio ?? 0)
  lines.push(splitLr(`Ticket #${String(folio).padStart(6, '0')}`, '', chars))
  lines.push(`Fecha: ${sale.created_at ?? ''}`)
  if (sale.barber_name) lines.push(`Barbero: ${sale.barber_name}`)
  if (sale.client_name) lines.push(`Cliente: ${sale.client_name}`)

  lines.push(SEP_THIN.repeat(chars))

  // Partidas
  for (const item of sale.items ?? []) {
    const qty = Number(item.quantity ?? 1)
    const name = String(item.service_name ?? '')
    const amount = money(Number(item.line_total ?? 0), currency)
    lines.push(splitLr(`${qtyText(qty)} x ${name}`, amount, chars))
  }

  lines.push(SEP_THIN.repeat(chars))

  const subtotal = Number(sale.subtotal ?? 0)
  const discount = Number(sale.discount ?? 0)
  const total = Number(sale.total ?? 0)
  lines.push(splitLr('Subtotal', money(subtotal, currency), chars))
  if (discount > 0) {
    lines.push(splitLr('Descuento', `-${money(discount, currency)}`, chars))
  }
  lines.push(splitLr('TOTAL', money(total, currency), chars))

  const method = String(sale.payment_method ?? 'cash')
  const methodLabel =
    method === 'card' ? 'Tarjeta' : method === 'transfer' ? 'Transferencia' : 'Efectivo'
  lines.push(
    splitLr(`Pago (${methodLabel})`, money(Number(sale.paid ?? total), currency), chars)
  )
  if (method === 'cash') {
    lines.push(splitLr('Cambio', money(Number(sale.change_due ?? 0), currency), chars))
  }

  const points = Math.trunc(Number(sale.points_earned ?? 0))
  const balance = sale.points_balance
  if (points || (balance !== undefined && balance !== null)) {
    lines.push(SEP_THIN.repeat(chars))
    if (points) lines.push(splitLr('Puntos ganados', `+${points}`, chars))
    if (balance !== undefined && balance !== null) {
      lines.push(splitLr('Balance de puntos', `${Math.trunc(Number(balance))} pts`, chars))
    }
  }

  lines.push(SEP_MAIN.repeat(chars))

  if (footer) {
    for (const line of wrapText(String(footer), chars)) {
      lines.push(center(line, chars))
    }
  }
  if (sale.barber_name) {
    for (const line of wrapText(`Atendido por ${sale.barber_name}`, chars)) {
      lines.push(center(line, chars))
    }
  }

  return realignTicketText(lines.join('\n'), chars)
}

/** Ticket de prueba con datos de demostración. */
export function buildTestTicketText(settings: Settings, width?: number): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  const now = new Date()
  const sale: TicketSale = {
    folio: 1,
    created_at:
      `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ` +
      `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    barber_name: 'Barbero de prueba',
    client_name: 'Cliente de prueba',
    items: [
      { service_name: 'Corte clásico', quantity: 1, unit_price: 150.0, line_total: 150.0 },
      { service_name: 'Barba', quantity: 1, unit_price: 100.0, line_total: 100.0 }
    ],
    subtotal: 250.0,
    discount: 0.0,
    total: 250.0,
    payment_method: 'cash',
    paid: 300.0,
    change_due: 50.0,
    points_earned: 2,
    points_balance: 25
  }
  return buildSaleTicketText(sale, settings, width)
}

// ---------------------------------------------------------------------------
// Realineación anti-"escalera"
// ---------------------------------------------------------------------------

const SEP_RE = /^[=\-]{3,}$/
const LR_RE = /^(.*?\S)(\s{2,})(\S.*)$/
const LR_MONEY_RE = /^(.*?\S)\s+([$€£]?[\d][\d.,]*%?)$/
const AMOUNT_RE = /^[$€£]?[\d][\d.,]*%?$/

/** Reajusta un ticket formateado por caracteres a otro ancho de papel. */
export function realignTicketText(text: string, width: number): string {
  const out: string[] = []
  for (const rawLine of text.split(/\r?\n/)) {
    const raw = rawLine.replace(/\s+$/, '')
    const stripped = raw.trim()
    if (!stripped) {
      out.push('')
      continue
    }
    const leading = raw.length - raw.replace(/^\s+/, '').length
    if (SEP_RE.test(stripped)) {
      out.push(stripped[0].repeat(width))
      continue
    }
    if (stripped.length <= width) {
      if (raw.length <= width) {
        out.push(raw) // cabe tal cual
      } else if (leading >= 4) {
        out.push(pyCenter(stripped, width).replace(/\s+$/, ''))
      } else {
        // Cabe sin la sangría original: conservar sangría y envolver
        const wrapped = wrapText(stripped, width - leading)
        const first = wrapped.length ? wrapped : ['']
        out.push(' '.repeat(leading) + first[0])
        out.push(...first.slice(1).map((part) => `  ${part}`))
      }
      continue
    }
    const match = stripped.match(LR_RE)
    let target: [string, string] | null = null
    if (match) {
      const left = match[1].replace(/\s+$/, '')
      const right = match[3]
      const gap = width - left.length - right.length
      if (gap >= 1) {
        out.push(`${left}${' '.repeat(gap)}${right}`)
        continue
      }
      if (AMOUNT_RE.test(right) && right.length <= width) {
        target = [left, right]
      }
    } else {
      const moneyMatch = stripped.match(LR_MONEY_RE)
      if (moneyMatch && AMOUNT_RE.test(moneyMatch[2]) && moneyMatch[2].length <= width) {
        target = [moneyMatch[1].replace(/\s+$/, ''), moneyMatch[2]]
      }
    }
    if (target) {
      const [left, right] = target
      if (left.length <= width) {
        out.push(left)
      } else {
        out.push(...wrapText(left, width - 2).map((part) => `  ${part}`))
      }
      out.push(right.padStart(width))
      continue
    }
    // Párrafo largo: envolver con sangría en la continuación
    const wrapped = wrapText(stripped, width - 2)
    const first = wrapped.length ? wrapped : ['']
    out.push(first[0])
    out.push(...first.slice(1).map((part) => `  ${part}`))
  }
  return out.join('\n')
}

/** Ancho en caracteres para el que fue formateado el ticket. */
export function ticketSourceWidth(text: string): number {
  let max = 0
  for (const line of text.split(/\r?\n/)) {
    const length = line.replace(/\s+$/, '').length
    if (length > max) max = length
  }
  return max
}

export { stripEnd }