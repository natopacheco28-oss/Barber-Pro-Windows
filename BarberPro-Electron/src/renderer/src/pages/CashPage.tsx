/**
 * Página «Caja» (réplica de app/qml/pages/CashPage.qml).
 *
 * Apertura/cierre de sesión de caja, punto de venta (servicios + ticket),
 * entradas/salidas de efectivo e historial de ventas recientes.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api'
import {
  Button,
  EmptyState,
  Field,
  IconButton,
  Pill,
  SectionCard,
  Select,
  TextInput
} from '../components/ui'
import { money, numeric, shortDateTime } from '../lib/format'
import { PAYMENT_LABEL, PAYMENT_OPTIONS } from '../lib/status'
import type { CheckoutPayload } from '@shared/ipc'
import type {
  BarberRow,
  CashSessionRow,
  ClientRow,
  SaleRow,
  ServiceRow
} from '@shared/types'

/** Línea del ticket en el punto de venta. */
interface CartLine {
  serviceId: number
  name: string
  quantity: number
  unitPrice: number
  barberId: number | null
}

/** Mensaje de la barra inferior (éxito o error). */
interface BarMessage {
  text: string
  error: boolean
}

/** Etiqueta legible del método de pago. */
function paymentLabel(method: string): string {
  return PAYMENT_LABEL[method] ?? method
}

