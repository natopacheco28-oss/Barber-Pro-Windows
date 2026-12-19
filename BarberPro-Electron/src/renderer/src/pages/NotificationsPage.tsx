/** Notificaciones: lista con filtro «Solo sin leer» y acciones de lectura. */
import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import { dateTimeOf } from '../lib/format'
import { Button, EmptyState, Switch } from '../components/ui'
import type { NotificationRow } from '@shared/types'

export function NotificationsPage(): React.JSX.Element {
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [items, setItems] = useState<NotificationRow[]>([])

  const refresh = useCallback(async (): Promise<void> => {
    const rows = await api.notifications.list(unreadOnly)
    setItems(rows)
  }, [unreadOnly])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const markRead = async (notificationId: number): Promise<void> => {
    await api.notifications.markRead(notificationId)
    await refresh()
  }

  const markAllRead = async (): Promise<void> => {
    await api.notifications.markAllRead()
    await refresh()
  }

  const clearRead = async (): Promise<void> => {
    await api.notifications.clearRead()
    await refresh()
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="mr-auto shrink-0 text-[18px] font-bold tracking-[-0.02em] text-bp-text">
          Notificaciones
        </h1>
        <div className="flex items-center gap-2.5">
          <span className="text-[13px] font-medium text-bp-text">Solo sin leer</span>
          <Switch checked={unreadOnly} onChange={setUnreadOnly} label="Solo sin leer" />
        </div>
        <Button variant="subtle" className="h-10" onClick={() => void markAllRead()}>
          Marcar todas como leídas
        </Button>
        <Button variant="subtle" className="h-10" onClick={() => void clearRead()}>
          Borrar leídas
        </Button>
      </header>

      {items.length === 0 ? (
        <EmptyState>
          Sin notificaciones. Las citas próximas generarán recordatorios automáticos.
        </EmptyState>
      ) : (
        <ul className="bp-stagger flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-1">
          {items.map((item) => {
            const unread = item.read === 0
            return (
              <li
                key={item.id}
                className={`flex min-h-[72px] shrink-0 items-center gap-3 rounded-[16px] border px-4 shadow-card transition-shadow ${
                  unread
                    ? 'border-bp-accent/25 bg-bp-accentSoft'
                    : 'border-bp-border/70 bg-white hover:shadow-raised'
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                    unread ? 'bg-bp-accent' : 'bg-bp-border'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-bold text-bp-text">{item.title}</p>
                  <p className="truncate text-[11px] text-bp-textSecondary">{item.body}</p>
                  <p className="text-[10px] text-bp-textSecondary">{dateTimeOf(item.created_at)}</p>
                </div>
                <Button
                  variant="subtle"
                  className="h-9 shrink-0 px-3.5"
                  onClick={() => void markRead(item.id)}
                >
                  {unread ? 'Leída' : '✓'}
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}