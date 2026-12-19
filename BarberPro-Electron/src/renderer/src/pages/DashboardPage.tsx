/** Panel de inicio (réplica de DashboardPage.qml de la app original). */
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { Button, Field, Modal, Select, TextInput } from '../components/ui'
import { ServicePicker } from '../components/ServicePicker'
import { isoDate, longDateEs, money, numeric } from '../lib/format'
import { PAYMENT_OPTIONS } from '../lib/status'
import { useSession } from '../state/SessionContext'
import type {
  AppointmentRow,
  BarberRow,
  ClientRow,
  DashboardKpis,
  ServiceRow
} from '@shared/types'

export interface DashboardPageProps {
  /** Abre el diálogo «Atención rápida» desde fuera del panel. */
  onQuickSale: () => void
  /** Abre el diálogo «Cobro rápido» desde fuera del panel. */
  onQuickCharge: () => void
  /** Señal externa (se incrementa) para abrir «Atención rápida». */
  openQuickSignal?: number
  /** Señal externa (se incrementa) para abrir «Cobro rápido». */
  openChargeSignal?: number
}

interface MetricDef {
  key: string
  label: string
  icon: string
  bg: string
  fg: string
}

const METRICS: MetricDef[] = [
  { key: 'today', label: 'Citas hoy', icon: '📅', bg: 'bg-bp-tile-blue-bg', fg: 'text-bp-tile-blue-fg' },
  {
    key: 'scheduled',
    label: 'Pendientes',
    icon: '⏳',
    bg: 'bg-bp-tile-amber-bg',
    fg: 'text-bp-tile-amber-fg'
  },
  {
    key: 'confirmed',
    label: 'Confirmadas',
    icon: '✓',
    bg: 'bg-bp-tile-green-bg',
    fg: 'text-bp-tile-green-fg'
  },
  {
    key: 'completed',
    label: 'Finalizadas',
    icon: '✔',
    bg: 'bg-bp-tile-emerald-bg',
    fg: 'text-bp-tile-emerald-fg'
  },
  {
    key: 'cancelled',
    label: 'Canceladas',
    icon: '✕',
    bg: 'bg-bp-tile-rose-bg',
    fg: 'text-bp-tile-rose-fg'
  },
  { key: 'clients', label: 'Clientes', icon: '👥', bg: 'bg-bp-tile-amber-bg', fg: 'text-bp-tile-amber-fg' }
]

interface QuickTileDef {
  title: string
  icon: string
  bg: string
  fg: string
  action: string
}

const QUICK_TILES: QuickTileDef[] = [
  {
    title: 'Nueva cita',
    icon: '+',
    bg: 'bg-bp-tile-blue-bg',
    fg: 'text-bp-tile-blue-fg',
    action: 'appointment'
  },
  {
    title: 'Atención rápida',
    icon: '⚡',
    bg: 'bg-bp-tile-amber-bg',
    fg: 'text-bp-tile-amber-fg',
    action: 'quick'
  },
  {
    title: 'Cliente',
    icon: '👤+',
    bg: 'bg-bp-tile-emerald-bg',
    fg: 'text-bp-tile-emerald-fg',
    action: 'client'
  },
  {
    title: 'Cobrar',
    icon: '🧾',
    bg: 'bg-bp-tile-emerald-bg',
    fg: 'text-bp-tile-emerald-fg',
    action: 'charge'
  },
  {
    title: 'Agenda',
    icon: '📅',
    bg: 'bg-bp-tile-slate-bg',
    fg: 'text-bp-tile-slate-fg',
    action: 'agenda'
  },
  {
    title: 'Reportes',
    icon: '📊',
    bg: 'bg-bp-tile-amber-bg',
    fg: 'text-bp-tile-amber-fg',
    action: 'reports'
  }
]

