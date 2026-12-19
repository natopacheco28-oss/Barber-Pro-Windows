/** Asistente inicial: primer arranque sin negocio configurado. */
import { useState } from 'react'
import { useSession } from '../state/SessionContext'
import { Button, Field, TextInput } from '../components/ui'

export function WizardScreen(): React.JSX.Element {
  const { completeWizard } = useSession()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (): Promise<void> => {
    if (!name.trim()) {
      setError('El nombre es obligatorio.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const message = await completeWizard(name.trim(), phone.trim(), address.trim())
      if (message) setError(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative flex h-full items-center justify-center overflow-hidden bg-bp-bg p-6">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-bp-accent/8 blur-3xl"
      />
      <div className="bp-page-enter relative w-full max-w-[420px]">
        <div className="mb-7 flex flex-col items-center gap-3 text-center">
          <img
            src="./assets/logo.png"
            alt="Barber Pro"
            className="h-[104px] w-[104px] rounded-full border border-bp-border/70 bg-white object-contain p-1 shadow-card"
          />
          <div>
            <h1 className="text-[24px] font-bold tracking-[-0.02em] text-bp-text">
              ¡Bienvenido a Barber Pro!
            </h1>
            <p className="mt-1 text-[13px] text-bp-textSecondary">
              Configura tu negocio para empezar.
            </p>
          </div>
        </div>

        <form
          className="flex flex-col gap-4 rounded-[16px] border border-bp-border/70 bg-white p-5 shadow-raised"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <Field label="Nombre de la barbería *">
            <TextInput value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Teléfono del negocio">
            <TextInput value={phone} onChange={(event) => setPhone(event.target.value)} />
          </Field>
          <Field label="Dirección">
            <TextInput value={address} onChange={(event) => setAddress(event.target.value)} />
          </Field>
          {error ? (
            <p className="rounded-[10px] bg-bp-dangerSoft px-3 py-2 text-[12px] font-medium text-bp-danger">
              {error}
            </p>
          ) : null}
          <Button type="submit" className="h-12 w-full text-[14px]" disabled={busy}>
            Crear negocio
          </Button>
        </form>
      </div>
    </div>
  )
}