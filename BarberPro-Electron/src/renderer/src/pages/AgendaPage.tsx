/**
 * Agenda: calendario mensual a la izquierda y citas del día a la derecha
 * (réplica de AgendaPage.qml).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { AppointmentDialog } from '../components/AppointmentDialog'
import { Button, EmptyState, IconButton, Modal, SectionCard, StatusBadge } from '../components/ui'
import { dateTimeOf, isoDate, money, monthLabelEs, timeOf } from '../lib/format'
import { resolveTargetPhone } from '@shared/whatsapp'
import type { AppointmentRow, AppointmentStatus } from '@shared/types'

/** Cabecera del calendario (lunes primero). */
const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

/** Estados desde los que se puede cancelar la cita. */
const CANCELLABLE: AppointmentStatus[] = ['scheduled', 'confirmed', 'in_progress']
/** Estados desde los que se puede marcar «No asistió». */
const NO_SHOWABLE: AppointmentStatus[] = ['scheduled', 'confirmed']

export function AgendaPage(props: {
  openNew: boolean
  onOpenNewHandled: () => void
}): React.JSX.Element {
  const { openNew, onOpenNewHandled } = props
  const [currentMonth, setCurrentMonth] = useState(() => new Date())
  const [selectedDay, setSelectedDay] = useState(() => isoDate(new Date()))
  const [dayAppointments, setDayAppointments] = useState<AppointmentRow[]>([])
  const [monthCounts, setMonthCounts] = useState<Record<string, number>>({})
  const [dialogOpen, setDialogOpen] = useState(false)
  const [detail, setDetail] = useState<AppointmentRow | null>(null)
  const [waMenuOpen, setWaMenuOpen] = useState(false)
  const [toast, setToast] = useState('')
  const toastTimer = useRef<number | null>(null)
  const handledNew = useRef(false)

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 3000)
  }, [])

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    },
    []
  )

  // Citas del día + días con citas del mes visible.
  const refresh = useCallback(() => {
    void (async () => {
      try {
        const [list, counts] = await Promise.all([
          api.appointments.listDay(selectedDay),
          api.appointments.monthCounts(currentMonth.getFullYear(), currentMonth.getMonth() + 1)
        ])
        setDayAppointments(list)
        setMonthCounts(counts)
      } catch {
        setDayAppointments([])
        setMonthCounts({})
      }
    })()
  }, [selectedDay, currentMonth])

  useEffect(() => {
    refresh()
  }, [refresh])

  // La prop openNew abre el diálogo una sola vez y se confirma el consumo.
  useEffect(() => {
    if (openNew && !handledNew.current) {
      handledNew.current = true
      setDialogOpen(true)
      onOpenNewHandled()
    } else if (!openNew) {
      handledNew.current = false
    }
  }, [openNew, onOpenNewHandled])

  const shiftMonth = (delta: number): void => {
    const next = new Date(currentMonth)
    next.setMonth(next.getMonth() + delta)
    next.setDate(1)
    setCurrentMonth(next)
  }

  const goToday = (): void => {
    const now = new Date()
    setCurrentMonth(now)
    setSelectedDay(isoDate(now))
  }

  const changeStatus = (appointment: AppointmentRow, status: AppointmentStatus): void => {
    void (async () => {
      try {
        const result = await api.appointments.setStatus(appointment.id, status)
        if (!result.ok) {
          showToast(result.error ?? 'No se pudo actualizar la cita.')
          return
        }
        setDetail(null)
        setWaMenuOpen(false)
        refresh()
      } catch (exception) {
        showToast(
          exception instanceof Error ? exception.message : 'No se pudo actualizar la cita.'
        )
      }
    })()
  }

  const sendWhatsApp = (appointment: AppointmentRow, kind: string): void => {
    // Primero el número que el cliente dejó en las notas; si no, el del cliente.
    const phone = resolveTargetPhone(appointment.notes, appointment.client_phone)
    setWaMenuOpen(false)
    void (async () => {
      try {
        const message = await api.whatsapp.appointmentMessage(appointment.id, kind, phone)
        if (!phone) {
          showToast('El cliente no tiene un teléfono válido.')
          return
        }
        const opened = await api.whatsapp.openChat(phone, message)
        if (!opened) showToast('El cliente no tiene un teléfono válido.')
      } catch {
        showToast('No se pudo abrir WhatsApp.')
      }
    })()
  }

  const year = currentMonth.getFullYear()
  const month = currentMonth.getMonth()
  const first = new Date(year, month, 1)
  const offset = (first.getDay() + 6) % 7 // lunes primero
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells: Array<number | null> = []
  for (let index = 0; index < offset; index += 1) cells.push(null)
  for (let day = 1; day <= daysInMonth; day += 1) cells.push(day)
  const todayIso = isoDate(new Date())

  return (
    <div className="flex h-full min-h-0 min-w-0 gap-3">
      {/* ---------- Panel izquierdo: calendario ---------- */}
      <div className="w-[372px] shrink-0">
        <SectionCard>
          <div className="flex items-center gap-2">
            <IconButton aria-label="Mes anterior" onClick={() => shiftMonth(-1)}>
              ‹
            </IconButton>
            <p className="min-w-0 flex-1 text-center text-[15px] font-bold text-bp-text">
              {monthLabelEs(year, month + 1)}
            </p>
            <IconButton aria-label="Mes siguiente" onClick={() => shiftMonth(1)}>
              ›
            </IconButton>
          </div>

          <div className="mt-3 grid grid-cols-7 gap-1">
            {WEEKDAYS.map((label, index) => (
              <span
                key={`${label}-${index}`}
                className="py-1 text-center text-[11px] font-bold text-bp-textSecondary"
              >
                {label}
              </span>
            ))}
            {cells.map((day, index) => {
              if (day === null) {
                return <span key={`empty-${index}`} className="h-[38px]" />
              }
              const iso = isoDate(new Date(year, month, day))
              const selected = iso === selectedDay
              const isToday = iso === todayIso
              const hasAppointments = (monthCounts[iso] ?? 0) > 0
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelectedDay(iso)}
                  className={[
                    'relative flex h-[38px] items-center justify-center rounded-[10px] text-[13px] text-bp-text',
                    selected
                      ? 'bg-bp-accent font-bold text-white shadow-card'
                      : 'hover:bg-bp-surfaceAlt',
                    isToday && !selected ? 'font-bold text-bp-accent' : ''
                  ].join(' ')}
                >
                  {day}
                  {hasAppointments ? (
                    <span className="absolute bottom-[3px] left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-bp-gold shadow-[0_0_0_3px_rgb(214_168_75/0.18)]" />
                  ) : null}
                </button>
              )
            })}
          </div>

          <Button variant="subtle" className="mt-3 w-full" onClick={goToday}>
            Hoy
          </Button>
        </SectionCard>
      </div>

      {/* ---------- Panel derecho: citas del día ---------- */}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-center gap-3">
          <h2 className="min-w-0 flex-1 truncate text-[20px] font-bold tracking-[-0.01em] text-bp-text">
            Citas del {selectedDay}
          </h2>
          <Button onClick={() => setDialogOpen(true)}>+ Nueva cita</Button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {dayAppointments.length === 0 ? (
            <EmptyState>Sin citas este día. Toca «+ Nueva cita» para agendar una.</EmptyState>
          ) : (
            <div className="bp-stagger flex flex-col gap-2.5">
              {dayAppointments.map((appointment) => (
                <article
                  key={appointment.id}
                  className="flex h-[74px] items-center gap-3.5 rounded-[16px] border border-bp-border/70 bg-white px-4 shadow-card"
                >
                  <span className="w-16 shrink-0 text-[20px] font-bold tracking-[-0.02em] text-bp-accent">
                    {timeOf(appointment.starts_at)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-bold text-bp-text">
                      {appointment.client_name || 'Cliente'}
                    </p>
                    <p className="truncate text-[11px] text-bp-textSecondary">
                      {appointment.services || ''}
                    </p>
                    <p className="truncate text-[11px] text-bp-textSecondary">
                      {(appointment.barber_name || 'Sin barbero') +
                        '  ·  ' +
                        money(appointment.price - appointment.discount)}
                    </p>
                  </div>
                  <StatusBadge status={appointment.status} />
                  <Button
                    variant="subtle"
                    className="h-9 shrink-0 px-3.5"
                    onClick={() => {
                      setDetail(appointment)
                      setWaMenuOpen(false)
                    }}
                  >
                    Ver
                  </Button>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      <AppointmentDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSaved={refresh}
      />

      {/* ---------- Diálogo de detalle «Cita» ---------- */}
      <Modal
        open={detail !== null}
        title="Cita"
        onClose={() => setDetail(null)}
        width={480}
        footer={
          detail ? (
            <div className="flex w-full flex-wrap items-center gap-2">
              {detail.status === 'scheduled' ? (
                <Button variant="subtle" onClick={() => changeStatus(detail, 'confirmed')}>
                  Confirmar
                </Button>
              ) : null}
              {detail.status === 'confirmed' ? (
                <Button variant="subtle" onClick={() => changeStatus(detail, 'in_progress')}>
                  Iniciar
                </Button>
              ) : null}
              {detail.status === 'in_progress' || detail.status === 'confirmed' ? (
                <Button onClick={() => changeStatus(detail, 'completed')}>Finalizar</Button>
              ) : null}
              <div className="relative">
                <Button variant="subtle" onClick={() => setWaMenuOpen((value) => !value)}>
                  WhatsApp
                </Button>
                {waMenuOpen ? (
                  <div className="bp-pop-in absolute bottom-11 left-0 z-10 w-[190px] origin-bottom-left overflow-hidden rounded-[12px] border border-bp-border/70 bg-white py-1 shadow-float">
                    <button
                      type="button"
                      className="block w-full px-3 py-2 text-left text-[13px] text-bp-text hover:bg-bp-accentSoft/60"
                      onClick={() => sendWhatsApp(detail, 'confirm')}
                    >
                      Enviar confirmación
                    </button>
                    <button
                      type="button"
                      className="block w-full px-3 py-2 text-left text-[13px] text-bp-text hover:bg-bp-accentSoft/60"
                      onClick={() => sendWhatsApp(detail, 'reminder')}
                    >
                      Enviar recordatorio
                    </button>
                  </div>
                ) : null}
              </div>
              {CANCELLABLE.includes(detail.status) ? (
                <Button variant="danger" onClick={() => changeStatus(detail, 'cancelled')}>
                  Cancelar cita
                </Button>
              ) : null}
              {NO_SHOWABLE.includes(detail.status) ? (
                <Button variant="subtle" onClick={() => changeStatus(detail, 'no_show')}>
                  No asistió
                </Button>
              ) : null}
              <span className="flex-1" />
              <Button onClick={() => setDetail(null)}>Cerrar</Button>
            </div>
          ) : null
        }
      >
        {detail ? (
          <div className="flex flex-col gap-3.5">
            <p className="text-[20px] font-bold tracking-[-0.01em] text-bp-text">
              {detail.client_name || 'Cliente'}
            </p>
            <p className="text-[13px] text-bp-textSecondary">{detail.services || ''}</p>
            <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-[13px]">
              <span className="text-bp-textSecondary">Fecha:</span>
              <span className="text-bp-text">{dateTimeOf(detail.starts_at)}</span>
              <span className="text-bp-textSecondary">Barbero:</span>
              <span className="text-bp-text">{detail.barber_name || '—'}</span>
              <span className="text-bp-textSecondary">Teléfono:</span>
              <span className="text-bp-text">{detail.client_phone || '—'}</span>
              <span className="text-bp-textSecondary">Total:</span>
              <span className="font-bold text-bp-text">
                {money(detail.price - detail.discount)}
              </span>
            </div>
            <div>
              <StatusBadge status={detail.status} />
            </div>
            {detail.notes ? (
              <p className="text-[13px] text-bp-textSecondary">Notas: {detail.notes}</p>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {toast ? (
        <div
          role="status"
          className="bp-overlay-in pointer-events-none fixed bottom-6 left-1/2 z-50 max-w-[560px] -translate-x-1/2 rounded-[12px] bg-bp-text px-4 py-2.5 text-center text-[13px] font-medium text-white shadow-float"
        >
          {toast}
        </div>
      ) : null}
    </div>
  )
}