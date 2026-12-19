/** Diálogo «Cambiar usuario y contraseña» (Ctrl+M). */
import { useEffect, useState } from 'react'
import { api } from '../api'
import { useToast } from '../state/ToastContext'
import { Button, Field, Modal, TextInput } from '../components/ui'

export function CredentialsDialog({
  open,
  onClose
}: {
  open: boolean
  onClose: () => void
}): React.JSX.Element {
  const { show } = useToast()
  const [newUser, setNewUser] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setNewUser('')
      setNewPassword('')
      setConfirm('')
      setError('')
    }
  }, [open])

  const submit = async (): Promise<void> => {
    const message = await api.auth.changeCredentials(newUser, newPassword, confirm)
    if (message) {
      setError(message)
      return
    }
    show('Usuario y contraseña actualizados.', 'ok')
    onClose()
  }

  return (
    <Modal
      open={open}
      title="Cambiar usuario y contraseña"
      onClose={onClose}
      width={380}
      footer={
        <>
          <Button variant="subtle" onClick={onClose}>
            Cancelar
          </Button>
          <Button className="h-12" onClick={() => void submit()}>Guardar</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <Field label="Nuevo usuario">
          <TextInput value={newUser} onChange={(event) => setNewUser(event.target.value)} />
        </Field>
        <Field label="Nueva contraseña">
          <TextInput
            type="password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
          />
        </Field>
        <Field label="Repetir contraseña">
          <TextInput
            type="password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void submit()
            }}
          />
        </Field>
        {error ? (
          <p className="rounded-[10px] bg-bp-dangerSoft px-3 py-2 text-[11px] font-medium text-bp-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  )
}