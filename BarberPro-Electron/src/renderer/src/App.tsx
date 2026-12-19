/** Raíz de la interfaz: shell, login, asistente y diálogos globales. */
import { useEffect, useState } from 'react'
import { SessionProvider, useSession } from './state/SessionContext'
import { ToastProvider } from './state/ToastContext'
import { LoginScreen } from './screens/LoginScreen'
import { WizardScreen } from './screens/WizardScreen'
import { Shell } from './components/Shell'
import { CredentialsDialog } from './dialogs/CredentialsDialog'
import { MaintenanceDialog } from './dialogs/MaintenanceDialog'

function Router(): React.JSX.Element {
  const { logged, firstRun } = useSession()
  const [credentialsOpen, setCredentialsOpen] = useState(false)
  const [maintenanceOpen, setMaintenanceOpen] = useState(false)

  // Atajos globales: Ctrl+M (credenciales) y Ctrl+P (mantenimiento).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!event.ctrlKey || event.altKey) return
      const key = event.key.toLowerCase()
      if (key === 'm') {
        event.preventDefault()
        setCredentialsOpen(true)
      } else if (key === 'p') {
        event.preventDefault()
        setMaintenanceOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  if (!logged) return <LoginScreen />

  return (
    <>
      {firstRun ? (
        <WizardScreen />
      ) : (
        <Shell />
      )}
      <CredentialsDialog open={credentialsOpen} onClose={() => setCredentialsOpen(false)} />
      <MaintenanceDialog open={maintenanceOpen} onClose={() => setMaintenanceOpen(false)} />
    </>
  )
}

export function App(): React.JSX.Element {
  return (
    <ToastProvider>
      <SessionProvider>
        <Router />
      </SessionProvider>
    </ToastProvider>
  )
}