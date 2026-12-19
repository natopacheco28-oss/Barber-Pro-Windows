/** Formateadores y catálogos compartidos de la UI. */

export const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre'
]

export const MONTHS_SHORT_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic'
]

export const WEEKDAYS_ES = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado'
]

/** $1,500.00 — como Theme.money de la app original. */
export function money(value: number | null | undefined): string {
  const amount = Number(value ?? 0)
  const fixed = Math.abs(amount).toFixed(2)
  const [intPart, decPart] = fixed.split('.')
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `$${amount < 0 ? '-' : ''}${withCommas}.${decPart}`
}

/** YYYY-MM-DD en hora local. */
export function isoDate(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** YYYY-MM-DD HH:MM en hora local. */
export function isoDateTime(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${isoDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Parsea 'YYYY-MM-DD HH:MM' a Date local. */
export function parseLocal(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(value)
  if (!match) return new Date(value)
  return new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4] ?? '0'),
    Number(match[5] ?? '0')
  )
}

/** Hora HH:MM de un starts_at. */
export function timeOf(startsAt: string): string {
  return String(startsAt ?? '').slice(11, 16)
}

/** Fecha y hora "YYYY-MM-DD HH:MM". */
export function dateTimeOf(value: string): string {
  return String(value ?? '').slice(0, 16).replace('T', ' ')
}

/** mm-dd HH:MM (historial de ventas). */
export function shortDateTime(value: string): string {
  return String(value ?? '').slice(5, 16).replace('T', ' ')
}

/** "lunes 14 de diciembre, 2026" */
export function longDateEs(date: Date): string {
  return (
    `${WEEKDAYS_ES[date.getDay()]} ${date.getDate()} de ` +
    `${MONTHS_ES[date.getMonth()].toLowerCase()}, ${date.getFullYear()}`
  )
}

/** "Diciembre 2026" */
export function monthLabelEs(year: number, month: number): string {
  return `${MONTHS_ES[month - 1]} ${year}`
}

/** mm-dd de un day ISO (gráfica de reportes). */
export function shortDay(day: string): string {
  return String(day ?? '').slice(5)
}

/** Solo dígitos y un separador decimal. */
export function numeric(text: string): string {
  return text.replace(/[^0-9.]/g, '')
}

export function digitsOnly(text: string): string {
  return text.replace(/\D/g, '')
}

// --- Horarios en formato 12 h / 24 h --------------------------------------

/** Convierte 'HH:MM' a texto de 12 h: '09:00 → 9:00 a. m.'. */
export function to12h(time: string): string {
  const [hourText, minuteText] = String(time ?? '').split(':')
  const hour = Number(hourText)
  const minutes = Number(minuteText)
  if (!Number.isFinite(hour) || !Number.isFinite(minutes)) return ''
  const suffix = hour < 12 ? 'a. m.' : 'p. m.'
  const hour12 = hour % 12 === 0 ? 12 : hour % 12
  return `${hour12}:${String(minutes).padStart(2, '0')} ${suffix}`
}

/** Hora para mostrar según el formato configurado ('12' o '24'). */
export function formatHour(time: string, timeFormat = '12'): string {
  const value = String(time ?? '').slice(0, 5)
  if (!value) return ''
  if (String(timeFormat) === '24') return value
  return to12h(value)
}

/** Acepta '9:00 am', '09:00' o '21:30' y devuelve siempre 'HH:MM' (24 h). */
export function parseHourInput(text: string): string {
  const raw = String(text ?? '').trim().toLowerCase()
  if (!raw) return ''
  const match = /^(\d{1,2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?|am|pm)?$/.exec(raw)
  if (!match) return ''
  let hour = Number(match[1])
  const minutes = Number(match[2] ?? '0')
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) return ''
  if (!Number.isFinite(minutes) || minutes < 0 || minutes > 59) return ''
  const meridiem = match[3]
  if (meridiem) {
    if (hour < 1 || hour > 12) return ''
    if (meridiem.startsWith('p') && hour !== 12) hour += 12
    if (meridiem.startsWith('a') && hour === 12) hour = 0
  }
  return `${String(hour).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}