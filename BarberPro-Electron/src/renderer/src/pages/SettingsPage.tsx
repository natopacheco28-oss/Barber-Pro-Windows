/** Ajustes: negocio, ticket e impresora, recordatorios y plantillas de WhatsApp. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { digitsOnly } from '../lib/format'
import { HourField } from '../components/HourField'
import { useSession } from '../state/SessionContext'
import { APP_VERSION } from '@shared/constants'
import { Button, Field, Modal, SectionCard, Select, Switch, TextArea, TextInput } from '../components/ui'

/** Aviso propio de la página (auto-ocultado a los 3.5 s, como el Rectangle QML). */
interface SettingsToast {
  text: string
  isError: boolean
}

/** Opciones del ancho de papel (valor = columnas). */
const PAPER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '32', label: '58 mm (32 columnas)' },
  { value: '48', label: '80 mm (48 columnas)' }
]

const NO_PRINTER = '(predeterminada de Windows)'

type SettingsTab = 'business' | 'ticket' | 'backups' | 'notifications' | 'about'

const SETTINGS_TABS: Array<{ id: SettingsTab; label: string; icon: string }> = [
  { id: 'business', label: 'Datos del negocio', icon: '🏪' },
  { id: 'ticket', label: 'Ticket e impresora', icon: '🖨️' },
  { id: 'backups', label: 'Respaldos', icon: '💾' },
  { id: 'notifications', label: 'Notificaciones y WhatsApp', icon: '🔔' },
  { id: 'about', label: 'Acerca de', icon: 'ℹ️' }
]

