/**
 * Contrato IPC entre el proceso principal (Node/Electron) y el renderizador
 * (React 19). Refleja exactamente la API del bridge Python (app/bridge/*).
 *
 * Cada canal tiene la forma: 'dominio:metodo' con un payload y un resultado
 * tipados. Ambos lados usan este contrato, de modo que el typecheck detecta
 * cualquier desajuste.
 */
import type {
  AppointmentRow,
  BarberRow,
  CashMovementRow,
  CashSessionRow,
  ClientRow,
  DashboardKpis,
  LoyaltyConfig,
  LoyaltyLedgerRow,
  LoyaltyRewardRow,
  NotificationRow,
  ReportsSummary,
  SaleDetail,
  SaleRow,
  ServiceRow
} from './types'

// Re-export de los tipos de datos para que el renderizador los use desde aquí.
export type * from './types'

/** Envoltura de resultado usada por las operaciones que pueden fallar. */
export interface ApiResult<T> {
  ok: boolean
  error?: string
  result?: T
}

export interface Ok {
  ok: boolean
  error?: string
}

export interface BarbersStatsRow extends BarberRow {
  cuts_month: number
  revenue_month: number
  commission_month: number
  cuts_week: number
  revenue_week: number
  commission_week: number
  cuts_today: number
  revenue_today: number
  commission_today: number
  cuts_total: number
  revenue_total: number
}

/** Historial de cortes/ingresos/comisión de un barbero en un día. */
export interface BarberDayRow {
  day: string
  cuts: number
  revenue: number
  commission: number
}

export interface BusinessProfile {
  name: string
  address: string
  phone: string
  whatsapp: string
  email: string
  currency: string
  currency_symbol: string
  open_time: string
  /** Horario de salida a comer (almuerzo). */
  lunch_out: string
  /** Horario de regreso de comer (fin del almuerzo). */
  lunch_in: string
  close_time: string
  /** Formato de hora de la interfaz: '12' o '24'. */
  time_format: string
  default_duration: number
  logo_path: string
}

export interface TicketSettings {
  footer: string
  header_note: string
  width_chars: number
  printer_name: string
  show_logo: boolean
  auto_cut: boolean
  auto_print: boolean
  open_drawer: boolean
  printers: string[]
}

export interface BackupInfo {
  name: string
  path: string
  size_kb: number
  modified: string
  /** true si es una copia completa (incluye credenciales y configuración). */
  full?: boolean
}

export interface CheckoutPayload {
  items: Array<{
    service_id?: number | null
    name?: string
    quantity?: number
    unit_price?: number
    barber_id?: number | null
  }>
  payment_method: string
  client_id?: number | null
  discount?: number
  reward_id?: number | null
  paid?: number | null
  appointment_id?: number | null
  barber_id?: number | null
}

export interface CheckoutResult {
  ok: boolean
  error?: string
  sale?: SaleDetail
  printed?: boolean
  print_message?: string
}

export interface CutSummary {
  open: boolean
  session?: CashSessionRow
  by_method?: Array<{ method: string; tickets: number; total: number }>
  tickets?: number
  total?: number
  discounts?: number
  movements?: CashMovementRow[]
  expected_cash?: number
}

export interface WhatsAppConfig {
  country_code: string
  confirm_template: string
  reminder_template: string
}

export interface AppInfo {
  name: string
  version: string
  description: string
  publisher: string
  url: string
}

export interface IpcContract {
  // --- Sistema -----------------------------------------------------------
  'system:info': { payload: undefined; result: AppInfo }
  'system:openExternal': { payload: { url: string }; result: boolean }
  'system:readImage': { payload: { path: string }; result: string /* dataURL */ }
  'system:pickImage': { payload: undefined; result: { ok: boolean; path?: string; error?: string } }

  // --- Autenticación ------------------------------------------------------
  'auth:appVersion': { payload: undefined; result: string }
  'auth:currentUser': { payload: undefined; result: string }
  'auth:login': { payload: { user: string; password: string }; result: boolean }
  'auth:lockedSeconds': { payload: undefined; result: number }
  'auth:remembered': { payload: undefined; result: { user: string; password: string } | null }
  'auth:remember': {
    payload: { user: string; password: string; remember: boolean }
    result: { ok: boolean }
  }
  'auth:changeCredentials': {
    payload: { newUser: string; newPassword: string; confirm: string }
    result: string
  }
  'auth:needsMasterSetup': { payload: undefined; result: boolean }
  'auth:configureMaster': { payload: { password: string; confirm: string }; result: string }
  'auth:verifyMaster': { payload: { password: string }; result: boolean }
  'auth:changeMaster': {
    payload: { current: string; next: string; confirm: string }
    result: string
  }

