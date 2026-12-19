/** Pantalla de acceso (réplica del login de Main.qml, con acabado de marca). */
import { useEffect, useState } from 'react'
import { useSession } from '../state/SessionContext'
import { api } from '../api'
import { Button, Checkbox, Field, Modal, TextInput } from '../components/ui'
import { DEFAULT_USER } from '@shared/constants'

/** Pasos del restaurado de usuario desde una copia completa. */
type RestoreStep = 'key' | 'choose'

export function LoginScreen(): React.JSX.Element {
  const { login } = useSession()
  const [user, setUser] = useState(DEFAULT_USER)
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Restaurar usuario desde copia de seguridad completa.
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [step, setStep] = useState<RestoreStep>('key')
  const [masterKey, setMasterKey] = useState('')
  const [copies, setCopies] = useState<Array<{ name: string; path: string; modified: string }>>([])
  const [selected, setSelected] = useState('')
  const [restoreError, setRestoreError] = useState('')
  const [restoreBusy, setRestoreBusy] = useState(false)
  const [picking, setPicking] = useState(false)

  // Al abrir: recuperar usuario y contraseña recordados (si los hay).
  useEffect(() => {
    let vivo = true
    void api.auth
      .remembered()
      .then((guardado) => {
        if (!vivo || !guardado) return
        setUser(guardado.user)
        setPassword(guardado.password)
        setRemember(true)
        window.setTimeout(() => document.getElementById('login-password')?.focus(), 60)
      })
      .catch(() => {
        window.setTimeout(() => document.getElementById('login-password')?.focus(), 60)
      })
    return () => {
      vivo = false
    }
  }, [])

  const submit = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const message = await login(user, password)
      if (message) {
        setError(message)
        return
      }
      // Guardar u olvidar las credenciales según la casilla.
      void api.auth.remember(user, password, remember)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const openRestore = (): void => {
    setRestoreOpen(true)
    setStep('key')
    setMasterKey('')
    setSelected('')
    setRestoreError('')
  }

  /** Verifica la clave maestra; si es correcta, lista las copias completas. */
  const checkMasterKey = async (): Promise<void> => {
    if (restoreBusy) return
    setRestoreBusy(true)
    setRestoreError('')
    try {
      const ok = await api.auth.verifyMaster(masterKey)
      if (!ok) {
        setRestoreError('La clave maestra no es correcta.')
        return
      }
      const list = await api.maintenance.listFullBackups()
      setCopies(list)
      setSelected(list.length > 0 ? list[0].path : '')
      setStep('choose')
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : String(err))
    } finally {
      setRestoreBusy(false)
    }
  }

  /** Abre el selector de archivos para elegir una copia de otro equipo. */
  const pickFile = async (): Promise<void> => {
    setPicking(true)
    setRestoreError('')
    try {
      const { path } = await api.maintenance.pickBackupFile()
      if (path) setSelected(path)
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : String(err))
    } finally {
      setPicking(false)
    }
  }

  const restore = async (): Promise<void> => {
    if (restoreBusy) return
    if (!selected) {
      setRestoreError('Elige una copia completa (.zip).')
      return
    }
    setRestoreBusy(true)
    setRestoreError('')
    try {
      const result = await api.maintenance.restoreFull(selected)
      if (!result.ok) {
        setRestoreError(result.error ?? 'No se pudo restaurar la copia.')
        return
      }
      // Datos y credenciales restaurados: volver a un estado limpio de sesión.
      window.location.reload()
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : String(err))
    } finally {
      setRestoreBusy(false)
    }
  }

  return (
    <div className="relative flex h-full items-center justify-center overflow-hidden bg-bp-bg p-6">
      {/* Fondo de marca: azul eléctrico muy tenue, sin robar atención */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-bp-accent/8 blur-3xl"
      />

      <div className="bp-page-enter relative w-full max-w-[400px]">
        <div className="mb-7 flex flex-col items-center gap-3 text-center">
          <img
            src="./assets/logo.png"
            alt="Barber Pro"
            className="h-24 w-24 rounded-full border border-bp-border/70 bg-white object-contain p-1 shadow-card"
          />
          <div>
            <h1 className="text-[26px] font-bold tracking-[-0.02em] text-bp-text">BARBER PRO</h1>
            <p className="mt-1 text-[13px] text-bp-textSecondary">
              Administración profesional de barberías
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
          <Field label="Usuario">
            <TextInput
              value={user}
              onChange={(event) => setUser(event.target.value)}
              autoComplete="username"
              spellCheck={false}
            />
          </Field>
          <Field label="Contraseña">
            <TextInput
              id="login-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              onKeyDown={(event) => {
                if (event.key === 'Enter') void submit()
              }}
            />
          </Field>

          <div className="flex items-center justify-between gap-3">
            <Checkbox
              checked={remember}
              onChange={setRemember}
              label="Recordar usuario y contraseña"
            />
          </div>

          {error ? (
            <p className="rounded-[10px] bg-bp-dangerSoft px-3 py-2 text-[12px] font-medium text-bp-danger">
              {error}
            </p>
          ) : null}

          <Button type="submit" className="h-12 w-full text-[14px]" disabled={busy}>
            Iniciar sesión
          </Button>

          <Button
            variant="subtle"
            className="h-11 w-full"
            onClick={openRestore}
            disabled={busy}
          >
            Restaurar usuario…
          </Button>
        </form>

        <p className="mt-5 text-center text-[11px] text-bp-textSecondary">
          Barber Pro — powered by Nathanael Pacheco
        </p>
      </div>

      {/* ---- Restaurar usuario desde copia completa ---- */}
      <Modal
        open={restoreOpen}
        title="Restaurar usuario"
        onClose={() => setRestoreOpen(false)}
        width={460}
        footer={
          step === 'key' ? (
            <>
              <Button variant="subtle" onClick={() => setRestoreOpen(false)}>
                Cancelar
              </Button>
              <Button onClick={() => void checkMasterKey()} disabled={restoreBusy}>
                Continuar
              </Button>
            </>
          ) : (
            <>
              <Button variant="subtle" onClick={() => setStep('key')}>
                Atrás
              </Button>
              <Button onClick={() => void restore()} disabled={restoreBusy}>
                Restaurar copia
              </Button>
            </>
          )
        }
      >
        {step === 'key' ? (
          <div className="flex flex-col gap-3">
            <p className="text-[12px] leading-relaxed text-bp-textSecondary">
              Restaurar el usuario y sus datos requiere la <b>clave maestra</b>. Sólo
              la conoce quien administra el programa.
            </p>
            <Field label="Clave maestra">
              <TextInput
                type="password"
                value={masterKey}
                onChange={(event) => setMasterKey(event.target.value)}
                autoFocus
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void checkMasterKey()
                }}
              />
            </Field>
            {restoreError ? (
              <p className="rounded-[10px] bg-bp-dangerSoft px-3 py-2 text-[11px] font-medium text-bp-danger">
                {restoreError}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-[12px] leading-relaxed text-bp-textSecondary">
              Elige la copia completa a restaurar. Incluye citas, clientes,
              configuración del negocio y las credenciales de acceso.
            </p>

            {copies.length === 0 ? (
              <p className="rounded-[10px] bg-bp-warningSoft px-3 py-2 text-[11px] font-medium text-bp-warning">
                No hay copias completas en este equipo. Puedes elegir un archivo
                .zip de otra ubicación.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {copies.map((copy) => (
                  <li key={copy.path}>
                    <label
                      className={[
                        'flex cursor-pointer items-center gap-2.5 rounded-[12px] border px-3 py-2',
                        selected === copy.path
                          ? 'border-bp-accent bg-bp-accentSoft'
                          : 'border-bp-border bg-white hover:bg-bp-surfaceAlt'
                      ].join(' ')}
                    >
                      <input
                        type="radio"
                        name="copia"
                        checked={selected === copy.path}
                        onChange={() => setSelected(copy.path)}
                      />
                      <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-bp-text">
                        {copy.name}
                      </span>
                      <span className="shrink-0 text-[11px] text-bp-textSecondary">
                        {copy.modified}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}

            <Button
              variant="subtle"
              className="h-10"
              onClick={() => void pickFile()}
              disabled={restoreBusy || picking}
            >
              {picking ? 'Abriendo…' : 'Buscar archivo .zip…'}
            </Button>

            {selected && !copies.some((copy) => copy.path === selected) ? (
              <p className="text-[11px] text-bp-textSecondary">Archivo elegido: {selected}</p>
            ) : null}

            {restoreError ? (
              <p className="rounded-[10px] bg-bp-dangerSoft px-3 py-2 text-[11px] font-medium text-bp-danger">
                {restoreError}
              </p>
            ) : null}
          </div>
        )}
      </Modal>
    </div>
  )
}