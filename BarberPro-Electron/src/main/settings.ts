/**
 * Configuración de Barber Pro (JSON portable) — réplica de app/core/settings.py.
 *
 * Guarda datos del negocio, ticket, fidelidad, notificaciones, WhatsApp y
 * rutas en data/config.json. Los valores nuevos se fusionan con los
 * predeterminados al cargar.
 */
import fs from 'node:fs'
import path from 'node:path'
import { DEFAULT_SETTINGS } from '@shared/constants'

type Dict = Record<string, unknown>

function isDict(value: unknown): value is Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function deepCopy<T>(value: T): T {
  return structuredClone(value)
}

function deepMerge(base: Dict, extra: Dict): Dict {
  const result = deepCopy(base)
  for (const [key, value] of Object.entries(extra ?? {})) {
    if (key in result && isDict(result[key]) && isDict(value)) {
      result[key] = deepMerge(result[key] as Dict, value)
    } else {
      result[key] = value
    }
  }
  return result
}

export class Settings {
  readonly path: string
  private data: Dict

  constructor(filePath: string) {
    this.path = filePath
    this.data = deepCopy(DEFAULT_SETTINGS as unknown as Dict)
    this.load()
  }

  load(): void {
    if (fs.existsSync(this.path)) {
      try {
        const stored = JSON.parse(fs.readFileSync(this.path, 'utf-8')) as unknown
        if (isDict(stored)) {
          this.data = deepMerge(deepCopy(DEFAULT_SETTINGS as unknown as Dict), stored)
          return
        }
      } catch {
        // Archivo dañado: se conservan los valores por defecto
      }
    }
    this.data = deepCopy(DEFAULT_SETTINGS as unknown as Dict)
  }

  save(): void {
    fs.mkdirSync(path.dirname(this.path), { recursive: true })
    const tmp = this.path.replace(/\.json$/i, '') + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf-8')
    fs.renameSync(tmp, this.path)
  }

  /** Acceso con claves punteadas: `ticket.footer`. */
  get<T = unknown>(key: string, fallback?: T): T {
    let node: unknown = this.data
    for (const part of key.split('.')) {
      if (!isDict(node) || !(part in node)) return fallback as T
      node = node[part]
    }
    return node as T
  }

  set(key: string, value: unknown, save = true): void {
    const parts = key.split('.')
    let node: Dict = this.data
    for (const part of parts.slice(0, -1)) {
      if (!isDict(node[part])) node[part] = {}
      node = node[part] as Dict
    }
    node[parts[parts.length - 1]] = value
    if (save) this.save()
  }

  update(values: Dict): void {
    for (const [key, value] of Object.entries(values)) {
      this.set(key, value, false)
    }
    this.save()
  }

  asDict(): Dict {
    return deepCopy(this.data)
  }

  resetToDefaults(): void {
    this.data = deepCopy(DEFAULT_SETTINGS as unknown as Dict)
    this.save()
  }
}