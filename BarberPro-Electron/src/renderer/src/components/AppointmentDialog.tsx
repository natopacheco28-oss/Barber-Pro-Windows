/**
 * Diálogo «Nueva cita» (réplica de AppointmentDialog.qml).
 * Cliente (existente o nuevo), barbero, servicios, fecha, hora, descuento y notas.
 */
import { useEffect, useState } from 'react'
import { api } from '../api'
import { isoDate, money } from '../lib/format'
import { resolveTargetPhone, scheduleWarning, type BusinessHours } from '@shared/whatsapp'
import { Button, Field, Modal, Select, TextArea, TextInput } from './ui'
import { HourField } from './HourField'
import { ServicePicker } from './ServicePicker'
import type { BarberRow, ClientRow, ServiceRow } from '@shared/types'

/** Opción especial del combo de clientes. */
const NEW_CLIENT = '➕ Cliente nuevo…'

/** HH:MM una hora después de la hora actual (como la app original). */
function nextHour(): string {
  const next = new Date(Date.now() + 60 * 60_000)
  return `${String(next.getHours()).padStart(2, '0')}:00`
}

/** Convierte el texto del descuento a número (0 si no es válido). */
function toNumber(text: string): number {
  const value = Number.parseFloat(text)
  return Number.isFinite(value) ? value : 0
}

