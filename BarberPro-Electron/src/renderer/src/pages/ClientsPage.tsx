/**
 * Clientes: listado con búsqueda en vivo y detalle con métricas e historial
 * (réplica de ClientsPage.qml).
 */
import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { ClientDialog } from '../components/ClientDialog'
import { Button, ConfirmDialog, EmptyState, SectionCard, TextInput } from '../components/ui'
import { dateTimeOf, money } from '../lib/format'
import type { ClientRow } from '@shared/types'

/** Resultado de clients:detail (cliente, historial, ventas y puntos). */
type ClientDetail = Awaited<ReturnType<typeof api.clients.detail>>

/** Lee un campo de texto de una fila devuelta por el backend. */
function text(value: unknown): string {
  if (typeof value === 'string') return value
  if (value === null || value === undefined) return ''
  return String(value)
}

export function ClientsPage(props: {
  openNew: boolean
  onOpenNewHandled: () => void
}): React.JSX.Element {
  const { openNew, onOpenNewHandled } = props
  const [clients, setClients] = useState<ClientRow[]>([])
  const [selected, setSelected] = useState<ClientRow | null>(null)
  const [detail, setDetail] = useState<ClientDetail | null>(null)
  const [query, setQuery] = useState('')
  const [dialogClient, setDialogClient] = useState<ClientRow | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [error, setError] = useState('')
  const handledNew = useRef(false)

  // Búsqueda en vivo.
  useEffect(() => {
    let alive = true
    void api.clients
      .search(query)
      .then((rows) => {
        if (alive) setClients(rows)
      })
      .catch(() => {
        if (alive) setClients([])
      })
    return () => {
      alive = false
    }
  }, [query])

  // La prop openNew abre el diálogo una sola vez y se confirma el consumo.
  useEffect(() => {
    if (openNew && !handledNew.current) {
      handledNew.current = true
      setDialogClient(null)
      setDialogOpen(true)
      onOpenNewHandled()
    } else if (!openNew) {
      handledNew.current = false
    }
  }, [openNew, onOpenNewHandled])

  const current: ClientRow | null = detail?.client ?? selected

  const loadDetail = (clientId: number): void => {
    void api.clients
      .detail(clientId)
      .then((result) => setDetail(result.ok ? result : null))
      .catch(() => setDetail(null))
  }

  const refresh = (): void => {
    void api.clients
      .search(query)
      .then(setClients)
      .catch(() => setClients([]))
  }

  const selectClient = (client: ClientRow): void => {
    setSelected(client)
    setError('')
    loadDetail(client.id)
  }

  const openCreate = (): void => {
    setDialogClient(null)
    setDialogOpen(true)
  }

  const openEdit = (): void => {
    if (!current) return
    setDialogClient(current)
    setDialogOpen(true)
  }

  const sendWhatsApp = (): void => {
    if (!current) return
    const phone = current.phone || ''
    const name = current.name || ''
    void api.whatsapp.openChat(phone, `Hola ${name}`).catch(() => false)
  }

  const removeClient = (): void => {
    if (!selected) return
    void (async () => {
      try {
        const result = await api.clients.remove(selected.id)
        if (!result.ok) {
          setError(result.error ?? 'No se pudo eliminar el cliente.')
          return
        }
        setConfirmOpen(false)
        setSelected(null)
        setDetail(null)
        setError('')
        refresh()
      } catch (exception) {
        setError(
          exception instanceof Error ? exception.message : 'No se pudo eliminar el cliente.'
        )
      }
    })()
  }

  const history = detail?.history ?? []

  return (
    <div className="flex h-full min-h-0 min-w-0 gap-3">
      {/* ---------- Listado ---------- */}
      <div className="flex w-[400px] shrink-0 flex-col gap-2.5">
        <div className="flex items-center gap-3">
          <h2 className="min-w-0 flex-1 text-[20px] font-bold tracking-[-0.01em] text-bp-text">
            Clientes
          </h2>
          <Button onClick={openCreate}>+ Nuevo</Button>
        </div>
        <TextInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar por nombre o teléfono…"
        />
        <div className="bp-stagger flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
          {clients.length === 0 ? (
            <EmptyState>Sin clientes.</EmptyState>
          ) : (
            clients.map((client) => {
              const active = selected?.id === client.id
              return (
                <button
                  key={client.id}
                  type="button"
                  onClick={() => selectClient(client)}
                  className={[
                    'flex h-16 items-center gap-2.5 rounded-[14px] border px-3 text-left shadow-card',
                    active
                      ? 'border-bp-accent/40 bg-bp-accentSoft shadow-[inset_0_0_0_1px_rgb(71_120_232/0.18)]'
                      : 'border-bp-border/70 bg-white hover:border-bp-accent/40'
                  ].join(' ')}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-bp-accent text-[15px] font-bold text-white shadow-[0_4px_12px_-6px_rgb(71_120_232/0.75)]">
                    {(client.name || '?').charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-bold text-bp-text">
                      {client.name}
                    </span>
                    <span className="block truncate text-[11px] text-bp-textSecondary">
                      {(client.phone || 'sin teléfono') + '  ·  ' + client.points + ' pts'}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] font-semibold text-bp-textSecondary">
                    {(client.visits ?? 0)} visitas
                  </span>
                </button>
              )
            })
          )}
        </div>
      </div>

      {/* ---------- Detalle ---------- */}
      <div className="min-w-0 flex-1">
        {current ? (
          <SectionCard className="flex h-full flex-col gap-3">
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[20px] font-bold tracking-[-0.01em] text-bp-text">
                  {current.name}
                </p>
                <p className="text-[13px] text-bp-textSecondary">
                  {current.phone || 'Sin teléfono'}
                </p>
              </div>
              <Button variant="subtle" onClick={openEdit}>
                Editar
              </Button>
              <Button variant="subtle" onClick={sendWhatsApp}>
                WhatsApp
              </Button>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {[
                { label: 'Visitas', value: String(current.visits ?? 0) },
                { label: 'Total gastado', value: money(current.total_spent ?? 0) },
                { label: 'Puntos', value: String(current.points ?? 0) }
              ].map((metric) => (
                <div
                  key={metric.label}
                  className="min-w-[104px] rounded-[12px] bg-bp-bg px-3.5 py-2.5"
                >
                  <p className="text-[22px] font-bold tracking-[-0.02em] text-bp-accent">
                    {metric.value}
                  </p>
                  <p className="text-[11px] text-bp-textSecondary">{metric.label}</p>
                </div>
              ))}
            </div>

            <p className="text-[15px] font-bold tracking-[-0.01em] text-bp-text">
              Historial de visitas
            </p>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {history.length === 0 ? (
                <EmptyState>Aún no hay visitas registradas.</EmptyState>
              ) : (
                <div className="bp-stagger flex flex-col gap-2">
                  {history.map((row, index) => (
                    <div
                      key={index}
                      className="flex h-[54px] items-center gap-3 rounded-[12px] bg-bp-bg px-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-bold text-bp-text">
                          {dateTimeOf(text(row.starts_at))}
                        </p>
                        <p className="truncate text-[11px] text-bp-textSecondary">
                          {text(row.services)}
                        </p>
                      </div>
                      <p className="shrink-0 text-[11px] text-bp-textSecondary">
                        {text(row.barber)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {error ? <p className="text-[11px] text-bp-danger">{error}</p> : null}

            <Button variant="danger" className="self-start" onClick={() => setConfirmOpen(true)}>
              Eliminar cliente
            </Button>
          </SectionCard>
        ) : (
          <SectionCard className="flex h-full items-center justify-center border-dashed bg-bp-surfaceAlt/40">
            <p className="text-[13px] text-bp-textSecondary">
              Selecciona un cliente para ver su detalle
            </p>
          </SectionCard>
        )}
      </div>

      <ClientDialog
        open={dialogOpen}
        client={dialogClient}
        onClose={() => setDialogOpen(false)}
        onSaved={() => {
          refresh()
          if (selected) loadDetail(selected.id)
        }}
      />

      <ConfirmDialog
        open={confirmOpen && selected !== null}
        title="Eliminar cliente"
        message={`¿Eliminar a ${current?.name ?? ''}?\nSe borrará su historial de puntos y se desvinculará de sus citas y ventas.`}
        confirmLabel="Eliminar"
        onConfirm={removeClient}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  )
}