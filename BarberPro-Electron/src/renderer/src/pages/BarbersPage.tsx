/** Barberos y productividad del mes (réplica de la pantalla «Barberos» de la app QML). */
import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import { Button, ConfirmDialog, Field, Modal, Select, TextInput } from '../components/ui'
import { money, numeric } from '../lib/format'
import { COMMISSION_TYPE_LABEL } from '../lib/status'
import type { BarbersStatsRow, BarberDayRow } from '@shared/ipc'
import type { CommissionType } from '@shared/constants'

interface BarberDraft {
  id: number | null
  name: string
  phone: string
  specialty: string
  commissionType: CommissionType
  commission: string
  color: string
}

const NEW_DRAFT: BarberDraft = {
  id: null,
  name: '',
  phone: '',
  specialty: '',
  commissionType: 'percent',
  commission: '10',
  color: '#4778E8'
}

export function BarbersPage(): React.JSX.Element {
  const [rows, setRows] = useState<BarbersStatsRow[]>([])
  const [draft, setDraft] = useState<BarberDraft | null>(null)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState<BarbersStatsRow | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const [history, setHistory] = useState<{ barber: BarbersStatsRow; days: BarberDayRow[] } | null>(null)

  const openHistory = async (row: BarbersStatsRow): Promise<void> => {
    try {
      const days = await api.barbers.dailyHistory(row.id, 14)
      setHistory({ barber: row, days })
    } catch {
      setHistory({ barber: row, days: [] })
    }
  }

  const load = useCallback(async (): Promise<void> => {
    try {
      setRows(await api.barbers.stats())
    } catch {
      setRows([])
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const openNew = (): void => {
    setError('')
    setDraft({ ...NEW_DRAFT })
  }

  const openEdit = (row: BarbersStatsRow): void => {
    setError('')
    setDraft({
      id: row.id,
      name: row.name ?? '',
      phone: row.phone ?? '',
      specialty: row.specialty ?? '',
      commissionType: row.commission_type ?? 'percent',
      commission: String(row.commission_value ?? 0),
      color: row.color || '#4778E8'
    })
  }

  const askDelete = (row: BarbersStatsRow): void => {
    setDeleteError('')
    setDeleting(row)
  }

  const toggleActive = async (row: BarbersStatsRow): Promise<void> => {
    try {
      await api.barbers.setActive(row.id, !row.active)
    } catch {
      // El backend responde por IPC; si falla la marcación solo se omite.
    }
    await load()
  }

  const confirmDelete = async (): Promise<void> => {
    if (!deleting) return
    const result = await api.barbers.remove(deleting.id)
    if (!result.ok) {
      setDeleteError(result.error ?? 'No se pudo eliminar el barbero.')
    } else {
      setDeleteError('')
      setDeleting(null)
    }
    await load()
  }

  const save = async (): Promise<void> => {
    if (!draft) return
    const result = await api.barbers.save({
      id: draft.id,
      name: draft.name,
      phone: draft.phone,
      specialty: draft.specialty,
      commission_type: draft.commissionType,
      commission_value: Number(draft.commission || 0),
      color: draft.color.trim() || '#4778E8'
    })
    if (!result.ok) {
      setError(result.error ?? 'No se pudo guardar el barbero.')
      return
    }
    setDraft(null)
    setError('')
    await load()
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="mx-auto flex w-full max-w-[1100px] min-h-0 flex-1 flex-col gap-2.5">
        <header className="flex shrink-0 items-center justify-between gap-3">
          <h1 className="text-[18px] font-bold tracking-[-0.01em] text-bp-text">Barberos</h1>
          <Button onClick={openNew}>+ Nuevo barbero</Button>
        </header>

        <p className="text-[13px] text-bp-textSecondary">
          Ganancias de hoy y historial de cortes diarios y semanales de cada barbero.
        </p>

        {deleteError ? (
          <p
            className="rounded-[12px] bg-bp-warningSoft px-3 py-2 text-[11px] font-semibold text-bp-warning"
            role="alert"
          >
            {deleteError}
          </p>
        ) : null}

        <div className="bp-stagger grid min-h-0 flex-1 gap-3 overflow-y-auto [grid-template-columns:repeat(auto-fill,minmax(280px,1fr))]">
          {rows.map((row) => (
            <article
              key={row.id}
              className={[
                'flex min-h-[180px] flex-col gap-2.5 rounded-[16px] border border-bp-border/70 bg-white p-3 shadow-card',
                row.active ? '' : 'opacity-[0.55]'
              ].join(' ')}
            >
              <div className="flex items-center gap-3">
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[18px] font-bold text-white shadow-card"
                  style={{ backgroundColor: row.color || '#4778E8' }}
                >
                  {row.name.trim().charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-bold text-bp-text">{row.name}</p>
                  <p className="truncate text-[11px] text-bp-textSecondary">
                    {row.specialty || 'Barbero'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="min-w-0">
                  <p className="text-[18px] font-bold tabular-nums text-bp-text">
                    {row.cuts_today ?? 0}
                  </p>
                  <p className="text-[11px] text-bp-textSecondary">cortes (hoy)</p>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[18px] font-bold tabular-nums text-bp-success">
                    {money(row.revenue_today ?? 0)}
                  </p>
                  <p className="text-[11px] text-bp-textSecondary">ganancias (hoy)</p>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[18px] font-bold tabular-nums text-bp-gold">
                    {money(row.commission_today ?? 0)}
                  </p>
                  <p className="text-[11px] text-bp-textSecondary">comisión (hoy)</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-[10px] bg-bp-surfaceAlt/60 px-2.5 py-2 text-[11px] text-bp-textSecondary">
                <span>
                  Semana: <b className="text-bp-text">{row.cuts_week ?? 0}</b> cortes ·{' '}
                  <b className="text-bp-success">{money(row.revenue_week ?? 0)}</b>
                </span>
                <span>
                  Mes: <b className="text-bp-text">{row.cuts_month}</b> cortes ·{' '}
                  <b className="text-bp-success">{money(row.revenue_month)}</b>
                </span>
              </div>

              <p className="text-[11px] text-bp-textSecondary">
                {row.cuts_total} cortes históricos
              </p>

              <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-bp-border/60 pt-3">
                <Button
                  variant="subtle"
                  className="h-8! px-3!"
                  onClick={() => void openHistory(row)}
                >
                  Historial
                </Button>
                <Button
                  variant="subtle"
                  className="h-8! px-3!"
                  onClick={() => openEdit(row)}
                >
                  Editar
                </Button>
                <Button
                  variant="subtle"
                  className="h-8! px-3!"
                  onClick={() => void toggleActive(row)}
                >
                  {row.active ? 'Desactivar' : 'Activar'}
                </Button>
                <Button
                  variant="danger"
                  className="h-8! px-3!"
                  onClick={() => askDelete(row)}
                >
                  Eliminar
                </Button>
              </div>
            </article>
          ))}
        </div>
      </div>

      {history ? (
        <Modal
          open
          title={`Historial de ${history.barber.name}`}
          description="Cortes, ganancias y comisión por día (últimos 14 días)"
          onClose={() => setHistory(null)}
          width={520}
          footer={
            <Button variant="subtle" onClick={() => setHistory(null)}>Cerrar</Button>
          }
        >
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-[10px] bg-bp-surfaceAlt/60 px-2.5 py-2">
                <p className="text-[10px] text-bp-textSecondary">Hoy</p>
                <p className="text-[14px] font-bold text-bp-text">{history.barber.cuts_today ?? 0} cortes</p>
                <p className="text-[12px] font-semibold text-bp-success">{money(history.barber.revenue_today ?? 0)}</p>
              </div>
              <div className="rounded-[10px] bg-bp-surfaceAlt/60 px-2.5 py-2">
                <p className="text-[10px] text-bp-textSecondary">Semana</p>
                <p className="text-[14px] font-bold text-bp-text">{history.barber.cuts_week ?? 0} cortes</p>
                <p className="text-[12px] font-semibold text-bp-success">{money(history.barber.revenue_week ?? 0)}</p>
              </div>
              <div className="rounded-[10px] bg-bp-surfaceAlt/60 px-2.5 py-2">
                <p className="text-[10px] text-bp-textSecondary">Mes</p>
                <p className="text-[14px] font-bold text-bp-text">{history.barber.cuts_month} cortes</p>
                <p className="text-[12px] font-semibold text-bp-success">{money(history.barber.revenue_month)}</p>
              </div>
            </div>
            <div className="max-h-[260px] overflow-y-auto rounded-[12px] border border-bp-border/70">
              {history.days.length === 0 ? (
                <p className="px-3 py-6 text-center text-[12px] text-bp-textSecondary">
                  Sin cortes registrados en los últimos 14 días.
                </p>
              ) : (
                <table className="w-full text-[12px]">
                  <thead className="sticky top-0 bg-bp-surfaceAlt text-bp-textSecondary">
                    <tr>
                      <th className="px-3 py-2 text-left font-bold">Fecha</th>
                      <th className="px-2 py-2 text-right font-bold">Cortes</th>
                      <th className="px-2 py-2 text-right font-bold">Ganancias</th>
                      <th className="px-3 py-2 text-right font-bold">Comisión</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.days.map((day) => (
                      <tr key={day.day} className="border-t border-bp-border/60 text-bp-text">
                        <td className="px-3 py-1.5">{day.day}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{day.cuts}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-bp-success">{money(day.revenue)}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums text-bp-gold">{money(day.commission)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </Modal>
      ) : null}

      {draft ? (
        <Modal
          open
          title={draft.id ? 'Editar barbero' : 'Nuevo barbero'}
          onClose={() => setDraft(null)}
          width={420}
          footer={
            <>
              <Button variant="subtle" onClick={() => setDraft(null)}>
                Cancelar
              </Button>
              <Button onClick={() => void save()}>Guardar</Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <Field label="Nombre *">
              <TextInput
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              />
            </Field>
            <Field label="Teléfono">
              <TextInput
                value={draft.phone}
                onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
              />
            </Field>
            <Field label="Especialidad (ej. cortes clásicos, barba)">
              <TextInput
                value={draft.specialty}
                onChange={(event) => setDraft({ ...draft, specialty: event.target.value })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tipo de comisión">
                <Select
                  value={draft.commissionType}
                  onChange={(event) =>
                    setDraft({ ...draft, commissionType: event.target.value as CommissionType })
                  }
                >
                  <option value="percent">{COMMISSION_TYPE_LABEL.percent}</option>
                  <option value="fixed">{COMMISSION_TYPE_LABEL.fixed}</option>
                </Select>
              </Field>
              <Field label="Comisión">
                <TextInput
                  value={draft.commission}
                  onChange={(event) =>
                    setDraft({ ...draft, commission: numeric(event.target.value) })
                  }
                  placeholder="10"
                  inputMode="decimal"
                />
              </Field>
            </div>
            <Field label="Color identificador (#4778E8)">
              <TextInput
                value={draft.color}
                onChange={(event) => setDraft({ ...draft, color: event.target.value })}
              />
            </Field>
            {error ? <p className="text-[11px] text-bp-danger">{error}</p> : null}
          </div>
        </Modal>
      ) : null}

      <ConfirmDialog
        open={deleting !== null}
        title="Eliminar barbero"
        message={
          deleting
            ? `¿Eliminar a ${deleting.name}?\nSi tiene historial de citas o ventas solo se desactivará.`
            : ''
        }
        confirmLabel="Eliminar"
        onConfirm={() => void confirmDelete()}
        onCancel={() => {
          setDeleting(null)
          setDeleteError('')
        }}
      />
    </div>
  )
}