/**
 * Integración con WhatsApp (sin API de pago) — réplica de app/core/whatsapp.py.
 *
 * Prepara el mensaje y abre el chat del cliente:
 *   1) si está instalada la aplicación de escritorio, se abre directamente con
 *      el número (whatsapp://send);
 *   2) si no, se abre WhatsApp Web (https://wa.me/<número>?text=…).
 * En ambos casos el chat se abre con el número que el cliente dejó (notas de la
 * cita o teléfono del cliente). El usuario presiona ENVIAR manualmente.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { log } from './logger'
import { whatsappProtocolRegistered } from './printing/win32'
import {
  buildDesktopUrl,
  buildWebUrl,
  extractPhoneFromNotes,
  normalizePhone,
  renderTemplate,
  resolveTargetPhone
} from '@shared/whatsapp'

export { extractPhoneFromNotes, normalizePhone, renderTemplate, resolveTargetPhone }

/** ¿Existe la aplicación de escritorio de WhatsApp en este equipo? */
export function whatsappDesktopInstalled(): boolean {
  if (process.platform !== 'win32') return false
  const local = process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local')
  const programFiles = process.env.ProgramFiles ?? 'C:\\Program Files'
  const programFilesX86 = process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)'
  const candidates = [
    path.join(local, 'WhatsApp', 'WhatsApp.exe'),
    path.join(programFiles, 'WhatsApp', 'WhatsApp.exe'),
    path.join(programFilesX86, 'WhatsApp', 'WhatsApp.exe')
  ]
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return true
    } catch {
      /* seguir con el resto */
    }
  }
  // Versiones nuevas: %LOCALAPPDATA%\WhatsApp\app-x.y.z\WhatsApp.exe
  // (y también bajo Program Files en algunas instalaciones).
  for (const base of [path.join(local, 'WhatsApp'), path.join(programFiles, 'WhatsApp')]) {
    try {
      if (!fs.existsSync(base)) continue
      const hit = fs
        .readdirSync(base, { withFileTypes: true })
        .some(
          (entry) =>
            /^app[-_]/i.test(entry.name) &&
            entry.isDirectory() &&
            fs.existsSync(path.join(base, entry.name, 'WhatsApp.exe'))
        )
      if (hit) return true
    } catch {
      /* seguir */
    }
  }
  // Instalación desde Microsoft Store (carpeta WindowsApps, nombre versionado).
  const store = path.join(programFiles, 'WindowsApps')
  try {
    if (fs.existsSync(store)) {
      const hit = fs
        .readdirSync(store, { withFileTypes: true })
        .some((entry) => /WhatsAppDesktop/i.test(entry.name))
      if (hit) return true
    }
  } catch {
    /* sin acceso a WindowsApps: se considera no instalada */
  }
  // Última y más fiable comprobación: protocolo whatsapp:// registrado.
  // Cubre instalaciones en rutas no estándar y la app de Microsoft Store.
  return whatsappProtocolRegistered()
}

/**
 * Enlace a abrir: la app de escritorio si existe, si no WhatsApp Web.
 * Lanza error si el número no es válido.
 */
export function whatsappUrl(phone: string, message: string, countryCode = '52'): string {
  const number = normalizePhone(phone, countryCode)
  if (!number) throw new Error('El cliente no tiene un teléfono válido.')
  if (whatsappDesktopInstalled()) {
    log.info(`WhatsApp de escritorio detectado: abriendo chat con +${number}.`)
    return buildDesktopUrl(number, message, countryCode)
  }
  log.info(`Sin WhatsApp de escritorio: abriendo WhatsApp Web con +${number}.`)
  return buildWebUrl(number, message, countryCode)
}

/** Compatibilidad con el backend anterior: enlace web (wa.me). */
export function buildWhatsappUrl(phone: string, message: string, countryCode = '52'): string {
  return buildWebUrl(phone, message, countryCode)
}