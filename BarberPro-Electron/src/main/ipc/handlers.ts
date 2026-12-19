/**
 * Handlers IPC: réplica 1:1 de los controladores del bridge Python
 * (app/bridge/*.py). Cada canal corresponde a un método del controlador.
 */
import { ipcMain, shell, nativeImage, dialog } from 'electron'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { CHANNELS, type BackupInfo } from '@shared/ipc'
import { getContext } from '../store'
import { logoAssetPath, resolvePortable, portablePath, imagesDir, databasePath } from '../paths'
import { APP_DESCRIPTION, APP_NAME, APP_PUBLISHER, APP_URL, APP_VERSION } from '@shared/constants'
import { PrinterManager, listPrinters } from '../printing/printer'
import { buildSaleTicketText, buildTestTicketText } from '../printing/ticket'
import type { TicketSale } from '../printing/ticket'
import { whatsappUrl, resolveTargetPhone } from '../whatsapp'
import { renderTemplate } from '@shared/whatsapp'
import { resetOperationalData, factoryReset } from '../services/maintenance'
import { hasDemoData, loadDemoData } from '../services/demo'
import { readRemembered, writeRemembered } from '../remembered'
import * as db from '../database'

function printerManager(): PrinterManager {
  const { settings } = getContext()
  return new PrinterManager((key, fallback) => settings.get(key, fallback))
}

/** Logo a imprimir: el configurado o el de recursos (equivalente a _resolve_logo_path). */
function resolveLogoPath(): string | null {
  const { settings } = getContext()
  const stored = String(settings.get('business.logo_path', '') ?? '').trim()
  if (stored) {
    const resolved = resolvePortable(stored)
    if (fs.existsSync(resolved)) return resolved
  }
  const fallback = logoAssetPath()
  return fs.existsSync(fallback) ? fallback : null
}

function ok(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { ok: true, ...extra }
}

function fail(message: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { ok: false, error: message, ...extra }
}

/** Convierte cualquier error lanzado en el mensaje literal del backend. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Envuelve un handler para que los errores lleguen como {ok:false,error}. */
function safe<T>(
  handler: (payload: T) => unknown
): (event: Electron.IpcMainInvokeEvent, payload: T) => unknown {
  return (_event, payload) => {
    try {
      return handler(payload)
    } catch (error) {
      return fail(messageOf(error))
    }
  }
}

