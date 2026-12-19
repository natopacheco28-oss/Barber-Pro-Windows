/**
 * Seguridad de Barber Pro — réplica de app/core/security.py.
 *
 * Dos secretos independientes, ambos con PBKDF2-HMAC-SHA256 + sal aleatoria:
 * 1. Credenciales de acceso (login), vinculadas al HWID del equipo.
 * 2. Clave maestra (mantenimiento, Ctrl+P).
 *
 * El formato del hash es idéntico al de Python:
 *   pbkdf2_sha256$iteraciones$salt_b64$digest_b64
 * para que data/security.json existente siga siendo válido.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { machineFingerprint } from './hwid'
import { securityFile } from './paths'
import { defaultUser, defaultPassword } from './secrets'

export const DEFAULT_USER = defaultUser()

/** Contraseña inicial: sólo se reconstruye al usarla, nunca se escribe. */
export function initialPassword(): string {
  return defaultPassword()
}

const ALGORITHM = 'pbkdf2_sha256'
const DEFAULT_ITERATIONS = 200_000
const SALT_BYTES = 16
const KEY_LENGTH = 32

const MAX_FAIL_DELAY = 60_000
const MIN_MASTER_LEN = 4
const MIN_PASSWORD_LEN = 4

const SECURITY_VERSION = 2

type LoginState = { user: string; hash: string; custom: boolean }
type MasterState = { hash: string } | null
type SecurityState = {
  version: number
  machine: string
  login: LoginState
  master: MasterState
}