export function AppointmentDialog({
  open,
  onClose,
  onSaved
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
}): React.JSX.Element {
  const [clients, setClients] = useState<ClientRow[]>([])
  const [barbers, setBarbers] = useState<BarberRow[]>([])
  const [services, setServices] = useState<ServiceRow[]>([])
  const [clientIndex, setClientIndex] = useState(-1)
  const [barberIndex, setBarberIndex] = useState(-1)
  const [serviceIds, setServiceIds] = useState<number[]>([])
  const [newName, setNewName] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [date, setDate] = useState(() => isoDate(new Date()))
  const [time, setTime] = useState(() => nextHour())
  const [timeFormat, setTimeFormat] = useState('12')
  const [discount, setDiscount] = useState('0')
  const [notes, setNotes] = useState('')
  const [hours, setHours] = useState<BusinessHours | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Al abrir se recargan clientes, barberos y servicios y se reinicia el formulario.
  useEffect(() => {
    if (!open) return
    let alive = true
    setError('')
    setBusy(true)
    void (async () => {
      try {
        const [clientsData, barbersData, servicesData, profile] = await Promise.all([
          api.clients.search(''),
          api.barbers.list(),
          api.services.list(false),
          api.settings.businessProfile()
        ])
        if (!alive) return
        setClients(clientsData)
        setBarbers(barbersData)
        setServices(servicesData)
        setHours({
          open_time: profile.open_time,
          lunch_out: profile.lunch_out,
          lunch_in: profile.lunch_in,
          close_time: profile.close_time
        })
        setTimeFormat(profile.time_format === '24' ? '24' : '12')
        setClientIndex(clientsData.length > 0 ? 0 : -1)
        setBarberIndex(barbersData.length > 0 ? 0 : -1)
        setServiceIds([])
        setNewName('')
        setNewPhone('')
        setDate(isoDate(new Date()))
        setTime(nextHour())
        setDiscount('0')
        setNotes('')
      } catch {
        // Sin datos remotos: la validación guía al usuario.
      } finally {
        if (alive) setBusy(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [open])

  const isNewClient = clientIndex === 0
  const client = isNewClient ? null : (clients[clientIndex - 1] ?? null)
  const duration = services.reduce(
    (total, service) => (serviceIds.includes(service.id) ? total + service.duration_min : total),
    0
  )
  const total = services.reduce(
    (sum, service) => (serviceIds.includes(service.id) ? sum + service.price : sum),
    0
  )

  const save = (): void => {
    if (isNewClient) {
      if (!newName.trim()) {
        setError('Escribe el nombre del cliente nuevo.')
        return
      }
    } else if (!client) {
      setError('Selecciona un cliente.')
      return
    }
    const barber = barbers[barberIndex]
    if (!barber) {
      setError('Selecciona un barbero.')
      return
    }
    if (serviceIds.length === 0) {
      setError('Selecciona al menos un servicio.')
      return
    }

    setError('')
    setBusy(true)
    void (async () => {
      try {
        const result = await api.appointments.create({
          ...(isNewClient
            ? { newClientName: newName.trim(), newClientPhone: newPhone.trim() }
            : { clientId: client?.id ?? null }),
          serviceIds,
          barberId: barber.id,
          date: date.trim(),
          time: time.trim(),
          notes,
          discount: toNumber(discount)
        })
        if (!result.ok) {
          setError(result.error ?? 'No se pudo crear la cita.')
          return
        }
        onSaved()
        onClose()

        // Avisar al cliente por WhatsApp: primero el número que dejó en las
        // notas; si no hay, el teléfono registrado del cliente.
        const created = result.appointment
        const phone = resolveTargetPhone(notes, created?.client_phone)
        void (async () => {
          try {
            if (!phone || !created) return
            const message = await api.whatsapp.appointmentMessage(
              created.id,
              'confirm',
              phone
            )
            await api.whatsapp.openChat(phone, message)
          } catch {
            // El aviso es opcional: la cita ya está guardada.
          }
        })()
      } catch (exception) {
        setError(
          exception instanceof Error ? exception.message : 'No se pudo crear la cita.'
        )
      } finally {
        setBusy(false)
      }
    })()
  }

  return (
    <Modal
      open={open}
      title="Nueva cita"
      onClose={onClose}
      width={560}
      footer={
        <>
          <Button variant="subtle" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button onClick={save} disabled={busy}>
            Crear cita
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <Field label="Cliente">
          <Select
            value={String(clientIndex)}
            onChange={(event) => setClientIndex(Number(event.target.value))}
          >
            <option value={0}>{NEW_CLIENT}</option>
            {clients.map((row, index) => (
              <option key={row.id} value={index + 1}>
                {row.name}
                {row.phone ? ` · ${row.phone}` : ''}
              </option>
            ))}
          </Select>
        </Field>

        {isNewClient ? (
          <div className="flex flex-col gap-2.5 rounded-[12px] border border-bp-accent/25 bg-bp-accentSoft/40 p-3">
            <p className="text-[11px] font-bold leading-relaxed text-bp-accentDeep">
              Cliente nuevo: se registra automáticamente al guardar la cita. El número
              de celular es al que se enviará el aviso por WhatsApp.
            </p>
            <div className="flex flex-wrap items-end gap-3">
            <Field label="Nombre del cliente nuevo" className="min-w-[240px] flex-1">
              <TextInput
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder="Nombre del cliente nuevo"
              />
            </Field>
            <Field label="Teléfono (WhatsApp)" className="w-[190px]">
              <TextInput
                value={newPhone}
                onChange={(event) => setNewPhone(event.target.value)}
                placeholder="Ej. 981 234 5678"
              />
            </Field>
            </div>
          </div>
        ) : null}

        <Field label="Barbero">
          <Select
            value={String(barberIndex)}
            onChange={(event) => setBarberIndex(Number(event.target.value))}
          >
            {barbers.map((row, index) => (
              <option key={row.id} value={index}>
                {row.name}
                {row.specialty ? ` · ${row.specialty}` : ''}
              </option>
            ))}
          </Select>
        </Field>

        <ServicePicker
          services={services}
          selectedIds={serviceIds}
          onChange={setServiceIds}
          placeholder="Escribe el servicio o pulsa la flecha…"
        />

        <p className="inline-flex self-start rounded-full bg-bp-accentSoft px-3 py-1.5 text-[11px] font-bold tracking-[0.02em] text-bp-accentDeep">
          Duración: {duration} min  ·  Total: {money(total)}
        </p>

        <div className="flex flex-wrap items-end gap-3">
          <Field label="Fecha" className="w-[140px]">
            <TextInput
              value={date}
              onChange={(event) => setDate(event.target.value)}
              placeholder="AAAA-MM-DD"
            />
          </Field>
          <Field label="Hora" className="w-[120px]">
            <HourField
              value={time}
              timeFormat={timeFormat}
              onChange={setTime}
              placeholder={timeFormat === '12' ? '9:00 a. m.' : 'HH:MM'}
            />
          </Field>
          <Field label="Descuento $" className="w-[100px]">
            <TextInput
              value={discount}
              onChange={(event) => setDiscount(event.target.value)}
              placeholder="0"
            />
          </Field>
        </div>

        {hours && scheduleWarning(time, hours) ? (
          <p className="rounded-[10px] bg-bp-warningSoft px-3 py-2 text-[11px] font-medium leading-relaxed text-bp-warning">
            {scheduleWarning(time, hours)} Puedes guardarla igual si lo necesitas.
          </p>
        ) : null}

        <Field label="Notas (opcional)">
          <TextArea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Notas (opcional)"
          />
        </Field>

        {error ? (
          <p className="rounded-[10px] bg-bp-dangerSoft px-3 py-2 text-[12px] font-medium text-bp-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  )
}