/**
 * Contexto de ejecución (equivalente a app/context.py + build_context de Python).
 * Servicios vivos de la aplicación, un único contexto por proceso.
 */
import * as db from './database'
import { runMigrations } from './migrations'
import { Settings } from './settings'
import { SecurityService } from './security'
import { BackupManager } from './backup'
import { ClientsService } from './services/clients'
import { BarbersService } from './services/barbers'
import { ServicesService } from './services/services'
import { AppointmentsService } from './services/appointments'
import { CashService } from './services/cash'
import { LoyaltyService } from './services/loyalty'
import { NotificationsService } from './services/notifications'
import { ReportsService } from './services/reports'
import { log } from './logger'
import {
  backupsDefaultDir,
  configFile,
  databasePath,
  securityFile
} from './paths'

export interface AppContext {
  settings: Settings
  security: SecurityService
  backup: BackupManager
  clients: ClientsService
  barbers: BarbersService
  services: ServicesService
  appointments: AppointmentsService
  cash: CashService
  loyalty: LoyaltyService
  notifications: NotificationsService
  reports: ReportsService
}

let ctx: AppContext | null = null

export function getContext(): AppContext {
  if (!ctx) throw new Error('El contexto de la aplicación no está inicializado.')
  return ctx
}

/** Directorio de respaldos: settings paths.backup_dir o <base>/backups. */
function backupDir(settings: Settings): string {
  const configured = String(settings.get('paths.backup_dir', '') ?? '').trim()
  return configured || backupsDefaultDir()
}

export function initContext(): AppContext {
  const settings = new Settings(configFile())
  db.connect(databasePath())
  runMigrations((message) => log.info(message))

  const security = new SecurityService(securityFile())
  const backup = new BackupManager(
    databasePath,
    () => backupDir(settings),
    Number(settings.get('backup.keep', 10)) || 10
  )

  const notifications = new NotificationsService(settings)
  const loyalty = new LoyaltyService(settings)
  const clients = new ClientsService()
  const barbers = new BarbersService()
  const services = new ServicesService()
  const appointments = new AppointmentsService()
  const cash = new CashService(loyalty)
  const reports = new ReportsService()

  const seeded = services.seedDefaults()
  if (seeded) log.info(`Catálogo inicial: ${seeded} servicios creados`)

  ctx = {
    settings,
    security,
    backup,
    clients,
    barbers,
    services,
    appointments,
    cash,
    loyalty,
    notifications,
    reports
  }
  return ctx
}

export function resetContext(): void {
  ctx = null
}