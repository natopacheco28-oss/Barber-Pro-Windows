/** Catálogo de servicios (réplica de la pantalla «Servicios» de la app QML). */
import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import { Button, Field, Modal, Pill, TextArea, TextInput } from '../components/ui'
import { digitsOnly, money, numeric } from '../lib/format'
import type { ServiceRow } from '@shared/types'

interface ServiceDraft {
  id: number | null
  name: string
  description: string
  price: string
  duration: string
}

const EMPTY_DRAFT: ServiceDraft = {
  id: null,
  name: '',
  description: '',
  price: '',
  duration: ''
}

export function ServicesPage(): React.JSX.Element {
  const [rows, setRows] = useState<ServiceRow[]>([])
  const [draft, setDraft] = useState<ServiceDraft | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async (): Promise<void> => {
    try {
      setRows(await api.services.list())
    } catch {
      setRows([])
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const openNew = (): void => {
    setError('')
    setDraft({ ...EMPTY_DRAFT })
  }

  const openEdit = (row: ServiceRow): void => {
    setError('')
    setDraft({
      id: row.id,
      name: row.name ?? '',
      description: row.description ?? '',
      price: String(row.price ?? 0),
      duration: String(row.duration_min ?? 30)
    })
  }

  const toggleActive = async (row: ServiceRow): Promise<void> => {
    try {
      await api.services.setActive(row.id, !row.active)
    } catch {
      // El backend responde por IPC; si falla la marcación solo se omite.
    }
    await load()
  }

  const save = async (): Promise<void> => {
    if (!draft) return
    const result = await api.services.save({
      id: draft.id,
      name: draft.name,
      description: draft.description,
      price: Number(draft.price || 0),
      duration_min: Number(draft.duration || 0)
    })
    if (!result.ok) {
      setError(result.error ?? 'No se pudo guardar el servicio.')
      return
    }
    setDraft(null)
    setError('')
    await load()
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="mx-auto flex w-full max-w-[980px] min-h-0 flex-1 flex-col gap-2.5">
        <header className="flex shrink-0 items-center justify-between gap-3">
          <h1 className="text-[18px] font-bold tracking-[-0.01em] text-bp-text">Servicios</h1>
          <Button onClick={openNew}>+ Nuevo servicio</Button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto rounded-[16px] border border-bp-border/70 bg-white shadow-card">
          <div className="flex items-center gap-3 border-b border-bp-border/70 px-4 py-2.5">
            <span className="min-w-0 flex-1 text-[11px] font-bold tracking-[0.06em] text-bp-textSecondary">
              SERVICIO
            </span>
            <span className="w-[90px] text-[11px] font-bold tracking-[0.06em] text-bp-textSecondary">
              DURACIÓN
            </span>
            <span className="w-[100px] text-[11px] font-bold tracking-[0.06em] text-bp-textSecondary">PRECIO</span>
            <span className="w-[90px] text-[11px] font-bold tracking-[0.06em] text-bp-textSecondary">ESTADO</span>
            <span className="w-[150px]" />
          </div>

          {rows.map((row, index) => (
            <div
              key={row.id}
              className={[
                'flex h-[46px] items-center gap-3 px-4',
                index % 2 === 0 ? 'bg-white' : 'bg-bp-surfaceAlt/60'
              ].join(' ')}
            >
              <div className="min-w-0 flex-1">
                <span
                  className={`block truncate text-[13px] font-bold ${
                    row.active ? 'text-bp-text' : 'text-bp-textSecondary'
                  }`}
                >
                  {row.name}
                </span>
                {row.description ? (
                  <span className="block truncate text-[11px] text-bp-textSecondary">
                    {row.description}
                  </span>
                ) : null}
              </div>
              <span className="w-[90px] text-[13px] text-bp-text">{row.duration_min} min</span>
              <span className="w-[100px] text-[13px] text-bp-text">{money(row.price)}</span>
              <div className="w-[90px]">
                <Pill tone={row.active ? 'success' : 'neutral'}>
                  {row.active ? 'Activo' : 'Inactivo'}
                </Pill>
              </div>
              <div className="flex w-[150px] items-center gap-2">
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
                  {row.active ? 'Pausar' : 'Activar'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {draft ? (
        <Modal
          open
          title={draft.id ? 'Editar servicio' : 'Nuevo servicio'}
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
            <Field label="Nombre del servicio *">
              <TextInput
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                placeholder="Corte clásico"
              />
            </Field>
            <Field label="Descripción (opcional)">
              <TextArea
                value={draft.description}
                onChange={(event) => setDraft({ ...draft, description: event.target.value })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Precio ($)">
                <TextInput
                  value={draft.price}
                  onChange={(event) =>
                    setDraft({ ...draft, price: numeric(event.target.value) })
                  }
                  placeholder="0.00"
                  inputMode="decimal"
                />
              </Field>
              <Field label="Duración (min)">
                <TextInput
                  value={draft.duration}
                  onChange={(event) =>
                    setDraft({ ...draft, duration: digitsOnly(event.target.value) })
                  }
                  placeholder="30"
                  inputMode="numeric"
                />
              </Field>
            </div>
            {error ? <p className="text-[11px] text-bp-danger">{error}</p> : null}
          </div>
        </Modal>
      ) : null}
    </div>
  )
}