/** Estado de sesión: login, asistente inicial, navegación y datos globales. */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode
} from 'react'
import { api } from '../api'

export type PageId =
  | 'dashboard'
  | 'agenda'
  | 'clients'
  | 'services'
  | 'barbers'
  | 'cash'
  | 'loyalty'
  | 'reports'
  | 'notifications'
  | 'settings'

interface SessionValue {
  logged: boolean
  firstRun: boolean
  page: PageId
  businessName: string
  moreOpen: boolean
  setMoreOpen: (open: boolean) => void
  goTo: (page: PageId) => void
  login: (user: string, password: string) => Promise<string | null>
  completeWizard: (name: string, phone: string, address: string) => Promise<string | null>
  logout: () => void
  refreshBusinessName: () => Promise<void>
  openNewClient: boolean
  setOpenNewClient: (value: boolean) => void
  openNewAppointment: boolean
  setOpenNewAppointment: (value: boolean) => void
  quickSaleOpen: boolean
  setQuickSaleOpen: (value: boolean) => void
  quickChargeOpen: boolean
  setQuickChargeOpen: (value: boolean) => void
}

const SessionContext = createContext<SessionValue | null>(null)

/** ¿Está configurado el negocio? Decide si aparece el asistente inicial. */
export async function isBusinessConfigured(): Promise<boolean> {
  try {
    return (await api.settings.getValue('business.configured')) === true
  } catch {
    return false
  }
}

export function SessionProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [logged, setLogged] = useState(false)
  const [firstRun, setFirstRun] = useState(false)
  const [page, setPage] = useState<PageId>('dashboard')
  const [businessName, setBusinessName] = useState('')
  const [moreOpen, setMoreOpen] = useState(false)
  const [openNewClient, setOpenNewClient] = useState(false)
  const [openNewAppointment, setOpenNewAppointment] = useState(false)
  const [quickSaleOpen, setQuickSaleOpen] = useState(false)
  const [quickChargeOpen, setQuickChargeOpen] = useState(false)

  const refreshBusinessName = useCallback(async () => {
    try {
      const profile = await api.settings.businessProfile()
      setBusinessName(profile.name || '')
    } catch {
      setBusinessName('')
    }
  }, [])

  const login = useCallback(
    async (user: string, password: string): Promise<string | null> => {
      const ok = await api.auth.login(user, password)
      if (!ok) return 'Usuario o contraseña incorrectos.'
      setLogged(true)
      try {
        const profile = await api.settings.businessProfile()
        setBusinessName(profile.name || '')
        setFirstRun(!(await isBusinessConfigured()))
      } catch {
        setFirstRun(false)
      }
      return null
    },
    []
  )

  const completeWizard = useCallback(
    async (name: string, phone: string, address: string): Promise<string | null> => {
      try {
        const result = await api.settings.saveBusinessProfile({ name, phone, address })
        if (!result.ok) return result.error ?? 'No se pudo guardar el negocio.'
        setFirstRun(false)
        await refreshBusinessName()
        return null
      } catch (error) {
        return error instanceof Error ? error.message : String(error)
      }
    },
    [refreshBusinessName]
  )

  const logout = useCallback(() => {
    setLogged(false)
    setFirstRun(false)
    setPage('dashboard')
    setMoreOpen(false)
  }, [])

  const goTo = useCallback((next: PageId) => {
    setPage(next)
    setMoreOpen(false)
  }, [])

  const value = useMemo<SessionValue>(
    () => ({
      logged,
      firstRun,
      page,
      businessName,
      moreOpen,
      setMoreOpen,
      goTo,
      login,
      completeWizard,
      logout,
      refreshBusinessName,
      openNewClient,
      setOpenNewClient,
      openNewAppointment,
      setOpenNewAppointment,
      quickSaleOpen,
      setQuickSaleOpen,
      quickChargeOpen,
      setQuickChargeOpen
    }),
    [
      logged,
      firstRun,
      page,
      businessName,
      moreOpen,
      goTo,
      login,
      completeWizard,
      logout,
      refreshBusinessName,
      openNewClient,
      openNewAppointment,
      quickSaleOpen,
      quickChargeOpen
    ]
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession debe usarse dentro de SessionProvider')
  return value
}