/** Texto de una excepción capturada. */
function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function CashPage(): React.JSX.Element {
  const [session, setSession] = useState<CashSessionRow | null>(null)
  const [services, setServices] = useState<ServiceRow[]>([])
  const [clients, setClients] = useState<ClientRow[]>([])
  const [barbers, setBarbers] = useState<BarberRow[]>([])
  const [sales, setSales] = useState<SaleRow[]>([])

  const [initialFund, setInitialFund] = useState('500')
  const [openedBy, setOpenedBy] = useState('')
  const [cart, setCart] = useState<CartLine[]>([])
  const [discount, setDiscount] = useState('0')
  const [barberId, setBarberId] = useState('')
  const [clientId, setClientId] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [paid, setPaid] = useState('')
  const [counted, setCounted] = useState('')
  const [movementAmount, setMovementAmount] = useState('')
  const [movementConcept, setMovementConcept] = useState('')

  const [message, setMessage] = useState<BarMessage | null>(null)
  const [busy, setBusy] = useState(false)
  const hideTimer = useRef<number | null>(null)

  /** Muestra la barra de mensajes y la oculta a los 4 s. */
  const showMessage = useCallback((text: string, error = false): void => {
    setMessage({ text, error })
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setMessage(null), 4000)
  }, [])

  useEffect(
    () => () => {
      if (hideTimer.current !== null) window.clearTimeout(hideTimer.current)
    },
    []
  )

  /** Carga sesión actual, catálogo, clientes, barberos e historial. */
  const refresh = useCallback(async (): Promise<void> => {
    try {
      const [current, serviceRows, clientRows, barberRows, saleRows] = await Promise.all([
        api.cash.currentSession(),
        api.services.list(false),
        api.clients.search(''),
        api.barbers.list(true),
        api.cash.salesHistory(30)
      ])
      setSession(current)
      setServices(serviceRows)
      setClients(clientRows)
      setBarbers(barberRows)
      setSales(saleRows)
    } catch (error) {
      showMessage(errorText(error), true)
    }
  }, [showMessage])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const subtotal = cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)
  const discountValue = Number(discount) || 0
  const total = Math.max(0, subtotal - discountValue)
  const open = session !== null

  /** Añade un servicio al ticket con el barbero seleccionado. */
  const addToCart = (service: ServiceRow): void => {
    setCart((lines) => [
      ...lines,
      {
        serviceId: service.id,
        name: service.name,
        quantity: 1,
        unitPrice: service.price,
        barberId: barberId ? Number(barberId) : null
      }
    ])
  }

  const removeLine = (index: number): void => {
    setCart((lines) => lines.filter((_, position) => position !== index))
  }

  const openCash = async (): Promise<void> => {
    setBusy(true)
    try {
      const result = await api.cash.openSession(Number(initialFund) || 0, openedBy.trim())
      if (!result.ok) {
        showMessage(result.error ?? 'No se pudo abrir la caja.', true)
        return
      }
      setOpenedBy('')
      showMessage('Caja abierta correctamente.')
      await refresh()
    } catch (error) {
      showMessage(errorText(error), true)
    } finally {
      setBusy(false)
    }
  }

  const checkout = async (): Promise<void> => {
    if (cart.length === 0) return
    const paidValue = Number.parseFloat(paid) || 0
    if (paymentMethod === 'cash' && paidValue < total) {
      showMessage(`Faltan ${money(Math.max(0, total - paidValue))}: escribe con cuánto paga el cliente.`, true)
      return
    }
    setBusy(true)
    try {
      const payload: CheckoutPayload = {
        items: cart.map((line) => ({
          service_id: line.serviceId,
          name: line.name,
          quantity: line.quantity,
          unit_price: line.unitPrice,
          barber_id: line.barberId
        })),
        payment_method: paymentMethod,
        discount: discountValue,
        paid: paymentMethod === 'cash' ? paidValue : total,
        client_id: clientId ? Number(clientId) : null,
        barber_id: barberId ? Number(barberId) : null
      }
      const result = await api.cash.checkout(payload)
      if (!result.ok) {
        showMessage(result.error ?? 'No se pudo registrar la venta.', true)
        return
      }
      // El cobro ya imprime el ticket en el servidor: se avisa si falló.
      if (result.printed === false) {
        showMessage(
          result.print_message || 'La venta se registró, pero no se imprimió el ticket.',
          true
        )
      } else {
        showMessage(
          `Venta registrada — folio #${result.sale?.folio ?? ''} · Ticket impreso` +
            (paymentMethod === 'cash' ? ` · Cambio: ${money(result.sale?.change_due ?? 0)}` : '')
        )
      }
      setCart([])
      setPaid('')
      setDiscount('0')
      await refresh()
    } catch (error) {
      showMessage(errorText(error), true)
    } finally {
      setBusy(false)
    }
  }

  const closeCash = async (): Promise<void> => {
    setBusy(true)
    try {
      const result = await api.cash.closeSession(Number(counted) || 0, '', '')
      if (!result.ok) {
        showMessage(result.error ?? 'No se pudo cerrar la caja.', true)
        return
      }
      const closed = result.session
      showMessage(
        `Caja cerrada. Esperado: ${money(closed?.expected ?? 0)} · ` +
          `Diferencia: ${money(closed?.difference ?? 0)}`
      )
      setCounted('')
      await refresh()
    } catch (error) {
      showMessage(errorText(error), true)
    } finally {
      setBusy(false)
    }
  }

  const addMovement = async (type: 'in' | 'out'): Promise<void> => {
    setBusy(true)
    try {
      const result = await api.cash.addMovement(
        type,
        movementConcept.trim(),
        Number(movementAmount) || 0,
        'cash'
      )
      if (!result.ok) {
        showMessage(result.error ?? 'No se pudo registrar el movimiento.', true)
        return
      }
      setMovementAmount('')
      setMovementConcept('')
      showMessage('Movimiento registrado')
    } catch (error) {
      showMessage(errorText(error), true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5 overflow-hidden pb-2">
      <header className="flex shrink-0 items-center gap-3">
        <h1 className="text-[20px] font-bold tracking-[-0.01em] text-bp-text">Caja</h1>
        {open ? <Pill tone="success">CAJA ABIERTA</Pill> : <Pill tone="warning">CAJA CERRADA</Pill>}
      </header>

      {open ? null : (
        <SectionCard title="Abrir caja" className="shrink-0">
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Fondo inicial $" className="w-[130px]">
              <TextInput
                inputMode="decimal"
                value={initialFund}
                onChange={(event) => setInitialFund(numeric(event.target.value))}
                className="tabular-nums"
              />
            </Field>
            <div className="w-[200px]">
              <TextInput
                placeholder="Responsable"
                value={openedBy}
                onChange={(event) => setOpenedBy(event.target.value)}
              />
            </div>
            <Button disabled={busy} onClick={() => void openCash()}>
              Abrir caja
            </Button>
          </div>
        </SectionCard>
      )}

      {open ? (
        <div className="flex min-h-0 flex-1 gap-3 lg:flex-row lg:items-start">
          {/* POS: servicios + datos del cobro */}
          <div className="flex min-h-0 w-full flex-col gap-2.5 lg:w-[380px] lg:shrink-0">
            <h2 className="text-[15px] font-bold tracking-[-0.01em] text-bp-text">Cobrar</h2>
            <SectionCard className="flex flex-col gap-2.5">
              <span className="text-[11px] font-bold text-bp-textSecondary">Servicios</span>
              {services.length === 0 ? (
                <EmptyState>Sin servicios activos.</EmptyState>
              ) : (
                <div className="flex max-h-[190px] flex-wrap content-start gap-1.5 overflow-y-auto">
                  {services.map((service) => (
                    <button
                      key={service.id}
                      type="button"
                      onClick={() => addToCart(service)}
                      className="whitespace-pre-line rounded-[10px] border border-bp-accent/25 bg-bp-accentSoft px-2.5 py-1.5 text-center text-[11px] font-bold leading-[14px] text-bp-accentDeep pointer-fine:hover:border-bp-accent/45 pointer-fine:hover:bg-bp-accent/20"
                    >
                      {service.name}
                      {'\n'}
                      {money(service.price)}
                    </button>
                  ))}
                </div>
              )}

              <Field label="Barbero (opcional)">
                <Select value={barberId} onChange={(event) => setBarberId(event.target.value)}>
                  <option value="">— Sin barbero —</option>
                  {barbers.map((barber) => (
                    <option key={barber.id} value={barber.id}>
                      {barber.specialty ? `${barber.name} · ${barber.specialty}` : barber.name}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Cliente (opcional)">
                <Select value={clientId} onChange={(event) => setClientId(event.target.value)}>
                  <option value="">— Sin cliente —</option>
                  {clients.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.name}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Pago">
                <Select
                  value={paymentMethod}
                  onChange={(event) => setPaymentMethod(event.target.value)}
                >
                  {PAYMENT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </SectionCard>
          </div>

          {/* Ticket y cobro */}
          <SectionCard title="Ticket" className="flex min-w-0 flex-1 flex-col gap-2">
            {cart.length === 0 ? (
              <EmptyState>Sin servicios en el ticket.</EmptyState>
            ) : (
              <div className="flex flex-col gap-1.5">
                {cart.map((line, index) => (
                  <div
                    key={`${line.serviceId}-${index}`}
                    className="flex h-[52px] items-center gap-2 rounded-[10px] bg-bp-surfaceAlt px-3"
                  >
                    <span className="min-w-0 flex-1 truncate text-[13px] text-bp-text">
                      {line.name}
                    </span>
                    <span className="shrink-0 text-[12px] text-bp-textSecondary">
                      {money(line.unitPrice)}
                    </span>
                    <span className="shrink-0 text-[12px] text-bp-textSecondary">
                      × {line.quantity}
                    </span>
                    <IconButton
                      aria-label={`Quitar ${line.name}`}
                      className="h-8 w-8 shrink-0 text-[13px]"
                      onClick={() => removeLine(index)}
                    >
                      ✕
                    </IconButton>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-3">
              <span className="text-[13px] text-bp-textSecondary">Descuento $</span>
              <TextInput
                inputMode="decimal"
                value={discount}
                onChange={(event) => setDiscount(numeric(event.target.value))}
                className="w-[90px] tabular-nums"
              />
            </div>

            <div className="flex items-center gap-3 rounded-[12px] bg-bp-accentSoft px-3 py-2.5">
              <span className="text-[15px] font-bold tracking-[-0.01em] text-bp-text">TOTAL</span>
              <span className="flex-1" />
              <span className="text-[22px] font-bold tabular-nums text-bp-accent">{money(total)}</span>
            </div>

            {paymentMethod === 'cash' ? (
              <div className="grid grid-cols-[1fr_auto] items-end gap-3 rounded-[12px] bg-bp-surfaceAlt/60 px-3 py-2.5">
                <Field label="Paga con $">
                  <TextInput
                    inputMode="decimal"
                    value={paid}
                    onChange={(event) => setPaid(numeric(event.target.value))}
                    placeholder="0.00"
                  />
                </Field>
                <div>
                  <span className="mb-1.5 block text-[11px] font-bold text-bp-textSecondary">Cambio</span>
                  <span className="block text-right text-[18px] font-bold tabular-nums text-bp-success">
                    {money(Math.max(0, (Number.parseFloat(paid) || 0) - total))}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-bp-textSecondary">Pago con tarjeta/transferencia</p>
            )}

            <Button
              className="h-12! w-full"
              disabled={cart.length === 0 || busy}
              onClick={() => void checkout()}
            >
              Cobrar {money(total)}
            </Button>
          </SectionCard>
        </div>
      ) : null}

      {open ? (
        <SectionCard title="Corte de caja (sesión actual)" className="shrink-0">
          <div className="flex flex-col gap-3">
            <p className="text-[13px] text-bp-text">
              Fondo inicial: {money(session.initial_fund)}
            </p>
            <p className="text-[11px] text-bp-textSecondary">
              Entradas/salidas e ingresos en efectivo se calculan al cerrar.
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <TextInput
                inputMode="decimal"
                placeholder="Efectivo contado $"
                value={counted}
                onChange={(event) => setCounted(numeric(event.target.value))}
                className="w-[170px] tabular-nums"
              />
              <Button disabled={busy} onClick={() => void closeCash()}>
                Cerrar caja
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <TextInput
                inputMode="decimal"
                placeholder="Monto $"
                value={movementAmount}
                onChange={(event) => setMovementAmount(numeric(event.target.value))}
                className="w-[110px] tabular-nums"
              />
              <TextInput
                placeholder="Concepto (ej. compra de insumos)"
                value={movementConcept}
                onChange={(event) => setMovementConcept(event.target.value)}
                className="min-w-[220px] flex-1"
              />
              <Button
                variant="subtle"
                disabled={busy}
                onClick={() => void addMovement('in')}
              >
                Entrada
              </Button>
              <Button
                variant="subtle"
                disabled={busy}
                onClick={() => void addMovement('out')}
              >
                Salida
              </Button>
            </div>
          </div>
        </SectionCard>
      ) : null}

      <SectionCard title="Ventas recientes" className="shrink-0">
        {sales.length === 0 ? (
          <EmptyState>Sin ventas registradas.</EmptyState>
        ) : (
          <div className="flex flex-col">
            {sales.map((sale) => (
              <div
                key={sale.id}
                className="flex items-center gap-2 border-b border-bp-border/70 py-2.5 text-[12px] last:border-b-0"
              >
                <span className="w-[60px] shrink-0 text-bp-textSecondary">#{sale.folio}</span>
                <span className="w-[110px] shrink-0 text-bp-textSecondary">
                  {shortDateTime(sale.created_at)}
                </span>
                <span className="min-w-0 flex-1 truncate text-bp-text">
                  {sale.client_name || 'Cliente general'}
                </span>
                <span className="w-[100px] shrink-0 text-bp-textSecondary">
                  {paymentLabel(sale.payment_method)}
                </span>
                <span className="w-[90px] shrink-0 text-right font-bold tabular-nums text-bp-text">
                  {money(sale.total)}
                </span>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {message ? (
        <div
          role="status"
          className={`bp-pop-in shrink-0 rounded-[12px] px-3.5 py-2 text-[11px] font-semibold shadow-card ${
            message.error ? 'bg-bp-dangerSoft text-bp-danger' : 'bg-bp-successSoft text-bp-success'
          }`}
        >
          {message.text}
        </div>
      ) : null}
    </div>
  )
}