  // --- Mantenimiento ------------------------------------------------------
  'maintenance:backupNow': { payload: { label?: string }; result: Ok & { path?: string; name?: string } }
  'maintenance:listBackups': { payload: undefined; result: BackupInfo[] }
  'maintenance:restoreBackup': { payload: { path: string }; result: Ok & { pre_restore?: string; message?: string } }
  'maintenance:backupFull': { payload: { label?: string }; result: Ok & { path?: string; name?: string } }
  'maintenance:listFullBackups': { payload: undefined; result: BackupInfo[] }
  'maintenance:restoreFull': { payload: { path: string }; result: Ok & { restored?: string; message?: string } }
  'maintenance:pickBackupFile': { payload: undefined; result: { path: string } }
  'maintenance:saveBackupAs': {
    payload: undefined
    result: Ok & { path?: string; cancelled?: boolean }
  }
  'maintenance:resetOperational': {
    payload: { confirmation: string }
    result: Ok & { backup?: string; deleted?: number; message?: string }
  }
  'maintenance:resetEverything': {
    payload: { confirmation: string }
    result: Ok & { backup?: string; deleted?: number; message?: string }
  }
  'maintenance:loadDemo': {
    payload: undefined
    result: Ok & { resumen?: Record<string, number>; message?: string }
  }

  // --- Clientes -----------------------------------------------------------
  'clients:search': { payload: { query?: string }; result: ClientRow[] }
  'clients:detail': {
    payload: { clientId: number }
    result: Ok & {
      client?: ClientRow
      history?: Array<Record<string, unknown>>
      sales?: Array<Record<string, unknown>>
      loyalty?: LoyaltyLedgerRow[]
    }
  }
  'clients:save': {
    payload: { id?: number | null; name: string; phone?: string; notes?: string }
    result: Ok & { client?: ClientRow }
  }
  'clients:remove': { payload: { clientId: number }; result: Ok }

  // --- Barberos -----------------------------------------------------------
  'barbers:list': { payload: { includeInactive?: boolean }; result: BarberRow[] }
  'barbers:save': {
    payload: Record<string, unknown>
    result: Ok & { barber?: BarberRow }
  }
  'barbers:setActive': { payload: { barberId: number; active: boolean }; result: Ok }
  'barbers:remove': { payload: { barberId: number }; result: Ok }
  'barbers:stats': { payload: undefined; result: BarbersStatsRow[] }
  'barbers:dailyHistory': { payload: { barberId: number; days?: number }; result: BarberDayRow[] }

  // --- Servicios ----------------------------------------------------------
  'services:list': { payload: { includeInactive?: boolean }; result: ServiceRow[] }
  'services:save': { payload: Record<string, unknown>; result: Ok & { service?: ServiceRow } }
  'services:setActive': { payload: { serviceId: number; active: boolean }; result: Ok }
  'services:remove': { payload: { serviceId: number }; result: Ok }

  // --- Citas --------------------------------------------------------------
  'appointments:listDay': { payload: { day: string }; result: AppointmentRow[] }
  'appointments:listRange': { payload: { start: string; end: string }; result: AppointmentRow[] }
  'appointments:upcoming': { payload: { limit?: number }; result: AppointmentRow[] }
  'appointments:monthCounts': { payload: { year: number; month: number }; result: Record<string, number> }
  'appointments:detail': { payload: { appointmentId: number }; result: Ok & { appointment?: AppointmentRow } }
  'appointments:create': {
    payload: {
      clientId?: number | null
      newClientName?: string
      newClientPhone?: string
      serviceIds: number[]
      barberId: number
      date: string
      time: string
      notes?: string
      discount?: number
    }
    result: Ok & { appointment?: AppointmentRow }
  }
  'appointments:reschedule': {
    payload: { appointmentId: number; date: string; time: string }
    result: Ok & { appointment?: AppointmentRow }
  }
  'appointments:setStatus': {
    payload: { appointmentId: number; status: string }
    result: Ok & { appointment?: AppointmentRow }
  }
  'appointments:remove': { payload: { appointmentId: number }; result: Ok }

  // --- Caja ---------------------------------------------------------------
  'cash:currentSession': { payload: undefined; result: CashSessionRow | null }
  'cash:openSession': { payload: { initialFund: number; openedBy?: string }; result: Ok & { session?: CashSessionRow } }
  'cash:closeSession': {
    payload: { counted: number; closedBy?: string; note?: string }
    result: Ok & { session?: CashSessionRow }
  }
  'cash:summary': { payload: undefined; result: CutSummary }
  'cash:addMovement': {
    payload: { type: string; concept: string; amount: number; method?: string }
    result: Ok & { movement?: CashMovementRow }
  }
  'cash:salesHistory': { payload: { limit?: number }; result: SaleRow[] }
  'cash:sessionsHistory': { payload: undefined; result: CashSessionRow[] }
  'cash:checkout': { payload: CheckoutPayload; result: CheckoutResult }
  'cash:saleDetail': { payload: { saleId: number }; result: Ok & { sale?: SaleDetail } }

