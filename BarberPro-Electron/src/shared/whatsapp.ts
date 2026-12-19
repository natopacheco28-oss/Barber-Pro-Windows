/**
 * WhatsApp compartido (procesos principal y renderizador).
 *
 * Reúne lo que necesitan AMBOS lados:
 *   - extraer un número de teléfono desde un texto libre (las «notas» de una
 *     cita), que es donde el cliente suele dejar su número;
 *   - normalizar un número a formato internacional;
 *   - construir los enlaces de escritorio (whatsapp://send) y web (wa.me).
 */

/** Números de teléfono tal como se escriben en notas: 10 a 13 dígitos. */
const PHONE_PATTERN = /(?:\+?\d[\d\s().-]{8,}\d)/g

/** Extrae el primer número de teléfono con apariencia válida de un texto. */
export function extractPhoneFromNotes(text: string): string {
  const source = String(text ?? '')
  if (!source) return ''
  const candidates = source.match(PHONE_PATTERN) ?? []
  for (const candidate of candidates) {
    const digits = candidate.replace(/\D/g, '')
    if (digits.length >= 10 && digits.length <= 15) return digits
  }
  return ''
}

/** Normaliza un número a formato internacional (52 por defecto). */
export function normalizePhone(phone: string, defaultCountry = '52'): string {
  let digits = (phone ?? '').replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('00')) digits = digits.slice(2)
  // «0» inicial nacional (0981…) o prefijo 1 de larga distancia: se descartan.
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  const country = (defaultCountry ?? '52').replace(/\D/g, '') || '52'
  if (digits.length === 10) {
    // número nacional → agregar país
    digits = country + digits
  } else if (digits.length === 11 && digits.startsWith('1') && country === '52') {
    digits = '52' + digits.slice(1) // formato antiguo 1xxxxxxxxxx
  } else if ((digits.length === 12 || digits.length === 13) && digits.startsWith(country + country)) {
    digits = digits.slice(country.length) // evitar duplicar el país
  }
  return digits
}

/**
 * Número al que enviar el mensaje:
 *   1) el que el cliente dejó en las notas de la cita,
 *   2) el teléfono registrado del cliente,
 *   3) el que venga en el propio aviso.
 */
export function resolveTargetPhone(
  notes: string | null | undefined,
  clientPhone: string | null | undefined,
  fallback?: string | null
): string {
  const fromNotes = extractPhoneFromNotes(notes ?? '')
  if (fromNotes) return fromNotes
  const fromClient = (clientPhone ?? '').replace(/\D/g, '')
  if (fromClient) return fromClient
  return (fallback ?? '').replace(/\D/g, '')
}

/** Sustituye {variables}; elimina líneas que queden vacías. */
export function renderTemplate(template: string, values: Record<string, string>): string {
  let message = template ?? ''
  for (const [key, value] of Object.entries(values)) {
    message = message.split(`{${key}}`).join(String(value ?? ''))
  }
  const lines = message.split(/\r?\n/).map((line) => line.replace(/\s+$/, ''))
  return lines.filter((line) => line.trim().length > 0).join('\n')
}

/** Enlace a la aplicación de escritorio de WhatsApp (whatsapp://send). */
export function buildDesktopUrl(phone: string, message: string, countryCode = '52'): string {
  const number = normalizePhone(phone, countryCode)
  if (!number) throw new Error('El cliente no tiene un teléfono válido.')
  return `whatsapp://send?phone=${number}&text=${encodeURIComponent(message)}`
}

/**
 * Enlace centralizado de WhatsApp Web. El teléfono se limpia de caracteres no
 * numéricos y el mensaje se codifica exactamente una vez.
 * El prefijo del país se aplica antes, en `normalizePhone`, para no duplicarlo.
 */
export function generarEnlaceWhatsApp(telefono: string, mensaje: string): string {
  const numero = String(telefono ?? '').replace(/\D/g, '')
  const mensajeCodificado = encodeURIComponent(String(mensaje ?? ''))
  return `https://wa.me/${numero}?text=${mensajeCodificado}`
}

/** Enlace a WhatsApp Web (wa.me): funciona con o sin la app instalada. */
export function buildWebUrl(phone: string, message: string, countryCode = '52'): string {
  const number = normalizePhone(phone, countryCode)
  if (!number) throw new Error('El cliente no tiene un teléfono válido.')
  return generarEnlaceWhatsApp(number, message)
}

// --- Horario del negocio --------------------------------------------------

export interface BusinessHours {
  open_time: string
  lunch_out: string
  lunch_in: string
  close_time: string
}

/** Minutos desde medianoche de 'HH:MM' (NaN si no es válido). */
function minutesOf(hour: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(hour ?? '').trim())
  if (!match) return Number.NaN
  const h = Number(match[1])
  const m = Number(match[2])
  if (h > 23 || m > 59) return Number.NaN
  return h * 60 + m
}

/**
 * Aviso sobre el horario del negocio para una hora dada ('HH:MM').
 * Devuelve '' si está dentro del horario y fuera de la hora de comer.
 */
export function scheduleWarning(hour: string, hours: BusinessHours): string {
  const moment = minutesOf(hour)
  if (!Number.isFinite(moment)) return ''
  const open = minutesOf(hours.open_time)
  const lunchOut = minutesOf(hours.lunch_out)
  const lunchIn = minutesOf(hours.lunch_in)
  const close = minutesOf(hours.close_time)
  const same = (a: number, b: number): boolean =>
    Number.isFinite(a) && Number.isFinite(b) && a === b

  if (Number.isFinite(open) && Number.isFinite(close) && close > open) {
    if (moment < open) return 'El horario está antes de la apertura del negocio.'
    if (moment >= close) return 'El horario está después del cierre del negocio.'
  }
  // La hora de comer sólo cuenta si ambas horas están definidas y son distintas.
  if (
    Number.isFinite(lunchOut) &&
    Number.isFinite(lunchIn) &&
    lunchOut < lunchIn &&
    !same(lunchOut, lunchIn)
  ) {
    if (moment >= lunchOut && moment < lunchIn) {
      return 'El horario cae en la hora de comer del negocio.'
    }
  }
  return ''
}