export function DashboardPage(props: DashboardPageProps): React.JSX.Element {
  const { goTo, setOpenNewAppointment, setOpenNewClient } = useSession()

  const [stats, setStats] = useState<DashboardKpis | null>(null)
  const [todayList, setTodayList] = useState<AppointmentRow[]>([])
  const [clients, setClients] = useState<ClientRow[]>([])
  const [services, setServices] = useState<ServiceRow[]>([])
  const [barbers, setBarbers] = useState<BarberRow[]>([])

  const [quickOpen, setQuickOpen] = useState(false)
  const [chosenServices, setChosenServices] = useState<number[]>([])
  const [quickDiscount, setQuickDiscount] = useState('0')
  const [quickBarber, setQuickBarber] = useState(0)
  const [quickClient, setQuickClient] = useState(0)
  const [quickPayment, setQuickPayment] = useState(0)
  const [quickPaid, setQuickPaid] = useState('')
  const [quickMessage, setQuickMessage] = useState('')
  const [quickDone, setQuickDone] = useState(false)

  const [chargeOpen, setChargeOpen] = useState(false)
  const [chargeAmount, setChargeAmount] = useState('')
  const [chargeConcept, setChargeConcept] = useState('')
  const [chargePayment, setChargePayment] = useState(0)
  const [chargePaid, setChargePaid] = useState('')
  const [chargeMessage, setChargeMessage] = useState('')
  const [chargeDone, setChargeDone] = useState(false)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const [dashboard, day, clientList, serviceList, barberList] = await Promise.all([
        api.reports.dashboard(),
        api.appointments.listDay(isoDate(new Date())),
        api.clients.search(''),
        api.services.list(false),
        api.barbers.list()
      ])
      setStats(dashboard)
      setTodayList(day)
      setClients(clientList)
      setServices(serviceList)
      setBarbers(barberList)
    } catch {
      // Si el backend falla, el panel se queda en ceros.
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const openQuickSale = (): void => {
    setChosenServices([])
    setQuickDiscount('0')
    setQuickBarber(0)
    setQuickClient(0)
    setQuickPayment(0)
    setQuickPaid('')
    setQuickMessage('')
    setQuickDone(false)
    setQuickOpen(true)
    // Datos frescos: si registraste un barbero o un cliente hace un momento,
    // deben aparecer en las listas.
    void refresh()
  }

  const openQuickCharge = (): void => {
    setChargeAmount('')
    setChargeConcept('')
    setChargePayment(0)
    setChargePaid('')
    setChargeMessage('')
    setChargeDone(false)
    setChargeOpen(true)
    void refresh()
  }

  // Aperturas externas: la señal solo dispara cuando cambia de valor.
  const quickSignalSeen = useRef(props.openQuickSignal ?? 0)
  useEffect(() => {
    const value = props.openQuickSignal ?? 0
    if (value === quickSignalSeen.current) return
    quickSignalSeen.current = value
    if (value > 0) openQuickSale()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.openQuickSignal])

  const chargeSignalSeen = useRef(props.openChargeSignal ?? 0)
  useEffect(() => {
    const value = props.openChargeSignal ?? 0
    if (value === chargeSignalSeen.current) return
    chargeSignalSeen.current = value
    if (value > 0) openQuickCharge()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.openChargeSignal])

  // El foco inicial va al costo, como en la app original.
  useEffect(() => {
    if (!chargeOpen) return
    const timer = window.setTimeout(() => {
      document.getElementById('quick-charge-amount')?.focus()
    }, 50)
    return () => window.clearTimeout(timer)
  }, [chargeOpen])

  const quickTotal = Math.max(
    0,
    services
      .filter((service) => chosenServices.includes(service.id))
      .reduce((total, service) => total + service.price, 0) -
      (Number.parseFloat(quickDiscount) || 0)
  )
  const quickPaymentMethod = PAYMENT_OPTIONS[quickPayment].value
  const chargePaymentMethod = PAYMENT_OPTIONS[chargePayment].value

  /** Cambio a devolver (solo tiene sentido en efectivo). */
  const quickPaidValue = Number.parseFloat(quickPaid) || 0
  const quickChange = Math.max(0, quickPaidValue - quickTotal)
  const quickFalta = Math.max(0, quickTotal - quickPaidValue)
  const chargeTotal = Number.parseFloat(chargeAmount) || 0
  const chargePaidValue = Number.parseFloat(chargePaid) || 0
  const chargeChange = Math.max(0, chargePaidValue - chargeTotal)
  const chargeFalta = Math.max(0, chargeTotal - chargePaidValue)
  const esEfectivoQuick = quickPaymentMethod === 'cash'
  const esEfectivoCharge = chargePaymentMethod === 'cash'

  const statValue = (key: string): number => {
    if (key === 'today') return todayList.length
    if (key === 'clients') return stats?.clients ?? 0
    return todayList.filter((appointment) => (appointment.status || '') === key).length
  }

  const saveQuickSale = async (): Promise<void> => {
    if (chosenServices.length === 0) {
      setQuickMessage('Selecciona al menos un servicio.')
      return
    }
    // En efectivo hay que saber con cuánto paga, para dar el cambio.
    if (esEfectivoQuick && quickPaidValue < quickTotal) {
      setQuickMessage(
        `Faltan ${money(quickFalta)}: escribe con cuánto paga el cliente.`
      )
      return
    }
    // Barbero opcional: índice 0 = «Sin barbero» → null.
    const barberId =
      quickBarber > 0 && barbers.length > 0 ? barbers[quickBarber - 1].id : null
    const items = services
      .filter((service) => chosenServices.includes(service.id))
      .map((service) => ({
        service_id: service.id,
        name: service.name,
        quantity: 1,
        unit_price: service.price,
        barber_id: barberId
      }))
    try {
      const result = await api.cash.checkout({
        items,
        payment_method: quickPaymentMethod,
        discount: Number.parseFloat(quickDiscount) || 0,
        // El monto recibido viaja al backend para que el ticket muestre el cambio real.
        paid: esEfectivoQuick ? quickPaidValue : quickTotal,
        // Cliente opcional: sin selección se cobra sin cliente.
        ...(quickClient > 0 && clients.length > 0 ? { client_id: clients[quickClient - 1].id } : {})
      })
      if (!result.ok) {
        setQuickMessage(result.error ?? 'No se pudo registrar la venta.')
        return
      }
      // El cobro ya imprimió el ticket en el servidor.
      const folio = result.sale?.folio ?? 0
      if (result.printed === false) {
        setQuickMessage(
          `${result.print_message || 'La venta se registró, pero no se imprimió el ticket.'} — folio #${folio}`
        )
      } else {
        setQuickMessage(
          `Venta registrada — folio #${folio} · ${money(result.sale?.total ?? 0)} · Ticket impreso` +
            (esEfectivoQuick ? ` · Cambio: ${money(quickChange)}` : '')
        )
      }
      setQuickDone(true)
      void refresh()
    } catch (err) {
      setQuickMessage(err instanceof Error ? err.message : String(err))
    }
  }

  const saveQuickCharge = async (): Promise<void> => {
    const amount = Number.parseFloat(chargeAmount) || 0
    if (amount <= 0) {
      setChargeMessage('Escribe el costo a cobrar.')
      return
    }
    // En efectivo hay que saber con cuánto paga, para dar el cambio.
    if (esEfectivoCharge && chargePaidValue < chargeTotal) {
      setChargeMessage(
        `Faltan ${money(chargeFalta)}: escribe con cuánto paga el cliente.`
      )
      return
    }
    const concept = chargeConcept.trim() || 'Cobro'
    try {
      const result = await api.cash.checkout({
        items: [{ name: concept, quantity: 1, unit_price: amount }],
        payment_method: chargePaymentMethod,
        paid: esEfectivoCharge ? chargePaidValue : amount
      })
      if (!result.ok) {
        setChargeMessage(result.error ?? 'No se pudo registrar el cobro.')
        return
      }
      const folio = result.sale?.folio ?? 0
      if (result.printed === false) {
        setChargeMessage(
          `${result.print_message || 'La venta se registró, pero no se imprimió el ticket.'} — folio #${folio}`
        )
      } else {
        setChargeMessage(
          `Cobro registrado — folio #${folio} · ${money(result.sale?.total ?? amount)} · Ticket impreso` +
            (esEfectivoCharge ? ` · Cambio: ${money(chargeChange)}` : '')
        )
      }
      setChargeDone(true)
      void refresh()
    } catch (err) {
      setChargeMessage(err instanceof Error ? err.message : String(err))
    }
  }

  const runQuickAction = (action: string): void => {
    switch (action) {
      case 'appointment':
        goTo('agenda')
        setOpenNewAppointment(true)
        break
      case 'quick':
        openQuickSale()
        props.onQuickSale()
        break
      case 'client':
        goTo('clients')
        setOpenNewClient(true)
        break
      case 'charge':
        openQuickCharge()
        props.onQuickCharge()
        break
      case 'agenda':
        goTo('agenda')
        break
      case 'reports':
        goTo('reports')
        break
      default:
        break
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="flex min-h-0 flex-1 flex-col gap-2.5">
        <h1 className="text-[18px] font-bold tracking-[-0.01em] text-bp-text">Inicio</h1>

        {/* ---- Saludo ---- */}
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#cbd5e1] bg-[#182234] text-[11px] font-bold text-[#facc15] shadow-card">
            BP
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="text-[12px] text-bp-textSecondary">Buenos días</span>
            <span className="text-[15px] font-bold tracking-[-0.01em] text-bp-text">
              {longDateEs(new Date())}
            </span>
          </span>
        </div>

        {/* ---- Ingresos de hoy ---- */}
        <div className="flex h-[64px] shrink-0 flex-col justify-center gap-1 rounded-[16px] bg-linear-to-r from-[#1d5fd6] to-[#3874e8] px-5 shadow-raised">
          <span className="flex items-center gap-1.5">
            <span className="text-[13px]">💵</span>
            <span className="text-[12px] font-bold tracking-[0.01em] text-white">
              Ingresos de hoy
            </span>
          </span>
          <span className="text-[26px] font-bold leading-none tracking-[-0.02em] text-white">
            {money(stats?.income_today ?? 0)}
          </span>
        </div>

        {/* ---- Métricas ---- */}
        <div className="bp-stagger grid shrink-0 grid-cols-3 gap-2.5">
          {METRICS.map((metric) => (
            <div
              key={metric.key}
              className="flex h-[68px] flex-col justify-between rounded-[16px] border border-bp-border/70 bg-white px-3 py-2 shadow-card"
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full ${metric.bg} text-[13px] font-bold ${metric.fg}`}
              >
                {metric.icon}
              </span>
              <span className="text-[17px] font-bold leading-none tracking-[-0.01em] text-bp-text">
                {statValue(metric.key)}
              </span>
              <span className="text-[11px] leading-none text-bp-textSecondary">{metric.label}</span>
            </div>
          ))}
        </div>

        {/* ---- Accesos rápidos ---- */}
        <h2 className="pt-0.5 text-[15px] font-bold tracking-[-0.01em] text-bp-text">
          Accesos rápidos
        </h2>
        <div className="bp-stagger grid shrink-0 grid-cols-4 gap-2.5">
          {QUICK_TILES.map((tile) => (
            <button
              key={tile.title}
              type="button"
              onClick={() => runQuickAction(tile.action)}
              className="flex h-[64px] flex-col items-center justify-center gap-1 rounded-[16px] border border-bp-border/70 bg-white px-3 text-bp-text shadow-card hover:border-bp-accent/40 hover:shadow-raised"
            >
              <span
                className={`flex h-[34px] w-[34px] items-center justify-center rounded-full ${tile.bg} text-[15px] font-bold ${tile.fg}`}
              >
                {tile.icon}
              </span>
              <span className="text-[12px] font-semibold text-bp-text">{tile.title}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ---- Diálogo «Atención rápida» ---- */}
      <Modal
        open={quickOpen}
        title="Atención rápida"
        onClose={() => setQuickOpen(false)}
        width={520}
        footer={
          <>
            <Button variant="subtle" onClick={() => setQuickOpen(false)}>
              Cerrar
            </Button>
            {!quickDone ? (
              <Button onClick={() => void saveQuickSale()}>Cobrar {money(quickTotal)}</Button>
            ) : null}
          </>
        }
      >
        <div className="flex flex-col gap-3.5">
          <p className="text-[12px] leading-relaxed text-bp-textSecondary">
            Corte sin cita. El nombre del cliente no es obligatorio.
          </p>

          <ServicePicker
            services={services}
            selectedIds={chosenServices}
            onChange={setChosenServices}
          />

          <div className="grid grid-cols-2 gap-3">
            <Field label="Barbero (opcional)">
              <Select
                value={String(quickBarber)}
                onChange={(event) => setQuickBarber(Number(event.target.value))}
              >
                <option value={0}>— Sin barbero —</option>
                {barbers.map((barber, index) => (
                  <option key={barber.id} value={index + 1}>
                    {barber.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Cliente (opcional)">
              <Select
                value={String(quickClient)}
                onChange={(event) => setQuickClient(Number(event.target.value))}
              >
                <option value={0}>— Sin cliente —</option>
                {clients.map((client, index) => (
                  <option key={client.id} value={index + 1}>
                    {client.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-[150px_90px_1fr] items-end gap-3">
            <Field label="Pago">
              <Select
                value={String(quickPayment)}
                onChange={(event) => setQuickPayment(Number(event.target.value))}
              >
                {PAYMENT_OPTIONS.map((option, index) => (
                  <option key={option.value} value={index}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Descuento $">
              <TextInput
                value={quickDiscount}
                onChange={(event) => setQuickDiscount(numeric(event.target.value))}
                inputMode="decimal"
              />
            </Field>
            <div>
              <span className="mb-1.5 block text-[11px] font-bold tracking-[0.04em] text-bp-textSecondary">
                Total
              </span>
              <span className="block text-[20px] font-bold tracking-[-0.02em] text-bp-accent">
                {money(quickTotal)}
              </span>
            </div>
          </div>

          {esEfectivoQuick ? (
            <div className="grid grid-cols-[1fr_1fr] items-end gap-3 rounded-[12px] bg-bp-surfaceAlt/60 px-3 py-2.5">
              <Field label="Paga con $">
                <TextInput
                  value={quickPaid}
                  onChange={(event) => setQuickPaid(numeric(event.target.value))}
                  placeholder="0.00"
                  inputMode="decimal"
                />
              </Field>
              <div>
                <span className="mb-1.5 block text-[11px] font-bold tracking-[0.04em] text-bp-textSecondary">
                  Cambio
                </span>
                <span
                  className={`block text-[20px] font-bold tracking-[-0.02em] ${
                    quickFalta > 0 ? 'text-bp-danger' : 'text-bp-success'
                  }`}
                >
                  {quickFalta > 0 ? `Faltan ${money(quickFalta)}` : money(quickChange)}
                </span>
              </div>
            </div>
          ) : null}

          {quickMessage ? (
            <p
              className={`rounded-[10px] px-3 py-2 text-[12px] font-medium ${
                quickDone
                  ? 'bg-bp-successSoft text-bp-success'
                  : 'bg-bp-dangerSoft text-bp-danger'
              }`}
              role="status"
            >
              {quickMessage}
            </p>
          ) : null}
        </div>
      </Modal>

      {/* ---- Diálogo «Cobro rápido» ---- */}
      <Modal
        open={chargeOpen}
        title="Cobro rápido"
        onClose={() => setChargeOpen(false)}
        width={400}
        footer={
          <>
            <Button variant="subtle" onClick={() => setChargeOpen(false)}>
              Cerrar
            </Button>
            {!chargeDone ? <Button onClick={() => void saveQuickCharge()}>Cobrar</Button> : null}
          </>
        }
      >
        <div className="flex flex-col gap-3.5">
          <p className="text-[12px] leading-relaxed text-bp-textSecondary">
            Cobra solo el importe. No hace falta cliente ni cita.
          </p>

          <Field label="Costo $">
            <TextInput
              id="quick-charge-amount"
              value={chargeAmount}
              onChange={(event) => setChargeAmount(numeric(event.target.value))}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void saveQuickCharge()
              }}
              placeholder="0.00"
              inputMode="decimal"
            />
          </Field>

          <Field label="Concepto (opcional)">
            <TextInput
              value={chargeConcept}
              onChange={(event) => setChargeConcept(event.target.value)}
              placeholder="Cobro"
            />
          </Field>

          <Field label="Pago">
            <Select
              value={String(chargePayment)}
              onChange={(event) => setChargePayment(Number(event.target.value))}
            >
              {PAYMENT_OPTIONS.map((option, index) => (
                <option key={option.value} value={index}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>

          {esEfectivoCharge ? (
            <div className="grid grid-cols-[1fr_1fr] items-end gap-3 rounded-[12px] bg-bp-surfaceAlt/60 px-3 py-2.5">
              <Field label="Paga con $">
                <TextInput
                  value={chargePaid}
                  onChange={(event) => setChargePaid(numeric(event.target.value))}
                  placeholder="0.00"
                  inputMode="decimal"
                />
              </Field>
              <div>
                <span className="mb-1.5 block text-[11px] font-bold tracking-[0.04em] text-bp-textSecondary">
                  Cambio
                </span>
                <span
                  className={`block text-[20px] font-bold tracking-[-0.02em] ${
                    chargeFalta > 0 ? 'text-bp-danger' : 'text-bp-success'
                  }`}
                >
                  {chargeFalta > 0 ? `Faltan ${money(chargeFalta)}` : money(chargeChange)}
                </span>
              </div>
            </div>
          ) : null}

          {chargeMessage ? (
            <p
              className={`rounded-[10px] px-3 py-2 text-[12px] font-medium ${
                chargeDone
                  ? 'bg-bp-successSoft text-bp-success'
                  : 'bg-bp-dangerSoft text-bp-danger'
              }`}
              role="status"
            >
              {chargeMessage}
            </p>
          ) : null}
        </div>
      </Modal>
    </div>
  )
}