function isDict(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function hashSecret(secret: string, iterations = DEFAULT_ITERATIONS): string {
  const salt = crypto.randomBytes(SALT_BYTES)
  const digest = crypto.pbkdf2Sync(secret, salt, iterations, KEY_LENGTH, 'sha256')
  return [ALGORITHM, String(iterations), salt.toString('base64'), digest.toString('base64')].join(
    '$'
  )
}

export function verifySecret(secret: string, encoded: string): boolean {
  try {
    const parts = encoded.split('$')
    if (parts.length !== 4) return false
    const [algorithm, itersB64, saltB64, hashB64] = parts
    if (algorithm !== ALGORITHM) return false
    const iterations = Number(itersB64)
    if (!Number.isFinite(iterations) || iterations <= 0) return false
    const salt = Buffer.from(saltB64, 'base64')
    const expected = Buffer.from(hashB64, 'base64')
    const digest = crypto.pbkdf2Sync(secret, salt, iterations, expected.length, 'sha256')
    return crypto.timingSafeEqual(digest, expected)
  } catch {
    return false
  }
}

export class SecurityService {
  readonly path: string
  private fails = new Map<string, number>()
  private lockUntil = new Map<string, number>()

  constructor(filePath?: string) {
    this.path = filePath ?? securityFile()
    this.loadOrInit()
  }

  // ------------------------------------------------------------------
  // Persistencia
  // ------------------------------------------------------------------

  private defaultState(): SecurityState {
    return {
      version: SECURITY_VERSION,
      machine: machineFingerprint(),
      login: { user: DEFAULT_USER, hash: hashSecret(initialPassword()), custom: false },
      master: null
    }
  }

  private loadOrInit(): void {
    if (!fs.existsSync(this.path)) {
      this.write(this.defaultState())
      return
    }
    let state: unknown
    try {
      state = JSON.parse(fs.readFileSync(this.path, 'utf-8'))
    } catch {
      // Archivo dañado: respaldar y reinicializar
      try {
        fs.copyFileSync(this.path, this.path.replace(/\.json$/i, '') + '.corrupt.bak')
      } catch {
        /* silencioso */
      }
      this.write(this.defaultState())
      return
    }
    if (!isDict(state) || !('login' in state)) {
      this.write(this.defaultState())
      return
    }
    const current = machineFingerprint()
    if (state.machine !== current) {
      // Otro equipo: invalidar credenciales personalizadas
      state.machine = current
      state.login = { user: DEFAULT_USER, hash: hashSecret(initialPassword()), custom: false }
      // La clave maestra se conserva: es del negocio, no del equipo.
      this.write(state as SecurityState)
    }
  }

  private read(): SecurityState {
    return JSON.parse(fs.readFileSync(this.path, 'utf-8')) as SecurityState
  }

  private write(state: SecurityState): void {
    fs.mkdirSync(path.dirname(this.path), { recursive: true })
    const tmp = this.path.replace(/\.json$/i, '') + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf-8')
    fs.renameSync(tmp, this.path)
  }

  // ------------------------------------------------------------------
  // Retraso progresivo por intentos fallidos
  // ------------------------------------------------------------------

  private checkLock(bucket: string): number {
    return Math.max(0, (this.lockUntil.get(bucket) ?? 0) - Date.now())
  }

  private registerFail(bucket: string): number {
    const fails = (this.fails.get(bucket) ?? 0) + 1
    this.fails.set(bucket, fails)
    const delay = Math.min(2 ** (fails - 1) * 1000, MAX_FAIL_DELAY)
    this.lockUntil.set(bucket, Date.now() + delay)
    return delay
  }

  private registerSuccess(bucket: string): void {
    this.fails.delete(bucket)
    this.lockUntil.delete(bucket)
  }

  // ------------------------------------------------------------------
  // Credenciales de acceso (login)
  // ------------------------------------------------------------------

  get currentUser(): string {
    try {
      return String(this.read().login?.user ?? DEFAULT_USER)
    } catch {
      return DEFAULT_USER
    }
  }

  lockedSeconds(): number {
    return this.checkLock('login')
  }

  authenticate(user: string, password: string): boolean {
    if (this.checkLock('login') > 0) return false
    const state = this.read()
    const login = state.login ?? { user: '', hash: '' }
    const ok =
      (user ?? '').trim().toLowerCase() === String(login.user ?? '').trim().toLowerCase() &&
      verifySecret(password ?? '', String(login.hash ?? ''))
    if (ok) this.registerSuccess('login')
    else this.registerFail('login')
    return ok
  }

  changeLogin(newUser: string, newPassword: string): void {
    const user = (newUser ?? '').trim()
    if (!user) throw new Error('El nombre de usuario es obligatorio.')
    if ((newPassword ?? '').length < MIN_PASSWORD_LEN) {
      throw new Error(`La contraseña debe tener al menos ${MIN_PASSWORD_LEN} caracteres.`)
    }
    const state = this.read()
    state.login = { user, hash: hashSecret(newPassword), custom: true }
    this.write(state)
  }

  resetLoginToDefaults(): void {
    const state = this.read()
    state.login = { user: DEFAULT_USER, hash: hashSecret(initialPassword()), custom: false }
    this.write(state)
  }

  // ------------------------------------------------------------------
  // Clave maestra (mantenimiento, Ctrl+P)
  // ------------------------------------------------------------------

  masterConfigured(): boolean {
    return Boolean(this.read().master)
  }

  configureMaster(password: string, confirm: string): void {
    const pass = password ?? ''
    if (pass.length < MIN_MASTER_LEN) {
      throw new Error(`La clave maestra debe tener al menos ${MIN_MASTER_LEN} caracteres.`)
    }
    if (pass !== confirm) {
      throw new Error('La clave maestra y la confirmación no coinciden.')
    }
    const state = this.read()
    state.master = { hash: hashSecret(pass) }
    this.write(state)
    this.registerSuccess('master')
  }

  verifyMaster(password: string): boolean {
    if (this.checkLock('master') > 0) return false
    const state = this.read()
    const master = state.master ?? { hash: '' }
    const ok = verifySecret(password ?? '', String(master.hash ?? ''))
    if (ok) this.registerSuccess('master')
    else this.registerFail('master')
    return ok
  }

  masterLockedSeconds(): number {
    return this.checkLock('master')
  }

  changeMaster(current: string, next: string, confirm: string): void {
    if (!this.verifyMaster(current)) {
      throw new Error('La clave maestra actual es incorrecta.')
    }
    this.configureMaster(next, confirm)
  }

  deleteMaster(): void {
    const state = this.read()
    state.master = null
    this.write(state)
  }

  /** Restablecimiento de fábrica del acceso (restablecer TODO). */
  resetAllCredentials(): void {
    this.write(this.defaultState())
    this.fails.clear()
    this.lockUntil.clear()
  }
}