  // --- Fidelidad ----------------------------------------------------------
  'loyalty:config': { payload: undefined; result: LoyaltyConfig }
  'loyalty:saveConfig': { payload: Record<string, unknown>; result: Ok & { config?: LoyaltyConfig } }
  'loyalty:rewards': { payload: { includeInactive?: boolean }; result: LoyaltyRewardRow[] }
  'loyalty:saveReward': { payload: Record<string, unknown>; result: Ok & { reward?: LoyaltyRewardRow } }
  'loyalty:deleteReward': { payload: { rewardId: number }; result: Ok }
  'loyalty:setRewardActive': { payload: { rewardId: number; active: boolean }; result: Ok }
  'loyalty:history': { payload: { clientId: number }; result: LoyaltyLedgerRow[] }
  'loyalty:topClients': { payload: undefined; result: Array<{ id: number; name: string; phone: string; points: number }> }

  // --- Notificaciones -----------------------------------------------------
  'notifications:list': { payload: { unreadOnly?: boolean }; result: NotificationRow[] }
  'notifications:unreadCount': { payload: undefined; result: number }
  'notifications:markRead': { payload: { notificationId: number }; result: undefined }
  'notifications:markAllRead': { payload: undefined; result: undefined }
  'notifications:clearRead': { payload: undefined; result: number }

  // --- Reportes -----------------------------------------------------------
  'reports:summary': { payload: { period?: string }; result: ReportsSummary }
  'reports:incomeByDay': { payload: { period?: string }; result: Array<{ day: string; total: number; tickets: number }> }
  'reports:topServices': { payload: { period?: string }; result: Array<{ name: string; times: number; revenue: number }> }
  'reports:barberRanking': {
    payload: { period?: string }
    result: Array<{ barber_id: number; name: string; cuts: number; revenue: number; commission: number }>
  }
  'reports:appointmentsByStatus': { payload: { period?: string }; result: Array<{ status: string; n: number }> }
  'reports:dashboard': { payload: undefined; result: DashboardKpis & { unread_notifications?: number } }

  // --- Ajustes ------------------------------------------------------------
  'settings:getValue': { payload: { key: string }; result: unknown }
  'settings:setValue': { payload: { key: string; value: unknown }; result: boolean }
  'settings:businessProfile': { payload: undefined; result: BusinessProfile }
  'settings:saveBusinessProfile': { payload: Record<string, unknown>; result: Ok }
  'settings:setLogoFromPath': { payload: { sourcePath: string }; result: Ok & { path?: string } }
  'settings:ticketSettings': { payload: undefined; result: TicketSettings }
  'settings:saveTicketSettings': { payload: Record<string, unknown>; result: Ok }
  'settings:ticketPreview': { payload: undefined; result: string }
  'settings:testPrint': { payload: undefined; result: Ok & { message?: string } }
  'settings:printSale': { payload: { saleId: number }; result: Ok & { message?: string } }
  'settings:saleTicketText': { payload: { saleId: number }; result: string }

  // --- WhatsApp -----------------------------------------------------------
  'whatsapp:appointmentMessage': {
    payload: { appointmentId: number; kind: string; clientPhone?: string }
    result: string
  }
  'whatsapp:openChat': { payload: { phone: string; message: string }; result: boolean }
  'whatsapp:config': { payload: undefined; result: WhatsAppConfig }
  'whatsapp:saveConfig': { payload: Record<string, unknown>; result: Ok }
}

export type Channel = keyof IpcContract
export type Payload<K extends Channel> = IpcContract[K]['payload']
export type Result<K extends Channel> = IpcContract[K]['result']

