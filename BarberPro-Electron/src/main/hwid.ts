/**
 * Huella de hardware (HWID) — réplica de app/core/hwid.py.
 *
 * Usa el MachineGuid de Windows (HKLM\SOFTWARE\Microsoft\Cryptography), un
 * identificador estable. Como respaldo se combinan nombre de máquina y MAC.
 */
import { execFileSync } from 'node:child_process'
import crypto from 'node:crypto'
import os from 'node:os'
import { readMachineGuid } from './printing/win32'

const APP_SALT = 'BarberPro|HWID|v1'

function machineGuid(): string {
  if (process.platform !== 'win32') return ''
  // Vía nativa (registro): sin lanzar procesos externos.
  try {
    const native = readMachineGuid()
    if (native) return native
  } catch {
    /* continúa con el respaldo */
  }
  // Respaldo: consulta al registro con reg.exe (ventana oculta).
  try {
    const out = execFileSync(
      `${process.env.SystemRoot ?? 'C:\\Windows'}\\System32\\reg.exe`,
      ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'],
      { encoding: 'utf-8', windowsHide: true, timeout: 5000 }
    )
    for (const line of out.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (trimmed.toLowerCase().startsWith('machineguid')) {
        const parts = trimmed.split(/\s{2,}/)
        const value = parts[parts.length - 1]?.trim()
        if (value) return value.toLowerCase()
      }
    }
    return ''
  } catch {
    return ''
  }
}

function fallbackSource(): string {
  let mac = ''
  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const addr of addresses ?? []) {
      if (!addr.internal && addr.mac && addr.mac !== '00:00:00:00:00:00') {
        mac = addr.mac
        break
      }
    }
    if (mac) break
  }
  return `${os.hostname()}|${mac || String(os.hostname().length)}`
}

/** Devuelve la huella estable del equipo (hex SHA-256). */
export function machineFingerprint(): string {
  const source = machineGuid() || fallbackSource()
  return crypto.createHash('sha256').update(`${APP_SALT}|${source}`, 'utf-8').digest('hex')
}