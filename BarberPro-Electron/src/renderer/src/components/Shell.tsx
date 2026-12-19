/** Estructura principal: sidebar, barra superior, panel «Más» y páginas. */
import { useEffect, useState, type ReactNode } from 'react'
import { useSession, type PageId } from '../state/SessionContext'
import { api } from '../api'
import { DashboardPage } from '../pages/DashboardPage'
import { AgendaPage } from '../pages/AgendaPage'
import { ClientsPage } from '../pages/ClientsPage'
import { ServicesPage } from '../pages/ServicesPage'
import { BarbersPage } from '../pages/BarbersPage'
import { CashPage } from '../pages/CashPage'
import { LoyaltyPage } from '../pages/LoyaltyPage'
import { ReportsPage } from '../pages/ReportsPage'
import { NotificationsPage } from '../pages/NotificationsPage'
import { SettingsPage } from '../pages/SettingsPage'
import { TileIcon } from './ui'
import { ErrorBoundary } from './ErrorBoundary'

const MORE_PAGES: PageId[] = [
  'barbers',
  'cash',
  'loyalty',
  'reports',
  'notifications',
  'settings'
]

export function Shell(): React.JSX.Element {
  const {
    page,
    businessName,
    moreOpen,
    setMoreOpen,
    logout,
    openNewAppointment,
    setOpenNewAppointment,
    openNewClient,
    setOpenNewClient,
    setQuickSaleOpen,
    setQuickChargeOpen
  } = useSession()

  return (
    <div className="flex h-full w-full overflow-hidden bg-bp-bg">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="bp-page-enter min-h-0 flex-1 overflow-hidden p-3" key={page} data-page={page}>
          {page === 'dashboard' ? (
            <ErrorBoundary nombre="Inicio">
              <DashboardPage
                onQuickSale={() => setQuickSaleOpen(true)}
                onQuickCharge={() => setQuickChargeOpen(true)}
              />
            </ErrorBoundary>
          ) : null}
          {page === 'agenda' ? (
            <ErrorBoundary nombre="Agenda">
              <AgendaPage
                openNew={openNewAppointment}
                onOpenNewHandled={() => setOpenNewAppointment(false)}
              />
            </ErrorBoundary>
          ) : null}
          {page === 'clients' ? (
            <ErrorBoundary nombre="Clientes">
              <ClientsPage openNew={openNewClient} onOpenNewHandled={() => setOpenNewClient(false)} />
            </ErrorBoundary>
          ) : null}
          {page === 'services' ? (
            <ErrorBoundary nombre="Servicios">
              <ServicesPage />
            </ErrorBoundary>
          ) : null}
          {page === 'barbers' ? (
            <ErrorBoundary nombre="Barberos">
              <BarbersPage />
            </ErrorBoundary>
          ) : null}
          {page === 'cash' ? (
            <ErrorBoundary nombre="Caja">
              <CashPage />
            </ErrorBoundary>
          ) : null}
          {page === 'loyalty' ? (
            <ErrorBoundary nombre="Fidelidad">
              <LoyaltyPage />
            </ErrorBoundary>
          ) : null}
          {page === 'reports' ? (
            <ErrorBoundary nombre="Reportes">
              <ReportsPage />
            </ErrorBoundary>
          ) : null}
          {page === 'notifications' ? (
            <ErrorBoundary nombre="Notificaciones">
              <NotificationsPage />
            </ErrorBoundary>
          ) : null}
          {page === 'settings' ? (
            <ErrorBoundary nombre="Ajustes">
              <SettingsPage />
            </ErrorBoundary>
          ) : null}
        </main>
      </div>

      {moreOpen ? (
        <MorePanel
          onClose={() => setMoreOpen(false)}
          onLogout={logout}
          businessName={businessName}
        />
      ) : null}
    </div>
  )
}

function Sidebar(): React.JSX.Element {
  const { goTo, page, setMoreOpen } = useSession()
  const items: Array<{ id: PageId; icon: string; label: string }> = [
    { id: 'dashboard', icon: '🏠', label: 'Inicio' },
    { id: 'agenda', icon: '📅', label: 'Agenda' },
    { id: 'clients', icon: '👥', label: 'Clientes' },
    { id: 'services', icon: '✂️', label: 'Servicios' },
    { id: 'settings', icon: '☰', label: 'Más' }
  ]
  return (
    <aside className="flex w-[88px] shrink-0 flex-col items-center gap-1 border-r border-bp-border/70 bg-white pt-3 pb-4 shadow-[1px_0_0_rgb(16_24_40/0.02)]">
      {/* Marca en la parte superior */}
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-bp-accentDeep text-[11px] font-bold text-bp-gold shadow-card">
        BP
      </div>
      {items.map((item) => {
        const active = item.id === 'settings' ? MORE_PAGES.includes(page) : page === item.id
        return (
          <button
            key={item.id}
            type="button"
            data-nav={item.id}
            title={item.label}
            onClick={() => {
              if (item.id === 'settings') setMoreOpen(true)
              else goTo(item.id)
            }}
            className={[
              'group relative flex h-[62px] w-[76px] flex-col items-center justify-center gap-1 rounded-[14px]',
              active
                ? 'bg-bp-accentSoft text-bp-accentDeep shadow-[inset_0_0_0_1px_rgb(71_120_232/0.18)]'
                : 'text-bp-textSecondary hover:bg-bp-surfaceAlt hover:text-bp-text'
            ].join(' ')}
          >
            <span className="text-[18px] leading-none transition-transform duration-150 group-hover:-translate-y-px">
              {item.icon}
            </span>
            <span className={`text-[11px] ${active ? 'font-bold' : 'font-semibold'}`}>
              {item.label}
            </span>
            {/* Indicador de sección activa */}
            {active ? (
              <span className="absolute -left-[9px] top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full bg-bp-accent" />
            ) : null}
          </button>
        )
      })}
    </aside>
  )
}

