/**
 * Credenciales recordadas para el login (comodidad local).
 *
 * Se guardan en data/remembered.json junto al ejecutable. Es una función de
 * comodidad para el equipo que usa la aplicación a diario: quien tenga acceso
 * a la carpeta puede leer el archivo, igual que con cualquier configuración
 * local. La aplicación sigue protegida por el login con hash PBKDF2 y por el
 * vínculo con el equipo (HWID).
 */
import fs from 'node:fs'
import path from 'node:path'
import { configFile } from './paths'

interface RememberedCredentials {
  user: string
  password: string
}

function rememberedFile(): string {
  return path.join(path.dirname(configFile()), 'remembered.json')
}

/** Credenciales recordadas, o null si no hay ninguna guardada. */
export function readRemembered(): RememberedCredentials | null {
  try {
    const file = rememberedFile()
    if (!fs.existsSync(file)) return null
    const data = JSON.parse(fs.readFileSync(file, 'utf-8')) as unknown
    if (typeof data === 'object' && data !== null) {
      const record = data as Record<string, unknown>
      const user = typeof record.user === 'string' ? record.user : ''
      const password = typeof record.password === 'string' ? record.password : ''
      if (user) return { user, password }
    }
    return null
  } catch {
    return null
  }
}

/** Guarda (o borra, si se pasan cadenas vacías) las credenciales recordadas. */
export function writeRemembered(user: string, password: string): void {
  const file = rememberedFile()
  fs.mkdirSync(path.dirname(file), { recursive: true })
  if (!user) {
    try {
      fs.unlinkSync(file)
    } catch {
      /* silencioso */
    }
    return
  }
  const tmp = `${file}.tmp`
  fs.writeFileSync(tmp, JSON.stringify({ user, password }, null, 2), 'utf-8')
  fs.renameSync(tmp, file)
}