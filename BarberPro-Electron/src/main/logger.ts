/**
 * Registro rotativo en data/logs/app.log (réplica de setup_logging de Python).
 */
import fs from 'node:fs'
import path from 'node:path'
import { logsDir } from './paths'

const MAX_BYTES = 1_000_000
const BACKUP_COUNT = 5

let logFile = ''
let streamOk = true

function ensureLogFile(): void {
  if (logFile) return
  try {
    fs.mkdirSync(logsDir(), { recursive: true })
    logFile = path.join(logsDir(), 'app.log')
    if (fs.existsSync(logFile) && fs.statSync(logFile).size > MAX_BYTES) {
      rotate()
    }
  } catch {
    streamOk = false
  }
}

function rotate(): void {
  try {
    for (let i = BACKUP_COUNT - 1; i >= 1; i--) {
      const src = `${logFile}.${i}`
      const dst = `${logFile}.${i + 1}`
      if (fs.existsSync(src)) fs.renameSync(src, dst)
    }
    if (fs.existsSync(logFile)) fs.renameSync(logFile, `${logFile}.1`)
  } catch {
    /* silencioso: el log nunca debe tumbar la app */
  }
}

function timestamp(): string {
  const now = new Date()
  const pad = (n: number, width = 2): string => String(n).padStart(width, '0')
  return (
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ` +
    `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
  )
}

function write(level: string, message: string): void {
  ensureLogFile()
  const line = `${timestamp()} ${level} barberpro: ${message}\n`
  if (streamOk) {
    try {
      if (fs.existsSync(logFile) && fs.statSync(logFile).size > MAX_BYTES) rotate()
      fs.appendFileSync(logFile, line, 'utf-8')
    } catch {
      streamOk = false
    }
  }
  if (process.env.BARBER_DEV !== '0') {
    // En desarrollo también salen por consola.
    // eslint-disable-next-line no-console
    console.log(`[${level}] ${message}`)
  }
}

export const log = {
  info: (message: string): void => write('INFO', message),
  warn: (message: string): void => write('WARNING', message),
  error: (message: string, error?: unknown): void => {
    const detail =
      error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error ?? '')
    write('ERROR', detail ? `${message}\n${detail}` : message)
  }
}