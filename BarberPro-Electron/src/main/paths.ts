/**
 * Rutas portables de Barber Pro (réplica de app/core/paths.py).
 *
 * Toda la información (base de datos, configuración, imágenes, respaldos y
 * registros) vive en carpetas junto al ejecutable, nunca en el perfil del
 * usuario:
 *
 *   BarberPro/
 *   ├── BarberPro.exe
 *   ├── resources/          (logo, icono — assets empaquetados)
 *   ├── data/               (barber_pro.db, config.json, security.json, imgs/, logs/)
 *   └── backups/            (respaldos automáticos y manuales)
 *
 * En pruebas (Node puro, sin Electron) se usa BARBER_BASE_DIR como carpeta base.
 */
import path from 'node:path'
import fs from 'node:fs'

interface ElectronAppLike {
  isPackaged: boolean
  getAppPath: () => string
  getPath: (name: string) => string
}

let electronApp: ElectronAppLike | null | undefined

function getApp(): ElectronAppLike | null {
  if (electronApp !== undefined) return electronApp
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const electron = require('electron') as { app?: ElectronAppLike }
    electronApp = electron.app ?? null
  } catch {
    electronApp = null
  }
  return electronApp
}

/** Carpeta base del programa (carpeta del .exe o raíz del proyecto en desarrollo). */
export function appBaseDir(): string {
  const app = getApp()
  if (app && app.isPackaged) {
    return path.dirname(app.getPath('exe'))
  }
  const forced = process.env.BARBER_BASE_DIR?.trim()
  if (forced) return path.resolve(forced)
  return app ? app.getAppPath() : process.cwd()
}

/** Carpeta de recursos empaquetados (logo, icono). */
export function resourcesDir(): string {
  if (appIsPackaged()) {
    return process.resourcesPath ?? process.cwd()
  }
  return path.join(appBaseDir(), 'resources')
}

function appIsPackaged(): boolean {
  const app = getApp()
  return Boolean(app?.isPackaged)
}

export function logoAssetPath(): string {
  return path.join(resourcesDir(), 'logo.png')
}

export function iconAssetPath(): string {
  return path.join(resourcesDir(), 'icon.ico')
}

export function dataDir(): string {
  return path.join(appBaseDir(), 'data')
}

export function imagesDir(): string {
  return path.join(dataDir(), 'imgs')
}

export function logsDir(): string {
  return path.join(dataDir(), 'logs')
}

export function backupsDefaultDir(): string {
  return path.join(appBaseDir(), 'backups')
}

export function databasePath(): string {
  return path.join(dataDir(), 'barber_pro.db')
}

export function configFile(): string {
  return path.join(dataDir(), 'config.json')
}

export function securityFile(): string {
  return path.join(dataDir(), 'security.json')
}

export function ensureDirectories(): void {
  for (const dir of [dataDir(), imagesDir(), logsDir(), backupsDefaultDir()]) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

/** Comprueba que la carpeta base admite escritura (programa portable). */
export function isBaseDirWritable(): boolean {
  const probe = path.join(appBaseDir(), '.write_test')
  try {
    fs.writeFileSync(probe, 'ok', 'utf-8')
    fs.unlinkSync(probe)
    return true
  } catch {
    return false
  }
}

/** Resuelve una ruta guardada en configuración (relativa a la base). */
export function resolvePortable(stored?: string | null): string {
  if (!stored) return ''
  if (path.isAbsolute(stored)) return stored
  return path.join(appBaseDir(), stored)
}

/** Convierte una ruta absoluta a relativa a la base si es posible. */
export function portablePath(absolute: string): string {
  try {
    return path.relative(appBaseDir(), path.resolve(absolute))
  } catch {
    return absolute
  }
}