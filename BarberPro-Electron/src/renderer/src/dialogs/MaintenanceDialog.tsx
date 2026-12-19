/** Diálogo «Mantenimiento» (Ctrl+P) con clave maestra, respaldos y reseteos. */
import { useEffect, useState } from 'react'
import { api } from '../api'
import { Button, ConfirmDialog, Field, Modal, SectionCard, TextInput } from '../components/ui'

type Step = 'verify' | 'setup' | 'menu'

export function MaintenanceDialog({
  open,
  onClose
}: {
  open: boolean
  onClose: () => void
}): React.JSX.Element {
  const [step, setStep] = useState<Step>('verify')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [okText, setOkText] = useState('')
  const [busy, setBusy] = useState(false)

  // Reseteos
  const [confirmWipe, setConfirmWipe] = useState('')

  // Sub-diálogos
  const [changeMasterOpen, setChangeMasterOpen] = useState(false)
  const [demoConfirmOpen, setDemoConfirmOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    setError('')
    setOkText('')
    setPassword('')
    setConfirm('')
    setConfirmWipe('')
    void (async () => {
      try {
        const needs = await api.auth.needsMasterSetup()
        setStep(needs ? 'setup' : 'verify')
      } catch {
        setStep('verify')
      }
    })()
  }, [open])

  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }

  const submitStep = (): void => {
    setError('')
    setOkText('')
    if (step === 'setup') {
      void run(async () => {
        const message = await api.auth.configureMaster(password, confirm)
        if (message) {
          setError(message)
          return
        }
        setPassword('')
        setConfirm('')
        setStep('verify')
      })
      return
    }
    void run(async () => {
      const ok = await api.auth.verifyMaster(password)
      if (!ok) {
        setError('Clave incorrecta.')
        return
      }
      setPassword('')
      setStep('menu')
    })
  }

  /** Borra TODA la información del programa y vuelve al inicio de sesión. */
  const doWipeEverything = (): void => {
    void run(async () => {
      const result = await api.maintenance.resetEverything('REINICIAR')
      if (!result.ok) {
        setError(result.error ?? 'No se pudo borrar la información.')
        return
      }
      setOkText(
        `Información borrada. Copia de seguridad completa creada: ${result.backup ?? ''}.`
      )
      window.setTimeout(() => window.location.reload(), 1200)
    })
  }

  const doLoadDemo = (): void => {
    void run(async () => {
      const result = await api.maintenance.loadDemo()
      if (result.ok) setOkText(result.message ?? 'Datos de demostración cargados.')
      else setError(result.error ?? 'No se pudieron cargar los datos de demostración.')
    })
  }

  return (
    <>
      <Modal
        open={open}
        title="Mantenimiento"
        onClose={onClose}
        width={480}
        footer={
          step === 'menu' ? (
            <Button variant="subtle" onClick={onClose}>
              Cerrar
            </Button>
          ) : (
            <>
              <Button variant="subtle" onClick={onClose}>
                Cancelar
              </Button>
              <Button className="h-12" onClick={submitStep} disabled={busy}>
                {step === 'setup' ? 'Crear clave' : 'Acceder'}
              </Button>
            </>
          )
        }
      >
        {step === 'menu' ? (
          <div className="flex flex-col gap-3">
            <p className="rounded-[12px] border border-bp-warning/25 bg-bp-warningSoft px-3.5 py-2.5 text-[11px] font-medium leading-relaxed text-bp-warning">
              Operaciones destructivas: antes de borrar se crea una copia de seguridad completa.
            </p>
            <p className="rounded-[12px] bg-bp-surfaceAlt/60 px-3 py-2.5 text-[11px] leading-relaxed text-bp-textSecondary">
              Los respaldos de datos están en <b>Ajustes → Respaldos</b>: desde allí eliges
              dónde guardar la copia completa del programa.
            </p>
            <div className="h-px w-full bg-bp-border/70" />
            <div className="rounded-[16px] border border-bp-border/70 bg-bp-surfaceAlt/60 p-4 shadow-card">
              <p className="mb-2 text-[13px] font-bold tracking-[-0.01em] text-bp-text">
                Probar el programa
              </p>
              <p className="mb-3 text-[11px] leading-relaxed text-bp-textSecondary">
                Carga datos de demostración (barberos, clientes, citas, caja, ventas, puntos y
                notificaciones) para revisar todas las pantallas. Cuando termines, bórralos con
                <b>Borrar toda la información</b> y el programa queda listo para el cliente.
              </p>
              <Button
                variant="subtle"
                className="h-11 w-full"
                disabled={busy}
                onClick={() => setDemoConfirmOpen(true)}
              >
                Cargar datos de demostración
              </Button>
            </div>
            <Button
              variant="subtle"
              className="h-11 w-full"
              onClick={() => setChangeMasterOpen(true)}
            >
              Cambiar clave maestra
            </Button>

            <div className="h-px w-full bg-bp-border/70" />
            <SectionCard className="border-bp-danger/25">
              <p className="mb-3 text-[11px] leading-relaxed text-bp-textSecondary">
                Borra <b>toda</b> la información del programa: clientes, barberos, servicios,
                citas, ventas, caja, puntos, configuración y credenciales de acceso. Antes se
                crea una copia de seguridad completa automática, que podrás restaurar con
                «Restaurar usuario» en la pantalla de inicio.
              </p>
              <Field label="Escribe REINICIAR para confirmar">
                <TextInput
                  value={confirmWipe}
                  onChange={(event) => setConfirmWipe(event.target.value)}
                />
              </Field>
              <Button
                variant="danger"
                className="mt-3 h-11 w-full"
                disabled={confirmWipe.trim().toUpperCase() !== 'REINICIAR' || busy}
                onClick={doWipeEverything}
              >
                Borrar toda la información
              </Button>
            </SectionCard>
            {error ? (
              <p className="rounded-[10px] bg-bp-dangerSoft px-3 py-2 text-[11px] font-medium text-bp-danger">
                {error}
              </p>
            ) : null}
            {okText ? (
              <p className="rounded-[10px] bg-bp-successSoft px-3 py-2 text-[11px] font-medium text-bp-success">
                {okText}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            <p className="text-[13px] leading-relaxed text-bp-textSecondary">
              {step === 'setup'
                ? 'Configura la clave maestra inicial (mínimo 4 caracteres).'
                : 'Introduce la clave maestra para acceder al menú de mantenimiento.'}
            </p>
            <Field label={step === 'setup' ? 'Nueva clave maestra' : 'Clave maestra'}>
              <TextInput
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') submitStep()
                }}
              />
            </Field>
            {step === 'setup' ? (
              <Field label="Repetir clave maestra">
                <TextInput
                  type="password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') submitStep()
                  }}
                />
              </Field>
            ) : null}
            {error ? (
              <p className="rounded-[10px] bg-bp-dangerSoft px-3 py-2 text-[11px] font-medium text-bp-danger">
                {error}
              </p>
            ) : null}
          </div>
        )}
      </Modal>

      <ChangeMasterDialog open={changeMasterOpen} onClose={() => setChangeMasterOpen(false)} />
      <ConfirmDialog
        open={demoConfirmOpen}
        title="Cargar datos de demostración"
        tone="primary"
        confirmLabel="Sí, cargar"
        message={
          'Se crearán barberos, clientes, citas, una sesión de caja con ventas y movimientos, ' +
          'puntos de fidelidad y notificaciones de ejemplo.\n\n' +
          'Bórralos cuando quieras con «Borrar toda la información» ' +
          '(deja el programa como nuevo, con copia de seguridad previa).'
        }
        onCancel={() => setDemoConfirmOpen(false)}
        onConfirm={() => {
          setDemoConfirmOpen(false)
          doLoadDemo()
        }}
      />
    </>
  )
}

