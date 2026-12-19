/**
 * Cliente tipado de la API del proceso principal.
 * Cada método corresponde a un canal definido en src/shared/ipc.ts.
 */
import type {
  AppointmentRow,
  BackupInfo,
  BarbersStatsRow,
  BarberDayRow,
  BarberRow,
  BusinessProfile,
  CashSessionRow,
  CheckoutPayload,
  CheckoutResult,
  ClientRow,
  CutSummary,
  IpcContract,
  LoyaltyConfig,
  LoyaltyLedgerRow,
  LoyaltyRewardRow,
  NotificationRow,
  Ok,
  ReportsSummary,
  SaleDetail,
  SaleRow,
  ServiceRow,
  TicketSettings,
  WhatsAppConfig
} from '@shared/ipc'

declare global {
  interface Window {
    barberApi: {
      invoke<K extends keyof IpcContract>(
        channel: K,
        payload: IpcContract[K]['payload']
      ): Promise<IpcContract[K]['result']>
    }
  }
}

async function call<K extends keyof IpcContract>(
  channel: K,
  payload: IpcContract[K]['payload']
): Promise<IpcContract[K]['result']> {
  return window.barberApi.invoke(channel, payload)
}

export const api = {
  system: {
    info: () => call('system:info', undefined),
    openExternal: (url: string) => call('system:openExternal', { url }),
    readImage: (path: string) => call('system:readImage', { path }),
    pickImage: () => call('system:pickImage', undefined)
  },
  auth: {
    appVersion: () => call('auth:appVersion', undefined),
    currentUser: () => call('auth:currentUser', undefined),
    login: (user: string, password: string) => call('auth:login', { user, password }),
    lockedSeconds: () => call('auth:lockedSeconds', undefined),
    remembered: () => call('auth:remembered', undefined),
    remember: (user: string, password: string, remember: boolean) =>
      call('auth:remember', { user, password, remember }),
    changeCredentials: (newUser: string, newPassword: string, confirm: string) =>
      call('auth:changeCredentials', { newUser, newPassword, confirm }),
    needsMasterSetup: () => call('auth:needsMasterSetup', undefined),
    configureMaster: (password: string, confirm: string) =>
      call('auth:configureMaster', { password, confirm }),
    verifyMaster: (password: string) => call('auth:verifyMaster', { password }),
    changeMaster: (current: string, next: string, confirm: string) =>
      call('auth:changeMaster', { current, next, confirm })
  },
  maintenance: {
    backupNow: (label?: string) => call('maintenance:backupNow', { label }),
    listBackups: () => call('maintenance:listBackups', undefined),
    restoreBackup: (path: string) => call('maintenance:restoreBackup', { path }),
    backupFull: (label?: string) => call('maintenance:backupFull', { label }),
    listFullBackups: () => call('maintenance:listFullBackups', undefined) as Promise<BackupInfo[]>,
    restoreFull: (path: string) => call('maintenance:restoreFull', { path }),
    pickBackupFile: () => call('maintenance:pickBackupFile', undefined) as Promise<{ path: string }>,
    saveBackupAs: () => call('maintenance:saveBackupAs', undefined),
    resetOperational: (confirmation: string) =>
      call('maintenance:resetOperational', { confirmation }),
    resetEverything: (confirmation: string) =>
      call('maintenance:resetEverything', { confirmation }),
    loadDemo: () => call('maintenance:loadDemo', undefined)
  },
  clients: {
    search: (query = '') => call('clients:search', { query }) as Promise<ClientRow[]>,
    detail: (clientId: number) => call('clients:detail', { clientId }),
    save: (data: { id?: number | null; name: string; phone?: string; notes?: string }) =>
      call('clients:save', data),
    remove: (clientId: number) => call('clients:remove', { clientId }) as Promise<Ok>
  },
  barbers: {
    list: (includeInactive = true) =>
      call('barbers:list', { includeInactive }) as Promise<BarberRow[]>,
    save: (data: Record<string, unknown>) => call('barbers:save', data),
    setActive: (barberId: number, active: boolean) =>
      call('barbers:setActive', { barberId, active }) as Promise<Ok>,
    remove: (barberId: number) => call('barbers:remove', { barberId }) as Promise<Ok>,
    stats: () => call('barbers:stats', undefined) as Promise<BarbersStatsRow[]>,
    dailyHistory: (barberId: number, days = 14) =>
      call('barbers:dailyHistory', { barberId, days }) as Promise<BarberDayRow[]>
  },
  services: {
    list: (includeInactive = true) =>
      call('services:list', { includeInactive }) as Promise<ServiceRow[]>,
    save: (data: Record<string, unknown>) => call('services:save', data),
    setActive: (serviceId: number, active: boolean) =>
      call('services:setActive', { serviceId, active }) as Promise<Ok>,
    remove: (serviceId: number) => call('services:remove', { serviceId }) as Promise<Ok>
  },
  appointments: {
    listDay: (day: string) => call('appointments:listDay', { day }) as Promise<AppointmentRow[]>,
    listRange: (start: string, end: string) =>
      call('appointments:listRange', { start, end }) as Promise<AppointmentRow[]>,
    upcoming: (limit = 8) => call('appointments:upcoming', { limit }) as Promise<AppointmentRow[]>,
    monthCounts: (year: number, month: number) =>
      call('appointments:monthCounts', { year, month }) as Promise<Record<string, number>>,
    detail: (appointmentId: number) => call('appointments:detail', { appointmentId }),
    create: (data: {
      clientId?: number | null
      newClientName?: string
      newClientPhone?: string
      serviceIds: number[]
      barberId: number
      date: string
      time: string
      notes?: string
      discount?: number
    }) => call('appointments:create', data),
    reschedule: (appointmentId: number, date: string, time: string) =>
      call('appointments:reschedule', { appointmentId, date, time }),
    setStatus: (appointmentId: number, status: string) =>
      call('appointments:setStatus', { appointmentId, status }),
    remove: (appointmentId: number) =>
      call('appointments:remove', { appointmentId }) as Promise<Ok>
  },
  cash: {
    currentSession: () => call('cash:currentSession', undefined) as Promise<CashSessionRow | null>,
    openSession: (initialFund: number, openedBy = '') =>
      call('cash:openSession', { initialFund, openedBy }),
    closeSession: (counted: number, closedBy = '', note = '') =>
      call('cash:closeSession', { counted, closedBy, note }),
    summary: () => call('cash:summary', undefined) as Promise<CutSummary>,
    addMovement: (type: string, concept: string, amount: number, method = 'cash') =>
      call('cash:addMovement', { type, concept, amount, method }),
    salesHistory: (limit = 100) =>
      call('cash:salesHistory', { limit }) as Promise<SaleRow[]>,
    sessionsHistory: () => call('cash:sessionsHistory', undefined) as Promise<CashSessionRow[]>,
    checkout: (payload: CheckoutPayload) =>
      call('cash:checkout', payload) as Promise<CheckoutResult>,
    saleDetail: (saleId: number) => call('cash:saleDetail', { saleId })
  },
  loyalty: {
    config: () => call('loyalty:config', undefined) as Promise<LoyaltyConfig>,
    saveConfig: (data: Record<string, unknown>) => call('loyalty:saveConfig', data),
    rewards: (includeInactive = true) =>
      call('loyalty:rewards', { includeInactive }) as Promise<LoyaltyRewardRow[]>,
    saveReward: (data: Record<string, unknown>) => call('loyalty:saveReward', data),
    deleteReward: (rewardId: number) => call('loyalty:deleteReward', { rewardId }) as Promise<Ok>,
    setRewardActive: (rewardId: number, active: boolean) =>
      call('loyalty:setRewardActive', { rewardId, active }) as Promise<Ok>,
    history: (clientId: number) =>
      call('loyalty:history', { clientId }) as Promise<LoyaltyLedgerRow[]>,
    topClients: () => call('loyalty:topClients', undefined)
  },
  notifications: {
    list: (unreadOnly = false) =>
      call('notifications:list', { unreadOnly }) as Promise<NotificationRow[]>,
    unreadCount: () => call('notifications:unreadCount', undefined) as Promise<number>,
    markRead: (notificationId: number) =>
      call('notifications:markRead', { notificationId }) as Promise<void>,
    markAllRead: () => call('notifications:markAllRead', undefined) as Promise<void>,
    clearRead: () => call('notifications:clearRead', undefined) as Promise<number>
  },
  reports: {
    summary: (period = 'today') =>
      call('reports:summary', { period }) as Promise<ReportsSummary>,
    incomeByDay: (period = '7d') => call('reports:incomeByDay', { period }),
    topServices: (period = '30d') => call('reports:topServices', { period }),
    barberRanking: (period = 'month') => call('reports:barberRanking', { period }),
    appointmentsByStatus: (period = 'month') => call('reports:appointmentsByStatus', { period }),
    dashboard: () => call('reports:dashboard', undefined)
  },
  settings: {
    getValue: (key: string) => call('settings:getValue', { key }),
    setValue: (key: string, value: unknown) => call('settings:setValue', { key, value }),
    businessProfile: () => call('settings:businessProfile', undefined) as Promise<BusinessProfile>,
    saveBusinessProfile: (data: Record<string, unknown>) =>
      call('settings:saveBusinessProfile', data) as Promise<Ok>,
    setLogoFromPath: (sourcePath: string) => call('settings:setLogoFromPath', { sourcePath }),
    ticketSettings: () => call('settings:ticketSettings', undefined) as Promise<TicketSettings>,
    saveTicketSettings: (data: Record<string, unknown>) =>
      call('settings:saveTicketSettings', data) as Promise<Ok>,
    ticketPreview: () => call('settings:ticketPreview', undefined) as Promise<string>,
    testPrint: () => call('settings:testPrint', undefined),
    printSale: (saleId: number) => call('settings:printSale', { saleId }),
    saleTicketText: (saleId: number) => call('settings:saleTicketText', { saleId })
  },
  whatsapp: {
    appointmentMessage: (appointmentId: number, kind: string, clientPhone = '') =>
      call('whatsapp:appointmentMessage', { appointmentId, kind, clientPhone }) as Promise<string>,
    openChat: (phone: string, message: string) =>
      call('whatsapp:openChat', { phone, message }) as Promise<boolean>,
    config: () => call('whatsapp:config', undefined) as Promise<WhatsAppConfig>,
    saveConfig: (data: Record<string, unknown>) =>
      call('whatsapp:saveConfig', data) as Promise<Ok>
  }
}

export type { BackupInfo, SaleDetail }