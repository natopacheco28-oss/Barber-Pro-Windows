/**
 * Diálogo «Nuevo cliente» / «Editar cliente» (réplica del diálogo de ClientsPage.qml).
 */
import { useEffect, useState } from 'react'
import { api } from '../api'
import { Button, Field, Modal, TextArea, TextInput } from './ui'
import type { ClientRow } from '@shared/types'

export function ClientDialog({
  open,
  client,
  onClose,
  onSaved
}: {
  open: boolean
  client: ClientRow | null
  onClose: () => void
  onSaved: () => void
}): React.JSX.Element {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(client?.name ?? '')
    setPhone(client?.phone ?? '')
    setNotes(client?.notes ?? '')
    setError('')
  }, [open, client])

  const save = (): void => {
    setError('')
    setBusy(true)
    void (async () => {
      try {
        const result = await api.clients.save({
          id: client?.id ?? null,
          name: name.trim(),
          phone: phone.trim(),
          notes: notes.trim()
        })
        if (!result.ok) {
          setError(result.error ?? 'No se pudo guardar el cliente.')
          return
        }
        onSaved()
        onClose()
      } catch (exception) {
        setError(
          exception instanceof Error ? exception.message : 'No se pudo guardar el cliente.'
        )
      } finally {
        setBusy(false)
      }
    })()
  }

  return (
    <Modal
      open={open}
      title={client ? 'Editar cliente' : 'Nuevo cliente'}
      onClose={onClose}
      width={420}
      footer={
        <>
          <Button variant="subtle" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button onClick={save} disabled={busy}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <Field label="Nombre *">
          <TextInput
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Nombre *"
          />
        </Field>
        <Field label="Teléfono (WhatsApp)">
          <TextInput
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="Teléfono (WhatsApp)"
          />
        </Field>
        <Field label="Notas">
          <TextArea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Notas"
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