function ChangeMasterDialog({
  open,
  onClose
}: {
  open: boolean
  onClose: () => void
}): React.JSX.Element {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [okText, setOkText] = useState('')

  useEffect(() => {
    if (open) {
      setCurrent('')
      setNext('')
      setConfirm('')
      setError('')
      setOkText('')
    }
  }, [open])

  const submit = (): void => {
    void api.auth.changeMaster(current, next, confirm).then((message) => {
      if (message) {
        setError(message)
        return
      }
      setOkText('Clave maestra actualizada.')
      setCurrent('')
      setNext('')
      setConfirm('')
    })
  }

  return (
    <Modal
      open={open}
      title="Cambiar clave maestra"
      onClose={onClose}
      width={400}
      footer={
        <>
          <Button variant="subtle" onClick={onClose}>
            Cancelar
          </Button>
          <Button className="h-12" onClick={submit}>Guardar clave</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <p className="rounded-[12px] bg-bp-surfaceAlt/60 px-3 py-2.5 text-[12px] leading-relaxed text-bp-textSecondary">
          La clave maestra protege el menú de mantenimiento (Ctrl+P).
        </p>
        <Field label="Clave maestra actual">
          <TextInput
            type="password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
          />
        </Field>
        <Field label="Nueva clave maestra (mínimo 4 caracteres)">
          <TextInput type="password" value={next} onChange={(event) => setNext(event.target.value)} />
        </Field>
        <Field label="Repetir nueva clave maestra">
          <TextInput
            type="password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submit()
            }}
          />
        </Field>
        {error ? (
          <p className="rounded-[10px] bg-bp-dangerSoft px-3 py-2 text-[11px] font-medium text-bp-danger">
            {error}
          </p>
        ) : null}
        {okText ? (
          <p className="rounded-[10px] bg-bp-successSoft px-3 py-2 text-[11px] font-medium text-bp-success">
            {okText}
          </p>
        ) : null}
      </div>
    </Modal>
  )
}