function TopBar(): React.JSX.Element {
  const { goTo, businessName } = useSession()
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    const refresh = (): void => {
      void api.notifications.unreadCount().then(setUnread).catch(() => setUnread(0))
    }
    refresh()
    const timer = window.setInterval(refresh, 30_000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between border-b border-bp-border/70 bg-bp-surfaceAlt/80 px-4 backdrop-blur-sm">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="h-2 w-2 shrink-0 rounded-full bg-bp-success shadow-[0_0_0_3px_rgb(30_158_110/0.15)]" />
        <h1 className="truncate text-[16px] font-bold tracking-[-0.01em] text-bp-text">
          {businessName || 'Barber tizimin'}
        </h1>
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Notificaciones"
          title="Notificaciones"
          onClick={() => goTo('notifications')}
          className="relative flex h-10 w-10 items-center justify-center rounded-full text-[18px] text-[#4b5563] hover:bg-white hover:text-bp-text"
        >
          🔔
          {unread > 0 ? (
            <span className="absolute right-1 top-1 min-w-4 rounded-full bg-bp-danger px-1 text-center text-[9px] font-bold leading-4 text-white shadow-[0_0_0_2px_#f8fafc]">
              {unread}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          aria-label="Ajustes"
          title="Ajustes"
          onClick={() => goTo('settings')}
          className="flex h-10 w-10 items-center justify-center rounded-full text-[18px] text-[#4b5563] hover:bg-white hover:text-bp-text"
        >
          ⚙️
        </button>
      </div>
    </header>
  )
}

function MorePanel({
  onClose,
  onLogout
}: {
  onClose: () => void
  onLogout: () => void
  businessName?: string
}): React.JSX.Element {
  const { goTo, setOpenNewAppointment } = useSession()
  const tiles: Array<{
    title: string
    icon: string
    bg: string
    fg: string
    action: () => void
  }> = [
    {
      title: 'Barberos',
      icon: '💈',
      bg: 'bg-bp-tile-blue-bg',
      fg: 'text-bp-tile-blue-fg',
      action: () => goTo('barbers')
    },
    {
      title: 'Caja',
      icon: '💵',
      bg: 'bg-bp-tile-green-bg',
      fg: 'text-bp-tile-green-fg',
      action: () => goTo('cash')
    },
    {
      title: 'Fidelidad',
      icon: '⭐',
      bg: 'bg-bp-tile-amber-bg',
      fg: 'text-bp-tile-amber-fg',
      action: () => goTo('loyalty')
    },
    {
      title: 'Reportes',
      icon: '📊',
      bg: 'bg-bp-tile-slate-bg',
      fg: 'text-bp-tile-slate-fg',
      action: () => goTo('reports')
    },
    {
      title: 'Notificaciones',
      icon: '🔔',
      bg: 'bg-bp-tile-amber-bg',
      fg: 'text-bp-tile-amber-fg',
      action: () => goTo('notifications')
    },
    {
      title: 'Ajustes',
      icon: '⚙️',
      bg: 'bg-bp-tile-slate-bg',
      fg: 'text-bp-tile-slate-fg',
      action: () => goTo('settings')
    },
    {
      title: 'Cerrar sesión',
      icon: '⏻',
      bg: 'bg-bp-tile-rose-bg',
      fg: 'text-bp-tile-rose-fg',
      action: () => onLogout()
    },
    {
      title: 'Nueva cita',
      icon: '+',
      bg: 'bg-bp-tile-blue-bg',
      fg: 'text-bp-tile-blue-fg',
      action: () => {
        goTo('agenda')
        setOpenNewAppointment(true)
      }
    },
    {
      title: 'Cobrar',
      icon: '🧾',
      bg: 'bg-bp-tile-emerald-bg',
      fg: 'text-bp-tile-emerald-fg',
      action: () => goTo('cash')
    }
  ]

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="grid max-h-[70vh] w-[min(640px,90vw)] grid-cols-3 gap-3.5 rounded-[18px] border border-bp-border bg-white p-5">
        <div className="col-span-3 mb-1 flex items-center justify-between">
          <h2 className="text-[20px] font-bold text-bp-text">Más</h2>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="flex h-[30px] w-[30px] items-center justify-center rounded-full border border-bp-border text-[12px] hover:bg-bp-bg"
          >
            ✕
          </button>
        </div>
        {tiles.map((tile) => (
          <Tile
            key={tile.title}
            icon={tile.icon}
            bg={tile.bg}
            fg={tile.fg}
            title={tile.title}
            onClick={tile.action}
          />
        ))}
      </div>
    </div>
  )
}

function Tile({
  icon,
  bg,
  fg,
  title,
  onClick
}: {
  icon: ReactNode
  bg: string
  fg: string
  title: string
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      data-tile={title}
      onClick={onClick}
      className="flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-[14px] border border-bp-border bg-white p-3 transition-colors hover:border-[#cbd5e1]"
    >
      <TileIcon icon={icon} bg={bg} fg={fg} />
      <span className="text-[12px] font-bold text-bp-text">{title}</span>
    </button>
  )
}