/** Nombres de canal como constantes (los usa main y preload). */
export const CHANNELS = {
  systemInfo: 'system:info',
  systemOpenExternal: 'system:openExternal',
  systemReadImage: 'system:readImage',
  systemPickImage: 'system:pickImage',
  systemUploadLogo: 'system:uploadLogo',

  authAppVersion: 'auth:appVersion',
  authCurrentUser: 'auth:currentUser',
  authLogin: 'auth:login',
  authLockedSeconds: 'auth:lockedSeconds',
  authRemembered: 'auth:remembered',
  authRemember: 'auth:remember',
  authChangeCredentials: 'auth:changeCredentials',
  authNeedsMasterSetup: 'auth:needsMasterSetup',
  authConfigureMaster: 'auth:configureMaster',
  authVerifyMaster: 'auth:verifyMaster',
  authChangeMaster: 'auth:changeMaster',

  maintenanceBackupNow: 'maintenance:backupNow',
  maintenanceListBackups: 'maintenance:listBackups',
  maintenanceRestoreBackup: 'maintenance:restoreBackup',
  maintenanceBackupFull: 'maintenance:backupFull',
  maintenanceListFullBackups: 'maintenance:listFullBackups',
  maintenanceRestoreFull: 'maintenance:restoreFull',
  maintenancePickBackupFile: 'maintenance:pickBackupFile',
  maintenanceSaveBackupAs: 'maintenance:saveBackupAs',
  maintenanceResetOperational: 'maintenance:resetOperational',
  maintenanceResetEverything: 'maintenance:resetEverything',
  maintenanceLoadDemo: 'maintenance:loadDemo',

  clientsSearch: 'clients:search',
  clientsDetail: 'clients:detail',
  clientsSave: 'clients:save',
  clientsRemove: 'clients:remove',

  barbersList: 'barbers:list',
  barbersSave: 'barbers:save',
  barbersSetActive: 'barbers:setActive',
  barbersRemove: 'barbers:remove',
  barbersStats: 'barbers:stats',
  barbersDailyHistory: 'barbers:dailyHistory',

  servicesList: 'services:list',
  servicesSave: 'services:save',
  servicesSetActive: 'services:setActive',
  servicesRemove: 'services:remove',

  appointmentsListDay: 'appointments:listDay',
  appointmentsListRange: 'appointments:listRange',
  appointmentsUpcoming: 'appointments:upcoming',
  appointmentsMonthCounts: 'appointments:monthCounts',
  appointmentsDetail: 'appointments:detail',
  appointmentsCreate: 'appointments:create',
  appointmentsReschedule: 'appointments:reschedule',
  appointmentsSetStatus: 'appointments:setStatus',
  appointmentsRemove: 'appointments:remove',

  cashCurrentSession: 'cash:currentSession',
  cashOpenSession: 'cash:openSession',
  cashCloseSession: 'cash:closeSession',
  cashSummary: 'cash:summary',
  cashAddMovement: 'cash:addMovement',
  cashSalesHistory: 'cash:salesHistory',
  cashSessionsHistory: 'cash:sessionsHistory',
  cashCheckout: 'cash:checkout',
  cashSaleDetail: 'cash:saleDetail',

  loyaltyConfig: 'loyalty:config',
  loyaltySaveConfig: 'loyalty:saveConfig',
  loyaltyRewards: 'loyalty:rewards',
  loyaltySaveReward: 'loyalty:saveReward',
  loyaltyDeleteReward: 'loyalty:deleteReward',
  loyaltySetRewardActive: 'loyalty:setRewardActive',
  loyaltyHistory: 'loyalty:history',
  loyaltyTopClients: 'loyalty:topClients',

  notificationsList: 'notifications:list',
  notificationsUnreadCount: 'notifications:unreadCount',
  notificationsMarkRead: 'notifications:markRead',
  notificationsMarkAllRead: 'notifications:markAllRead',
  notificationsClearRead: 'notifications:clearRead',

  reportsSummary: 'reports:summary',
  reportsIncomeByDay: 'reports:incomeByDay',
  reportsTopServices: 'reports:topServices',
  reportsBarberRanking: 'reports:barberRanking',
  reportsAppointmentsByStatus: 'reports:appointmentsByStatus',
  reportsDashboard: 'reports:dashboard',

  settingsGetValue: 'settings:getValue',
  settingsSetValue: 'settings:setValue',
  settingsBusinessProfile: 'settings:businessProfile',
  settingsSaveBusinessProfile: 'settings:saveBusinessProfile',
  settingsSetLogoFromPath: 'settings:setLogoFromPath',
  settingsTicketSettings: 'settings:ticketSettings',
  settingsSaveTicketSettings: 'settings:saveTicketSettings',
  settingsTicketPreview: 'settings:ticketPreview',
  settingsTestPrint: 'settings:testPrint',
  settingsPrintSale: 'settings:printSale',
  settingsSaleTicketText: 'settings:saleTicketText',

  whatsappAppointmentMessage: 'whatsapp:appointmentMessage',
  whatsappOpenChat: 'whatsapp:openChat',
  whatsappConfig: 'whatsapp:config',
  whatsappSaveConfig: 'whatsapp:saveConfig'
} as const

export type ChannelKey = keyof typeof CHANNELS