export function registerIpcHandlers(): void {
  // ------------------------------------------------------------------
  // Sistema
  // ------------------------------------------------------------------
  ipcMain.handle(CHANNELS.systemInfo, () => ({
    name: APP_NAME,
    version: APP_VERSION,
    description: APP_DESCRIPTION,
    publisher: APP_PUBLISHER,
    url: APP_URL
  }))

  ipcMain.handle(CHANNELS.systemOpenExternal, (_event, payload: { url: string }) => {
    void shell.openExternal(payload.url)
    return true
  })

  ipcMain.handle(CHANNELS.systemReadImage, (_event, payload: { path: string }) => {
    const image = nativeImage.createFromPath(payload.path)
    if (image.isEmpty()) return ''
    const size = image.getSize()
    const max = 512
    const scaled =
      size.width > max || size.height > max
        ? image.resize({ width: max, height: max })
        : image
    return scaled.toDataURL()
  })

  ipcMain.handle(CHANNELS.systemPickImage, async () => {
    const result = await dialog.showOpenDialog({
      title: 'Seleccionar logotipo',
      filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'bmp', 'webp'] }],
      properties: ['openFile']
    })
    if (result.canceled || result.filePaths.length === 0) return { ok: false }
    return { ok: true, path: result.filePaths[0] }
  })

  // ------------------------------------------------------------------
  // Autenticación (AuthController)
  // ------------------------------------------------------------------
  const { security } = getContext()

  ipcMain.handle(CHANNELS.authAppVersion, () => APP_VERSION)
  ipcMain.handle(CHANNELS.authCurrentUser, () => security.currentUser)
  ipcMain.handle(
    CHANNELS.authLogin,
    (_event, payload: { user: string; password: string }) =>
      security.authenticate(payload.user, payload.password)
  )
  ipcMain.handle(CHANNELS.authLockedSeconds, () => security.lockedSeconds())
  ipcMain.handle(CHANNELS.authRemembered, () => readRemembered())
  ipcMain.handle(CHANNELS.authRemember, (_event, payload: { user: string; password: string; remember: boolean }) => {
    try {
      writeRemembered(payload.remember ? payload.user : '', payload.remember ? payload.password : '')
      return { ok: true }
    } catch {
      return { ok: false }
    }
  })
  ipcMain.handle(
    CHANNELS.authChangeCredentials,
    safe((payload: { newUser: string; newPassword: string; confirm: string }) => {
      if ((payload.newPassword ?? '') !== (payload.confirm ?? '')) {
        return 'La contraseña y su confirmación no coinciden.'
      }
      try {
        security.changeLogin(payload.newUser, payload.newPassword)
      } catch (error) {
        return messageOf(error)
      }
      return ''
    })
  )
  ipcMain.handle(CHANNELS.authNeedsMasterSetup, () => !security.masterConfigured())
  ipcMain.handle(
    CHANNELS.authConfigureMaster,
    safe((payload: { password: string; confirm: string }) => {
      try {
        security.configureMaster(payload.password, payload.confirm)
      } catch (error) {
        return messageOf(error)
      }
      return ''
    })
  )
  ipcMain.handle(
    CHANNELS.authVerifyMaster,
    (_event, payload: { password: string }) => security.verifyMaster(payload.password)
  )
  ipcMain.handle(
    CHANNELS.authChangeMaster,
    safe((payload: { current: string; next: string; confirm: string }) => {
      try {
        security.changeMaster(payload.current, payload.next, payload.confirm)
      } catch (error) {
        return messageOf(error)
      }
      return ''
    })
  )

  // ------------------------------------------------------------------
  // Mantenimiento (MaintenanceController)
  // ------------------------------------------------------------------
  ipcMain.handle(CHANNELS.maintenanceBackupNow, (_event, payload: { label?: string }) => {
    const { backup } = getContext()
    try {
      const backupPath = backup.backupNow(payload.label || 'manual')
      return ok({ path: backupPath, name: path.basename(backupPath) })
    } catch (error) {
      return fail(`No se pudo crear el respaldo: ${messageOf(error)}`)
    }
  })

  /** Ficha de un respaldo (nombre, ruta, tamaño y fecha) para la interfaz. */
  function backupInfoOf(backupPath: string): BackupInfo {
    const stat = fs.statSync(backupPath)
    const modified = new Date(stat.mtime)
    const pad = (value: number): string => String(value).padStart(2, '0')
    return {
      name: path.basename(backupPath),
      path: backupPath,
      full: /\.zip$/i.test(backupPath),
      size_kb: Math.round((stat.size / 1024) * 10) / 10,
      modified:
        `${modified.getFullYear()}-${pad(modified.getMonth() + 1)}-${pad(modified.getDate())} ` +
        `${pad(modified.getHours())}:${pad(modified.getMinutes())}`
    }
  }

  ipcMain.handle(CHANNELS.maintenanceListBackups, () => {
    const { backup } = getContext()
    return backup.listBackups().map((backupPath) => backupInfoOf(backupPath))
  })

  ipcMain.handle(CHANNELS.maintenanceRestoreBackup, (_event, payload: { path: string }) => {
    const { backup } = getContext()
    try {
      const preRestore = backup.restore(payload.path)
      db.reopen(databasePath())
      return ok({
        pre_restore: preRestore,
        message: 'Respaldo restaurado. Reinicia el programa para ver todos los cambios.'
      })
    } catch (error) {
      return fail(`No se pudo restaurar: ${messageOf(error)}`)
    }
  })

  // Copia completa (.zip): incluye credenciales de acceso y configuración.
  ipcMain.handle(CHANNELS.maintenanceBackupFull, (_event, payload: { label?: string }) => {
    const { backup } = getContext()
    try {
      const backupPath = backup.backupFull(payload.label || 'completo')
      return ok({ path: backupPath, name: path.basename(backupPath) })
    } catch (error) {
      return fail(`No se pudo crear la copia completa: ${messageOf(error)}`)
    }
  })

  ipcMain.handle(CHANNELS.maintenanceListFullBackups, () => {
    const { backup } = getContext()
    return backup
      .listFullBackups()
      .map((backupPath) => backupInfoOf(backupPath))
  })

  ipcMain.handle(CHANNELS.maintenancePickBackupFile, async () => {
    const result = await dialog.showOpenDialog({
      title: 'Elegir copia completa (.zip)',
      filters: [{ name: 'Copia de Barber Pro', extensions: ['zip'] }],
      properties: ['openFile']
    })
    if (result.canceled || result.filePaths.length === 0) {
      return { path: '' }
    }
    return { path: result.filePaths[0] }
  })

  /**
   * Pregunta DÓNDE guardar el respaldo completo y lo escribe allí.
   * Incluye base de datos, configuración, credenciales de acceso e imágenes.
   */
  ipcMain.handle(CHANNELS.maintenanceSaveBackupAs, async () => {
    const { backup } = getContext()
    const stamp = new Date()
      .toISOString()
      .slice(0, 16)
      .replace(/[-:T]/g, '')
      .replace(/(\d{8})(\d{6})/, '$1_$2')
    const result = await dialog.showSaveDialog({
      title: 'Guardar respaldo de datos',
      defaultPath: path.join(os.homedir(), 'Downloads', `Barber Pro respaldo ${stamp}.zip`),
      filters: [{ name: 'Respaldo de Barber Pro', extensions: ['zip'] }]
    })
    // Cancelar no es un error: se devuelve ok sin ruta para que la UI no avise.
    if (result.canceled || !result.filePath) return ok({ cancelled: true, path: '' })
    try {
      // Se crea en la carpeta de respaldos y se copia al destino elegido.
      const temporal = backup.backupFull('respaldo')
      fs.mkdirSync(path.dirname(result.filePath), { recursive: true })
      fs.copyFileSync(temporal, result.filePath)
      return ok({ path: result.filePath })
    } catch (error) {
      return fail(`No se pudo guardar el respaldo: ${messageOf(error)}`)
    }
  })

  ipcMain.handle(CHANNELS.maintenanceRestoreFull, (_event, payload: { path: string }) => {
    const { backup } = getContext()
    try {
      // La restauración se autoriza con la clave maestra desde el login.
      db.close()
      backup.restoreFull(payload.path)
      db.reopen(databasePath())
      return ok({
        restored: path.basename(payload.path),
        message:
          'Copia completa restaurada (datos, configuración y credenciales de ' +
          'acceso). Inicia sesión con el usuario restaurado.'
      })
    } catch (error) {
      return fail(`No se pudo restaurar la copia: ${messageOf(error)}`)
    }
  })

  ipcMain.handle(CHANNELS.maintenanceResetOperational, (_event, payload: { confirmation: string }) => {
    const { backup } = getContext()
    if ((payload.confirmation ?? '').trim().toUpperCase() !== 'BORRAR') {
      return fail('Escribe BORRAR para confirmar.')
    }
    let backupName = ''
    try {
      backupName = path.basename(backup.backupNow('pre_reset_parcial'))
    } catch (error) {
      return fail(`No se pudo crear el respaldo previo: ${messageOf(error)}`)
    }
    try {
      const counts = resetOperationalData()
      const total = Object.values(counts).reduce((sum, value) => sum + value, 0)
      return ok({
        backup: backupName,
        deleted: total,
        message:
          `Datos operativos borrados (${total} registros). Respaldo previo: ${backupName}`
      })
    } catch (error) {
      return fail(`Error al restablecer (no se aplicaron cambios): ${messageOf(error)}`)
    }
  })

  ipcMain.handle(CHANNELS.maintenanceResetEverything, (_event, payload: { confirmation: string }) => {
    const { backup, settings, security } = getContext()
    if ((payload.confirmation ?? '').trim().toUpperCase() !== 'REINICIAR') {
      return fail('Escribe REINICIAR para confirmar.')
    }
    let backupName = ''
    try {
      // Copia COMPLETA: incluye credenciales, para poder restaurar el usuario
      // después de borrar todo (si no, el acceso quedaría perdido).
      backupName = path.basename(backup.backupFull('pre_reset_total'))
    } catch (error) {
      return fail(`No se pudo crear el respaldo previo: ${messageOf(error)}`)
    }
    try {
      const counts = factoryReset(settings)
      security.resetAllCredentials()
      const total = Object.values(counts).reduce((sum, value) => sum + value, 0)
      return ok({
        backup: backupName,
        deleted: total,
        message:
          `Se borró todo (${total} registros). Respaldo previo: ${backupName}. ` +
          'Puedes restaurarlo desde «Restaurar usuario» en el inicio de sesión.'
      })
    } catch (error) {
      return fail(`Error al restablecer (no se aplicaron cambios): ${messageOf(error)}`)
    }
  })

  ipcMain.handle(CHANNELS.maintenanceLoadDemo, safe(() => {
    const { settings } = getContext()
    if (hasDemoData()) {
      return fail('Ya hay datos cargados. Borra la informaci\u00f3n actual antes de volver a cargar la demo.')
    }
    const resumen = loadDemoData(settings)
    const total = Object.values(resumen).reduce((sum, value) => sum + value, 0)
    return ok({
      resumen,
      message: `Datos de demostración cargados (${total} registros). ` +
        'Puedes borrarlos con \u00abBorrar toda la informaci\u00f3n\u00bb cuando quieras.'
    })
  }))

  // ------------------------------------------------------------------
  // Clientes (ClientsController)
  // ------------------------------------------------------------------
  const {
    clients,
    barbers,
    services,
    appointments,
    cash,
    loyalty,
    notifications,
    reports,
    settings
  } = getContext()

  ipcMain.handle(CHANNELS.clientsSearch, (_event, payload: { query?: string }) =>
    clients.listClients(payload.query ?? '')
  )
  ipcMain.handle(CHANNELS.clientsDetail, (_event, payload: { clientId: number }) => {
    const client = clients.getClient(payload.clientId)
    if (!client) return fail('Cliente no encontrado.')
    return ok({
      client,
      history: clients.history(payload.clientId),
      sales: clients.salesHistory(payload.clientId),
      loyalty: clients.loyaltyHistory(payload.clientId)
    })
  })
  ipcMain.handle(CHANNELS.clientsSave, safe((payload: { id?: number | null; name: string; phone?: string; notes?: string }) => {
    if (payload.id) {
      return ok({
        client: clients.updateClient(
          Number(payload.id),
          payload.name,
          payload.phone ?? '',
          payload.notes ?? ''
        )
      })
    }
    return ok({
      client: clients.createClient(payload.name, payload.phone ?? '', payload.notes ?? '')
    })
  }))
  ipcMain.handle(CHANNELS.clientsRemove, safe((payload: { clientId: number }) => {
    clients.deleteClient(payload.clientId)
    return ok()
  }))

  // ------------------------------------------------------------------
  // Barberos (BarbersController)
  // ------------------------------------------------------------------
  ipcMain.handle(CHANNELS.barbersList, (_event, payload: { includeInactive?: boolean }) =>
    barbers.listBarbers(payload.includeInactive ?? true)
  )
  ipcMain.handle(CHANNELS.barbersSave, safe((payload: Record<string, unknown>) =>
    ok({ barber: barbers.saveBarber(payload) })
  ))
  ipcMain.handle(CHANNELS.barbersSetActive, safe((payload: { barberId: number; active: boolean }) => {
    barbers.setActive(payload.barberId, payload.active)
    return ok()
  }))
  ipcMain.handle(CHANNELS.barbersRemove, safe((payload: { barberId: number }) => {
    barbers.deleteBarber(payload.barberId)
    return ok()
  }))
  ipcMain.handle(CHANNELS.barbersStats, () => barbers.statsAll())
  ipcMain.handle(CHANNELS.barbersDailyHistory, (_event, payload: { barberId: number; days?: number }) =>
    barbers.dailyHistory(Number(payload.barberId), Number(payload.days ?? 14))
  )

  // ------------------------------------------------------------------
  // Servicios (ServicesController)
  // ------------------------------------------------------------------
  ipcMain.handle(CHANNELS.servicesList, (_event, payload: { includeInactive?: boolean }) =>
    services.listServices(payload.includeInactive ?? true)
  )
  ipcMain.handle(CHANNELS.servicesSave, safe((payload: Record<string, unknown>) =>
    ok({ service: services.saveService(payload) })
  ))
  ipcMain.handle(CHANNELS.servicesSetActive, safe((payload: { serviceId: number; active: boolean }) => {
    services.setActive(payload.serviceId, payload.active)
    return ok()
  }))
  ipcMain.handle(CHANNELS.servicesRemove, safe((payload: { serviceId: number }) => {
    services.deleteService(payload.serviceId)
    return ok()
  }))

  // ------------------------------------------------------------------
  // Citas (AppointmentsController)
  // ------------------------------------------------------------------
  ipcMain.handle(CHANNELS.appointmentsListDay, (_event, payload: { day: string }) =>
    appointments.listDay(payload.day)
  )
  ipcMain.handle(CHANNELS.appointmentsListRange, (_event, payload: { start: string; end: string }) =>
    appointments.listRange(payload.start, payload.end)
  )
  ipcMain.handle(CHANNELS.appointmentsUpcoming, (_event, payload: { limit?: number }) =>
    appointments.listUpcoming(payload.limit ?? 8)
  )
  ipcMain.handle(CHANNELS.appointmentsMonthCounts, (_event, payload: { year: number; month: number }) =>
    appointments.monthCounts(payload.year, payload.month)
  )
  ipcMain.handle(CHANNELS.appointmentsDetail, (_event, payload: { appointmentId: number }) => {
    const appointment = appointments.get(payload.appointmentId)
    if (!appointment) return fail('La cita no existe.')
    return ok({ appointment })
  })
  ipcMain.handle(CHANNELS.appointmentsCreate, safe((payload: {
    clientId?: number | null
    newClientName?: string
    newClientPhone?: string
    serviceIds: number[]
    barberId: number
    date: string
    time: string
    notes?: string
    discount?: number
  }) => {
    let clientId = payload.clientId ? Number(payload.clientId) : 0
    if (!clientId && String(payload.newClientName ?? '').trim()) {
      const client = clients.createClient(
        String(payload.newClientName ?? ''),
        String(payload.newClientPhone ?? '')
      )
      clientId = client.id
    }
    const appointment = appointments.create(
      clientId,
      Number(payload.barberId),
      (payload.serviceIds ?? []).map((value) => Number(value)),
      payload.date,
      payload.time,
      payload.notes ?? '',
      Number(payload.discount ?? 0)
    )
    return ok({ appointment })
  }))
  ipcMain.handle(CHANNELS.appointmentsReschedule, safe((payload: { appointmentId: number; date: string; time: string }) =>
    ok({ appointment: appointments.reschedule(payload.appointmentId, payload.date, payload.time) })
  ))
  ipcMain.handle(CHANNELS.appointmentsSetStatus, safe((payload: { appointmentId: number; status: string }) =>
    ok({ appointment: appointments.setStatus(payload.appointmentId, payload.status) })
  ))
  ipcMain.handle(CHANNELS.appointmentsRemove, safe((payload: { appointmentId: number }) => {
    appointments.delete(payload.appointmentId)
    return ok()
  }))

  // ------------------------------------------------------------------
  // Caja (CashController)
  // ------------------------------------------------------------------
  ipcMain.handle(CHANNELS.cashCurrentSession, () => cash.currentSession())
  ipcMain.handle(CHANNELS.cashOpenSession, safe((payload: { initialFund: number; openedBy?: string }) =>
    ok({ session: cash.openSession(payload.initialFund, payload.openedBy ?? '') })
  ))
  ipcMain.handle(CHANNELS.cashCloseSession, safe((payload: { counted: number; closedBy?: string; note?: string }) =>
    ok({ session: cash.closeSession(payload.counted, payload.closedBy ?? '', payload.note ?? '') })
  ))
  ipcMain.handle(CHANNELS.cashSummary, () => cash.cutSummary())
  ipcMain.handle(CHANNELS.cashAddMovement, safe((payload: { type: string; concept: string; amount: number; method?: string }) =>
    ok({ movement: cash.addMovement(payload.type, payload.concept, payload.amount, payload.method ?? 'cash') })
  ))
  ipcMain.handle(CHANNELS.cashSalesHistory, (_event, payload: { limit?: number }) =>
    cash.salesHistory(payload.limit ?? 100)
  )
  ipcMain.handle(CHANNELS.cashSessionsHistory, () => cash.sessionsHistory())
  ipcMain.handle(CHANNELS.cashSaleDetail, (_event, payload: { saleId: number }) => {
    const sale = cash.getSale(payload.saleId)
    if (!sale) return fail('La venta no existe.')
    return ok({ sale })
  })
  ipcMain.handle(
    CHANNELS.cashCheckout,
    safe((payload: {
      items: Parameters<typeof cash.checkout>[0]
      payment_method: string
      client_id?: number | null
      discount?: number
      reward_id?: number | null
      paid?: number | null
      appointment_id?: number | null
      barber_id?: number | null
    }) => {
      let sale
      try {
        sale = cash.checkout(
          payload.items,
          payload.payment_method,
          payload.client_id ?? null,
          payload.discount ?? 0,
          payload.reward_id ?? null,
          payload.paid ?? null,
          payload.appointment_id ?? null,
          payload.barber_id ?? null
        )
      } catch (error) {
        return fail(`No se pudo registrar la venta: ${messageOf(error)}`)
      }
      // Impresión automática del ticket (como en el cobro central de Python).
      let printed = false
      let printMessage = ''
      try {
        const client = sale.client_id ? clients.getClient(Number(sale.client_id)) : null
        const payloadSale: TicketSale = { ...sale }
        if (client) payloadSale.points_balance = client.points
        const text = buildSaleTicketText(payloadSale, settings)
        const result = printerManager().printSaleTicket(text, resolveLogoPath())
        printed = result.ok
        printMessage = result.message
      } catch (error) {
        printed = false
        printMessage = `La venta se registró, pero no se imprimió el ticket: ${messageOf(error)}`
      }
      return ok({ sale, printed, print_message: printMessage })
    })
  )

  // ------------------------------------------------------------------
  // Fidelidad (LoyaltyController)
  // ------------------------------------------------------------------
  ipcMain.handle(CHANNELS.loyaltyConfig, () => loyalty.getConfig())
  ipcMain.handle(CHANNELS.loyaltySaveConfig, safe((payload: Record<string, unknown>) =>
    ok({ config: loyalty.updateConfig(payload) })
  ))
  ipcMain.handle(CHANNELS.loyaltyRewards, (_event, payload: { includeInactive?: boolean }) =>
    loyalty.listRewards(payload.includeInactive ?? true)
  )
  ipcMain.handle(CHANNELS.loyaltySaveReward, safe((payload: Record<string, unknown>) =>
    ok({ reward: loyalty.saveReward(payload) })
  ))
  ipcMain.handle(CHANNELS.loyaltyDeleteReward, (_event, payload: { rewardId: number }) => {
    loyalty.deleteReward(payload.rewardId)
    return ok()
  })
  ipcMain.handle(CHANNELS.loyaltySetRewardActive, (_event, payload: { rewardId: number; active: boolean }) => {
    loyalty.setRewardActive(payload.rewardId, payload.active)
    return ok()
  })
  ipcMain.handle(CHANNELS.loyaltyHistory, (_event, payload: { clientId: number }) =>
    loyalty.history(payload.clientId)
  )
  ipcMain.handle(CHANNELS.loyaltyTopClients, () => loyalty.topClients())

  // ------------------------------------------------------------------
  // Notificaciones (NotificationsController)
  // ------------------------------------------------------------------
  ipcMain.handle(CHANNELS.notificationsList, (_event, payload: { unreadOnly?: boolean }) => {
    try {
      notifications.generateReminders()
    } catch {
      /* igual que Python: los errores se ignoran */
    }
    return notifications.list(payload.unreadOnly ?? false)
  })
  ipcMain.handle(CHANNELS.notificationsUnreadCount, () => {
    try {
      notifications.generateReminders()
    } catch {
      /* ignorar */
    }
    return notifications.unreadCount()
  })
  ipcMain.handle(CHANNELS.notificationsMarkRead, (_event, payload: { notificationId: number }) => {
    notifications.markRead(payload.notificationId)
    return undefined
  })
  ipcMain.handle(CHANNELS.notificationsMarkAllRead, () => {
    notifications.markAllRead()
    return undefined
  })
  ipcMain.handle(CHANNELS.notificationsClearRead, () => notifications.clearRead())

  // ------------------------------------------------------------------
  // Reportes (ReportsController)
  // ------------------------------------------------------------------
  ipcMain.handle(CHANNELS.reportsSummary, (_event, payload: { period?: string }) =>
    reports.summary(payload.period || 'today')
  )
  ipcMain.handle(CHANNELS.reportsIncomeByDay, (_event, payload: { period?: string }) =>
    reports.incomeByDay(payload.period || '7d')
  )
  ipcMain.handle(CHANNELS.reportsTopServices, (_event, payload: { period?: string }) =>
    reports.topServices(payload.period || '30d')
  )
  ipcMain.handle(CHANNELS.reportsBarberRanking, (_event, payload: { period?: string }) =>
    reports.barberRanking(payload.period || 'month')
  )
  ipcMain.handle(CHANNELS.reportsAppointmentsByStatus, (_event, payload: { period?: string }) =>
    reports.appointmentsByStatus(payload.period || 'month')
  )
  ipcMain.handle(CHANNELS.reportsDashboard, () => ({
    ...reports.dashboard(),
    unread_notifications: notifications.unreadCount()
  }))

  // ------------------------------------------------------------------
  // Ajustes (SettingsController)
  // ------------------------------------------------------------------
  ipcMain.handle(CHANNELS.settingsGetValue, (_event, payload: { key: string }) =>
    settings.get(payload.key)
  )
  ipcMain.handle(CHANNELS.settingsSetValue, (_event, payload: { key: string; value: unknown }) => {
    try {
      settings.set(payload.key, payload.value)
      return true
    } catch {
      return false
    }
  })
  ipcMain.handle(CHANNELS.settingsBusinessProfile, () => {
    const s = settings
    return {
      name: s.get('business.name', ''),
      address: s.get('business.address', ''),
      phone: s.get('business.phone', ''),
      whatsapp: s.get('business.whatsapp', ''),
      email: s.get('business.email', ''),
      currency: s.get('business.currency', 'MXN'),
      currency_symbol: s.get('business.currency_symbol', '$'),
      open_time: s.get('business.open_time', '09:00'),
      lunch_out: s.get('business.lunch_out', '14:00'),
      lunch_in: s.get('business.lunch_in', '16:00'),
      close_time: s.get('business.close_time', '20:00'),
      time_format: s.get('business.time_format', '12'),
      default_duration: Number(s.get('business.default_duration', 30)),
      logo_path: resolveLogoPath() ?? ''
    }
  })
  ipcMain.handle(CHANNELS.settingsSaveBusinessProfile, safe((payload: Record<string, unknown>) => {
    const name = String(payload.name ?? '').trim()
    if (!name) return fail('El nombre del negocio es obligatorio.')
    let duration = 30
    try {
      duration = Number.parseInt(String(payload.default_duration ?? 30), 10)
    } catch {
      duration = 30
    }
    if (!Number.isFinite(duration)) duration = 30
    duration = Math.max(5, duration)
    settings.update({
      'business.configured': true,
      'business.name': name,
      'business.address': String(payload.address ?? '').trim(),
      'business.phone': String(payload.phone ?? '').trim(),
      'business.whatsapp': String(payload.whatsapp ?? '').trim(),
      'business.email': String(payload.email ?? '').trim(),
      'business.currency': String(payload.currency ?? 'MXN').trim() || 'MXN',
      'business.currency_symbol': String(payload.currency_symbol ?? '$').trim() || '$',
      'business.open_time': String(payload.open_time ?? '09:00').trim(),
      'business.lunch_out': String(payload.lunch_out ?? '14:00').trim(),
      'business.lunch_in': String(payload.lunch_in ?? '16:00').trim(),
      'business.close_time': String(payload.close_time ?? '20:00').trim(),
      'business.time_format': String(payload.time_format ?? '12') === '24' ? '24' : '12',
      'business.default_duration': duration
    })
    return ok()
  }))
  ipcMain.handle(CHANNELS.settingsTicketSettings, () => {
    const s = settings
    return {
      footer: s.get('ticket.footer', ''),
      header_note: s.get('ticket.header_note', ''),
      width_chars: Number(s.get('ticket.width_chars', 48)),
      printer_name: s.get('ticket.printer_name', ''),
      show_logo: Boolean(s.get('ticket.show_logo', true)),
      auto_cut: Boolean(s.get('ticket.auto_cut', true)),
      auto_print: Boolean(s.get('ticket.auto_print', true)),
      open_drawer: Boolean(s.get('ticket.open_drawer', false)),
      printers: listPrinters(true).map((printer) => printer.name)
    }
  })
  ipcMain.handle(CHANNELS.settingsSaveTicketSettings, safe((payload: Record<string, unknown>) => {
    const values: Record<string, unknown> = {}
    for (const key of ['footer', 'header_note', 'printer_name']) {
      if (key in payload) values[`ticket.${key}`] = String(payload[key] ?? '')
    }
    if ('width_chars' in payload) {
      let width = 48
      try {
        width = Number.parseInt(String(payload.width_chars), 10)
      } catch {
        width = 48
      }
      if (!Number.isFinite(width)) width = 48
      values['ticket.width_chars'] = width <= 40 ? 32 : 48
    }
    for (const key of ['show_logo', 'auto_cut', 'auto_print', 'open_drawer']) {
      if (key in payload) values[`ticket.${key}`] = Boolean(payload[key])
    }
    settings.update(values)
    return ok()
  }))
  ipcMain.handle(CHANNELS.settingsTicketPreview, () =>
    buildTestTicketText(settings)
  )
  ipcMain.handle(CHANNELS.settingsTestPrint, () => {
    const result = printerManager().printSaleTicket(
      buildTestTicketText(settings),
      resolveLogoPath()
    )
    return { ok: result.ok, message: result.message }
  })
  ipcMain.handle(CHANNELS.settingsPrintSale, (_event, payload: { saleId: number }) => {
    const sale = cash.getSale(payload.saleId)
    if (!sale) return fail('La venta no existe.')
    const client = sale.client_id ? clients.getClient(Number(sale.client_id)) : null
    const body: TicketSale = { ...sale }
    if (client) body.points_balance = client.points
    const text = buildSaleTicketText(body, settings)
    const result = printerManager().printSaleTicket(text, resolveLogoPath())
    return { ok: result.ok, message: result.message }
  })
  ipcMain.handle(CHANNELS.settingsSaleTicketText, (_event, payload: { saleId: number }) => {
    const sale = cash.getSale(payload.saleId)
    if (!sale) return ''
    return buildSaleTicketText(sale as never, settings)
  })
  ipcMain.handle(CHANNELS.settingsSetLogoFromPath, safe((payload: { sourcePath: string }) => {
    const src = path.resolve(payload.sourcePath)
    if (!fs.existsSync(src)) return fail('El archivo de imagen no existe.')
    const directory = imagesDir()
    fs.mkdirSync(directory, { recursive: true })
    const dest = path.join(directory, `logo${path.extname(src).toLowerCase() || '.png'}`)
    try {
      fs.copyFileSync(src, dest)
    } catch (error) {
      return fail(`No se pudo copiar el logotipo: ${messageOf(error)}`)
    }
    settings.set('business.logo_path', portablePath(dest))
    return ok({ path: dest })
  }))

  // ------------------------------------------------------------------
  // WhatsApp (WhatsAppController)
  // ------------------------------------------------------------------
  ipcMain.handle(CHANNELS.whatsappAppointmentMessage, (_event, payload: { appointmentId: number; kind: string; clientPhone?: string }) => {
    const appt = appointments.get(payload.appointmentId)
    if (!appt) return ''
    const template =
      payload.kind === 'reminder'
        ? String(settings.get('whatsapp.reminder_template', ''))
        : String(settings.get('whatsapp.confirm_template', ''))
    const start = String(appt.starts_at ?? '')
    // El número al que se enviará: primero el que dejó en las notas, luego el
    // teléfono registrado del cliente.
    const phone = resolveTargetPhone(appt.notes, appt.client_phone, payload.clientPhone)
    const minutes = Math.max(
      0,
      Math.round(
        (new Date(String(appt.ends_at ?? '').replace(' ', 'T')).getTime() -
          new Date(start.replace(' ', 'T')).getTime()) /
          60_000
      )
    )
    const values: Record<string, string> = {
      cliente: appt.client_name || 'cliente',
      negocio: String(settings.get('business.name', 'Barber Pro')),
      fecha: start.slice(0, 10),
      hora: start.slice(11, 16),
      servicio: appt.services || 'servicio',
      barbero: appt.barber_name || '',
      precio: `$${Number(appt.price ?? 0).toFixed(2)}`,
      duracion: minutes > 0 ? `${minutes} min` : '',
      direccion: String(settings.get('business.address', '')),
      telefono_negocio: String(settings.get('business.phone', '')),
      telefono: phone
    }
    return renderTemplate(template, values)
  })
  ipcMain.handle(CHANNELS.whatsappOpenChat, (_event, payload: { phone: string; message: string }) => {
    try {
      // App de escritorio si está instalada; si no, WhatsApp Web.
      const url = whatsappUrl(
        payload.phone,
        payload.message,
        String(settings.get('whatsapp.country_code', '52'))
      )
      void shell.openExternal(url)
      return true
    } catch {
      return false
    }
  })
  ipcMain.handle(CHANNELS.whatsappConfig, () => ({
    country_code: String(settings.get('whatsapp.country_code', '52')),
    confirm_template: String(settings.get('whatsapp.confirm_template', '')),
    reminder_template: String(settings.get('whatsapp.reminder_template', ''))
  }))
  ipcMain.handle(CHANNELS.whatsappSaveConfig, safe((payload: Record<string, unknown>) => {
    const values: Record<string, unknown> = {}
    if ('country_code' in payload) {
      values['whatsapp.country_code'] = String(payload.country_code).trim() || '52'
    }
    if ('confirm_template' in payload) {
      values['whatsapp.confirm_template'] = String(payload.confirm_template)
    }
    if ('reminder_template' in payload) {
      values['whatsapp.reminder_template'] = String(payload.reminder_template)
    }
    settings.update(values)
    return ok()
  }))
}