export function SettingsPage(): React.JSX.Element {
  const { refreshBusinessName } = useSession()

  // Negocio
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [phone, setPhone] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [email, setEmail] = useState('')
  const [currency, setCurrency] = useState('MXN')
  const [openTime, setOpenTime] = useState('09:00')
  const [lunchOut, setLunchOut] = useState('14:00')
  const [lunchIn, setLunchIn] = useState('16:00')
  const [closeTime, setCloseTime] = useState('20:00')
  const [timeFormat, setTimeFormat] = useState('12')
  const [duration, setDuration] = useState('30')
  const [logoUrl, setLogoUrl] = useState('')

  // Ticket e impresora
  const [widthChars, setWidthChars] = useState(48)
  const [printers, setPrinters] = useState<string[]>([])
  const [printerName, setPrinterName] = useState('')
  const [headerNote, setHeaderNote] = useState('')
  const [footer, setFooter] = useState('')
  const [showLogo, setShowLogo] = useState(true)
  const [autoCut, setAutoCut] = useState(true)

  // Notificaciones y recordatorios
  const [remindersEnabled, setRemindersEnabled] = useState(true)
  const [reminderMinutes, setReminderMinutes] = useState('60')

  // WhatsApp
  const [countryCode, setCountryCode] = useState('52')
  const [confirmTemplate, setConfirmTemplate] = useState('')
  const [reminderTemplate, setReminderTemplate] = useState('')

  // Diálogos
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewText, setPreviewText] = useState('')
  const [printOpen, setPrintOpen] = useState(false)
  const [printMessage, setPrintMessage] = useState('')
  const [printOk, setPrintOk] = useState(true)

  // Pestañas: cada bloque de ajustes se muestra por separado, sin scroll.
  const [tab, setTab] = useState<SettingsTab>('business')

  // Respaldos
  const [backupBusy, setBackupBusy] = useState(false)
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [restoreStep, setRestoreStep] = useState<'key' | 'choose'>('key')
  const [restoreMaster, setRestoreMaster] = useState('')
  const [restorePath, setRestorePath] = useState('')
  const [restoreError, setRestoreError] = useState('')
  const [restoreBusy, setRestoreBusy] = useState(false)

  // Aviso propio
  const [toast, setToast] = useState<SettingsToast | null>(null)
  const toastTimer = useRef<number | null>(null)

  const showToast = useCallback((text: string, isError: boolean): void => {
    setToast({ text, isError })
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3500)
  }, [])

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    },
    []
  )

  /** Carga todos los ajustes desde el backend y rellena los campos. */
  const load = useCallback(async (): Promise<void> => {
    const profile = await api.settings.businessProfile()
    const ticket = await api.settings.ticketSettings()
    const [remindersOn, minutes, whatsapp] = await Promise.all([
      api.settings.getValue('notifications.reminders_enabled'),
      api.settings.getValue('notifications.reminder_minutes'),
      api.whatsapp.config()
    ])

    setName(profile.name || '')
    setAddress(profile.address || '')
    setPhone(profile.phone || '')
    setWhatsapp(profile.whatsapp || '')
    setEmail(profile.email || '')
    setCurrency(profile.currency || 'MXN')
    setOpenTime(profile.open_time || '09:00')
    setLunchOut(profile.lunch_out || '14:00')
    setLunchIn(profile.lunch_in || '16:00')
    setCloseTime(profile.close_time || '20:00')
    setTimeFormat(profile.time_format === '24' ? '24' : '12')
    setDuration(String(profile.default_duration || 30))

    setHeaderNote(ticket.header_note || '')
    setFooter(ticket.footer || '')
    setWidthChars(ticket.width_chars === 32 ? 32 : 48)
    setShowLogo(ticket.show_logo === true)
    setAutoCut(ticket.auto_cut !== false)
    setPrinters(ticket.printers ?? [])
    setPrinterName(
      ticket.printers && ticket.printers.length > 0 && ticket.printers.includes(ticket.printer_name)
        ? ticket.printer_name
        : (ticket.printers?.[0] ?? '')
    )

    setRemindersEnabled(remindersOn !== false)
    setReminderMinutes(String(Number(minutes) || 60))

    setCountryCode(whatsapp.country_code || '52')
    setConfirmTemplate(whatsapp.confirm_template || '')
    setReminderTemplate(whatsapp.reminder_template || '')

    setLogoUrl('')
    if (profile.logo_path) {
      try {
        setLogoUrl(await api.system.readImage(profile.logo_path))
      } catch {
        setLogoUrl('')
      }
    }
  }, [])

  useEffect(() => {
    void load().catch(() => undefined)
  }, [load])

  // --- Acciones -----------------------------------------------------------

  const changeLogo = async (): Promise<void> => {
    const picked = await api.system.pickImage()
    if (!picked.ok || !picked.path) {
      showToast(picked.error || 'No se pudo abrir el selector de imágenes.', true)
      return
    }
    const result = await api.settings.setLogoFromPath(picked.path)
    if (!result.ok) {
      showToast(result.error || 'No se pudo copiar el logotipo.', true)
      return
    }
    showToast('Logotipo actualizado.', false)
    await load()
  }

  const saveBusiness = async (): Promise<void> => {
    const result = await api.settings.saveBusinessProfile({
      name,
      address,
      phone,
      whatsapp,
      email,
      currency,
      open_time: openTime,
      lunch_out: lunchOut,
      lunch_in: lunchIn,
      close_time: closeTime,
      time_format: timeFormat,
      default_duration: Number.parseInt(duration, 10) || 30
    })
    if (!result.ok) {
      showToast(result.error || 'No se pudieron guardar los datos.', true)
      return
    }
    showToast('Datos guardados.', false)
    await load()
    await refreshBusinessName()
  }

  const saveTicket = async (): Promise<void> => {
    const selected = printers.length > 0 ? printerName : ''
    const result = await api.settings.saveTicketSettings({
      footer,
      header_note: headerNote,
      width_chars: widthChars,
      printer_name: selected,
      show_logo: showLogo,
      auto_cut: autoCut
    })
    if (!result.ok) {
      showToast(result.error || 'No se pudo guardar el ticket.', true)
      return
    }
    showToast('Ticket guardado.', false)
  }

  const openPreview = async (): Promise<void> => {
    setPreviewText(await api.settings.ticketPreview())
    setPreviewOpen(true)
  }

  const testPrint = async (): Promise<void> => {
    const result = await api.settings.testPrint()
    setPrintOk(result.ok)
    setPrintMessage(result.message || '')
    setPrintOpen(true)
  }

  const saveReminders = async (): Promise<void> => {
    await api.settings.setValue('notifications.reminders_enabled', remindersEnabled)
    await api.settings.setValue(
      'notifications.reminder_minutes',
      Number.parseInt(reminderMinutes, 10) || 60
    )
    showToast('Notificaciones guardadas.', false)
  }

  const saveTemplates = async (): Promise<void> => {
    const result = await api.whatsapp.saveConfig({
      country_code: countryCode,
      confirm_template: confirmTemplate,
      reminder_template: reminderTemplate
    })
    showToast(result.ok ? 'Plantillas guardadas.' : 'Error al guardar', !result.ok)
  }

  // --- Restauración de la copia completa ---------------------------------

  const openRestore = (): void => {
    setRestoreStep('key')
    setRestoreMaster('')
    setRestorePath('')
    setRestoreError('')
    setRestoreOpen(true)
  }

  const checkRestoreMaster = async (): Promise<void> => {
    if (restoreBusy) return
    setRestoreBusy(true)
    setRestoreError('')
    try {
      const valid = await api.auth.verifyMaster(restoreMaster)
      if (!valid) {
        setRestoreError('La clave maestra no es correcta.')
        return
      }
      setRestoreStep('choose')
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : String(err))
    } finally {
      setRestoreBusy(false)
    }
  }

  const pickRestoreFile = async (): Promise<void> => {
    setRestoreBusy(true)
    setRestoreError('')
    try {
      const picked = await api.maintenance.pickBackupFile()
      if (picked.path) setRestorePath(picked.path)
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : String(err))
    } finally {
      setRestoreBusy(false)
    }
  }

  const runRestore = async (): Promise<void> => {
    if (restoreBusy || !restorePath) return
    setRestoreBusy(true)
    setRestoreError('')
    try {
      const result = await api.maintenance.restoreFull(restorePath)
      if (!result.ok) {
        setRestoreError(result.error ?? 'No se pudo restaurar la copia.')
        return
      }
      setRestoreOpen(false)
      showToast('Copia restaurada. Inicia sesión de nuevo.', false)
      window.setTimeout(() => window.location.reload(), 900)
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : String(err))
    } finally {
      setRestoreBusy(false)
    }
  }

  const printerOptions = printers.length > 0 ? printers : [NO_PRINTER]
  const printerValue = printers.length > 0 ? printerName : NO_PRINTER

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex shrink-0 items-center justify-between gap-3">
        <h1 className="text-[20px] font-bold tracking-[-0.02em] text-bp-text">Ajustes</h1>
        <span className="text-[11px] text-bp-textSecondary">
          Selecciona una sección para configurarla
        </span>
      </div>

      {/* Pestañas: una función por pantalla, sin desplazamiento */}
      <div className="flex shrink-0 flex-wrap gap-2" role="tablist" aria-label="Secciones de ajustes">
        {SETTINGS_TABS.map((item) => {
          const active = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-tab={item.id}
              onClick={() => setTab(item.id)}
              className={[
                'inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[12px]',
                active
                  ? 'border-transparent bg-bp-accent font-bold text-white shadow-card'
                  : 'border-bp-border bg-white font-semibold text-bp-textSecondary hover:border-bp-accent/40 hover:bg-bp-accentSoft hover:text-bp-accentDeep'
              ].join(' ')}
            >
              <span aria-hidden="true">{item.icon}</span>
              {item.label}
            </button>
          )
        })}
      </div>

      <div className="mx-auto flex h-full min-h-0 w-full max-w-[900px] flex-1 flex-col">
        {/* ------- Datos del negocio ------- */}
        {tab === 'business' ? (
        // La tarjeta se desplaza si la ventana es pequeña: así el horario
        // siempre es alcanzable, nunca queda cortado.
        <SectionCard
          title="Datos del negocio"
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-0.5">
          <div className="mb-2.5 flex flex-wrap items-center gap-2.5 rounded-[14px] border border-bp-border/70 bg-bp-surfaceAlt/50 p-2">
            <div className="flex h-[52px] w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-bp-accentSoft ring-1 ring-bp-accent/15">
              {logoUrl ? (
                <img src={logoUrl} alt="" className="h-full w-full object-contain p-1.5" />
              ) : (
                <span className="text-[30px] leading-none text-bp-accent">✂</span>
              )}
            </div>
            <div className="flex flex-col items-start gap-1.5">
              <Button variant="subtle" className="h-9" onClick={() => void changeLogo()}>
                Cambiar logotipo…
              </Button>
              <span className="text-[11px] text-bp-textSecondary">
                PNG o JPG. Se imprimirá en blanco y negro.
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Field label="Nombre comercial *">
              <TextInput value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Teléfono">
              <TextInput value={phone} onChange={(event) => setPhone(event.target.value)} />
            </Field>
            <Field label="WhatsApp">
              <TextInput value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)} />
            </Field>
            <Field label="Correo">
              <TextInput value={email} onChange={(event) => setEmail(event.target.value)} />
            </Field>
            <Field className="col-span-2" label="Dirección">
              <TextInput value={address} onChange={(event) => setAddress(event.target.value)} />
            </Field>
            <Field label="Moneda (MXN)">
              <TextInput value={currency} onChange={(event) => setCurrency(event.target.value)} />
            </Field>
            <div className="col-span-2 flex flex-col gap-2 rounded-[12px] bg-bp-surfaceAlt/60 px-2.5 py-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-[11px] font-bold text-bp-textSecondary">Horario</span>
                <label className="flex items-center gap-1.5 text-[11px] text-bp-textSecondary">
                  <input
                    type="radio"
                    name="formato-hora"
                    checked={timeFormat === '12'}
                    onChange={() => setTimeFormat('12')}
                  />
                  12 h (a. m./p. m.)
                </label>
                <label className="flex items-center gap-1.5 text-[11px] text-bp-textSecondary">
                  <input
                    type="radio"
                    name="formato-hora"
                    checked={timeFormat === '24'}
                    onChange={() => setTimeFormat('24')}
                  />
                  24 h
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <Field label="Apertura">
                  <HourField
                    value={openTime}
                    timeFormat={timeFormat}
                    onChange={setOpenTime}
                    placeholder="9:00 a. m."
                  />
                </Field>
                <Field label="Salida a comer">
                  <HourField
                    value={lunchOut}
                    timeFormat={timeFormat}
                    onChange={setLunchOut}
                    placeholder="2:00 p. m."
                  />
                </Field>
                <Field label="Regreso de comer">
                  <HourField
                    value={lunchIn}
                    timeFormat={timeFormat}
                    onChange={setLunchIn}
                    placeholder="4:00 p. m."
                  />
                </Field>
                <Field label="Cierre">
                  <HourField
                    value={closeTime}
                    timeFormat={timeFormat}
                    onChange={setCloseTime}
                    placeholder="8:00 p. m."
                  />
                </Field>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span className="text-[11px] text-bp-textSecondary">Duración por defecto (min)</span>
                <TextInput
                  className="w-[70px]"
                  value={duration}
                  inputMode="numeric"
                  onChange={(event) => setDuration(digitsOnly(event.target.value))}
                />
              </div>
            </div>
          </div>

          <div className="mt-3 flex shrink-0 justify-end">
            <Button className="h-10" onClick={() => void saveBusiness()}>
              Guardar datos del negocio
            </Button>
          </div>
          </div>
        </SectionCard>
        ) : null}

        {/* ------- Ticket e impresora térmica ------- */}
        {tab === 'ticket' ? (
        <SectionCard title="Ticket e impresora térmica">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Ancho de papel">
              <Select
                value={String(widthChars)}
                onChange={(event) => setWidthChars(Number(event.target.value))}
              >
                {PAPER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Impresora">
              <Select
                value={printerValue}
                onChange={(event) => setPrinterName(event.target.value)}
              >
                {printerOptions.map((printer) => (
                  <option key={printer} value={printer}>
                    {printer}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="mt-3 flex flex-col gap-2.5">
            <Field label="Nota bajo el nombre del negocio (opcional)">
              <TextInput
                value={headerNote}
                onChange={(event) => setHeaderNote(event.target.value)}
              />
            </Field>
            <Field label="Mensaje al pie del ticket">
              <TextInput value={footer} onChange={(event) => setFooter(event.target.value)} />
            </Field>
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-3 rounded-[12px] bg-bp-surfaceAlt/60 px-2.5 py-2">
                <span className="text-[13px] font-medium text-bp-text">Imprimir logotipo</span>
                <Switch
                  checked={showLogo}
                  onChange={setShowLogo}
                  label="Imprimir logotipo"
                />
              </div>
              <div className="flex items-center justify-between gap-3 rounded-[12px] bg-bp-surfaceAlt/60 px-2.5 py-2">
                <span className="text-[13px] font-medium text-bp-text">
                  Corte automático de papel
                </span>
                <Switch checked={autoCut} onChange={setAutoCut} label="Corte automático de papel" />
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            <Button variant="subtle" className="h-9" onClick={() => void openPreview()}>
              Vista previa
            </Button>
            <Button variant="subtle" className="h-9" onClick={() => void testPrint()}>
              Imprimir prueba
            </Button>
            <Button className="h-10" onClick={() => void saveTicket()}>
              Guardar ticket
            </Button>
          </div>
        </SectionCard>
        ) : null}

        {/* ------- Respaldos ------- */}
        {tab === 'backups' ? (
        <SectionCard title="Respaldos">
          <p className="mb-3 rounded-[12px] bg-bp-surfaceAlt/60 px-3 py-2.5 text-[11px] leading-relaxed text-bp-textSecondary">
            El respaldo copia <b>absolutamente todos</b> los datos del programa:
            servicios, clientes, barberos, citas, caja, ventas, puntos,
            configuración del negocio, ticket, WhatsApp y las credenciales de
            acceso (usuario y contraseña). Elige dónde guardarlo. Para recuperar
            una copia usa el botón <b>Restaurar copia de seguridad</b> (pide la
            clave maestra porque la copia incluye tus credenciales).
          </p>
          <div className="flex flex-col gap-2.5">
            <Button
              className="h-12 w-full"
              disabled={backupBusy}
              onClick={() => {
                setBackupBusy(true)
                void api.maintenance
                  .saveBackupAs()
                  .then((result) => {
                    if (result.ok && !result.cancelled) {
                      showToast(`Respaldo guardado en: ${result.path ?? ''}`, false)
                    } else if (!result.ok) {
                      showToast(result.error ?? 'No se pudo guardar el respaldo.', true)
                    }
                  })
                  .catch(() => showToast('No se pudo guardar el respaldo.', true))
                  .finally(() => setBackupBusy(false))
              }}
            >
              {backupBusy ? 'Guardando…' : 'Respaldar datos'}
            </Button>
            <Button variant="subtle" className="h-12 w-full" onClick={openRestore}>
              Restaurar copia de seguridad
            </Button>
          </div>
        </SectionCard>
        ) : null}

        {/* ------- Notificaciones, recordatorios y WhatsApp ------- */}
        {tab === 'notifications' ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
        <SectionCard title="Notificaciones y recordatorios">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <div className="flex items-center gap-2.5">
              <span className="text-[13px] font-medium text-bp-text">Recordatorios de citas</span>
              <Switch
                checked={remindersEnabled}
                onChange={setRemindersEnabled}
                label="Recordatorios de citas"
              />
            </div>
            <span className="text-[11px] text-bp-textSecondary">
              Avisar con (minutos de anticipación):
            </span>
            <TextInput
              className="w-20"
              value={reminderMinutes}
              inputMode="numeric"
              onChange={(event) => setReminderMinutes(digitsOnly(event.target.value))}
            />
            <Button
              variant="subtle"
              className="ml-auto h-11"
              onClick={() => void saveReminders()}
            >
              Guardar
            </Button>
          </div>
        </SectionCard>

        <SectionCard title="WhatsApp (avisos de citas)">
          <p className="mb-3 rounded-[12px] bg-bp-surfaceAlt/60 px-2.5 py-2 text-[11px] leading-relaxed text-bp-textSecondary">
            Al crear una cita el programa abre WhatsApp con el mensaje listo: si tienes la
            aplicación de escritorio la abre directo con el número; si no, abre WhatsApp Web.
            El número se toma de las notas de la cita o del teléfono del cliente.
          </p>
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[11px] font-medium text-bp-textSecondary">Clave de país</span>
              <TextInput
                className="w-20"
                value={countryCode}
                inputMode="numeric"
                onChange={(event) => setCountryCode(digitsOnly(event.target.value))}
              />
            </div>
            <Field label="Plantilla de confirmación">
              <TextArea
                className="min-h-14"
                value={confirmTemplate}
                onChange={(event) => setConfirmTemplate(event.target.value)}
              />
            </Field>
            <Field label="Plantilla de recordatorio">
              <TextArea
                className="min-h-14"
                value={reminderTemplate}
                onChange={(event) => setReminderTemplate(event.target.value)}
              />
            </Field>
          </div>
          <div className="mt-4 flex shrink-0 justify-end">
            <Button className="h-12" onClick={() => void saveTemplates()}>
              Guardar plantillas
            </Button>
          </div>
        </SectionCard>
        </div>
        ) : null}

        {/* ------- Acerca de ------- */}
        {tab === 'about' ? (
        <SectionCard title="Acerca de" className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-y-auto px-2 py-2 text-center">
            <img
              src="./assets/logo.png"
              alt="Barber Pro"
              className="h-24 w-24 rounded-full border border-bp-border/70 bg-white object-contain p-1 shadow-card"
            />
            <div>
              <h2 className="text-[22px] font-bold tracking-[-0.02em] text-bp-text">Barber Pro</h2>
              <p className="mt-1 text-[12px] text-bp-textSecondary">
                Administración profesional de barberías · versión {APP_VERSION}
              </p>
            </div>
            <div className="rounded-[14px] border border-bp-border/70 bg-bp-surfaceAlt/60 px-5 py-4">
              <p className="text-[13px] font-bold leading-relaxed text-bp-text">
                Aplicación desarrollada por Nathanael Pacheco
              </p>
              <p className="mt-1.5 text-[12px] text-bp-textSecondary">
                Contáctanos al <b>986 110 7921</b>
              </p>
            </div>
            <p className="max-w-[420px] text-[11px] leading-relaxed text-bp-textSecondary">
              © 2026 Nathanael Pacheco. Todos los derechos reservados.
            </p>
          </div>
        </SectionCard>
        ) : null}
      </div>

      {/* ------- Restaurar copia de seguridad ------- */}
      <Modal
        open={restoreOpen}
        title="Restaurar copia de seguridad"
        onClose={() => setRestoreOpen(false)}
        width={480}
        footer={
          restoreStep === 'key' ? (
            <>
              <Button variant="subtle" onClick={() => setRestoreOpen(false)}>Cancelar</Button>
              <Button disabled={restoreBusy || !restoreMaster.trim()} onClick={() => void checkRestoreMaster()}>
                Verificar
              </Button>
            </>
          ) : (
            <>
              <Button variant="subtle" onClick={() => setRestoreOpen(false)}>Cancelar</Button>
              <Button variant="subtle" disabled={restoreBusy} onClick={() => void pickRestoreFile()}>
                Elegir copia…
              </Button>
              <Button disabled={restoreBusy || !restorePath} onClick={() => void runRestore()}>
                Restaurar
              </Button>
            </>
          )
        }
      >
        {restoreStep === 'key' ? (
          <div className="flex flex-col gap-2.5">
            <p className="text-[12px] leading-relaxed text-bp-textSecondary">
              La copia incluye tus credenciales de acceso. Escribe la clave maestra
              para continuar.
            </p>
            <Field label="Clave maestra">
              <TextInput
                type="password"
                value={restoreMaster}
                onChange={(event) => setRestoreMaster(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void checkRestoreMaster()
                }}
                autoFocus
              />
            </Field>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            <p className="text-[12px] leading-relaxed text-bp-textSecondary">
              Elige el archivo <b>.zip</b> de la copia. Se restaurarán todos los datos,
              la configuración y las credenciales; después tendrás que iniciar sesión
              de nuevo.
            </p>
            <div className="rounded-[12px] border border-bp-border bg-bp-surfaceAlt/60 px-3 py-2.5 text-[12px] text-bp-text">
              {restorePath || 'Ninguna copia seleccionada.'}
            </div>
          </div>
        )}
        {restoreError ? (
          <p className="mt-2.5 rounded-[10px] bg-bp-dangerSoft px-3 py-2 text-[12px] font-medium text-bp-danger">
            {restoreError}
          </p>
        ) : null}
      </Modal>

      {/* ------- Diálogos ------- */}
      <Modal
        open={previewOpen}
        title="Vista previa del ticket"
        onClose={() => setPreviewOpen(false)}
        width={420}
      >
        <TextArea
          readOnly
          value={previewText}
          className="h-[420px] resize-none border-bp-border/70 bg-bp-surfaceAlt font-mono text-[12px] leading-relaxed"
        />
      </Modal>

      <Modal
        open={printOpen}
        title="Imprimir prueba"
        onClose={() => setPrintOpen(false)}
        width={420}
      >
        <p
          className={`whitespace-pre-line text-[13px] leading-relaxed ${
            printOk ? 'text-bp-text' : 'text-bp-danger'
          }`}
        >
          {printMessage}
        </p>
      </Modal>

      {/* ------- Aviso propio ------- */}
      {toast ? (
        <div
          role="status"
          className={`bp-pop-in fixed bottom-16 left-1/2 z-100 flex h-11 -translate-x-1/2 items-center rounded-[12px] px-4 text-[13px] font-bold shadow-float ring-1 ${
            toast.isError
              ? 'bg-bp-dangerSoft text-bp-danger ring-bp-danger/20'
              : 'bg-bp-successSoft text-bp-success ring-bp-success/20'
          }`}
        >
          {toast.text}
        </div>
      ) : null}
    </div>
  )
}