/** Catálogos de estados para la UI (réplica de Theme.qml). */
import type { AppointmentStatus } from '@shared/types'
import { APPOINTMENT_STATUS_LABELS } from '@shared/constants'

export const STATUS_LABEL = APPOINTMENT_STATUS_LABELS

export const STATUS_COLOR: Record<AppointmentStatus, string> = {
  scheduled: 'bg-bp-pending',
  confirmed: 'bg-bp-confirmed',
  in_progress: 'bg-bp-inprogress',
  completed: 'bg-bp-completed',
  cancelled: 'bg-bp-cancelled',
  no_show: 'bg-bp-noshow'
}

export const STATUS_TEXT_COLOR: Record<AppointmentStatus, string> = {
  scheduled: 'text-bp-pending',
  confirmed: 'text-bp-confirmed',
  in_progress: 'text-bp-inprogress',
  completed: 'text-bp-completed',
  cancelled: 'text-bp-danger',
  no_show: 'text-bp-noshow'
}

export const STATUS_HEX: Record<AppointmentStatus, string> = {
  scheduled: '#4778E8',
  confirmed: '#1E9E6E',
  in_progress: '#E8930C',
  completed: '#6B7688',
  cancelled: '#D84A57',
  no_show: '#8B5CF6'
}

export const PAYMENT_LABEL: Record<string, string> = {
  cash: 'Efectivo',
  card: 'Tarjeta',
  transfer: 'Transferencia'
}

export const PAYMENT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'cash', label: 'Efectivo' },
  { value: 'card', label: 'Tarjeta' },
  { value: 'transfer', label: 'Transferencia' }
]

export const COMMISSION_TYPE_LABEL: Record<string, string> = {
  percent: '% del ticket',
  fixed: '$ fijo por corte'
}

export const REWARD_TYPE_LABEL: Record<string, string> = {
  discount: 'Descuento $',
  free_service: 'Servicio gratis'
}

export type TileTone =
  | 'blue'
  | 'amber'
  | 'green'
  | 'emerald'
  | 'rose'
  | 'slate'

export const TILE_TONES: Record<TileTone, { bg: string; fg: string }> = {
  blue: { bg: 'bg-bp-tile-blue-bg', fg: 'text-bp-tile-blue-fg' },
  amber: { bg: 'bg-bp-tile-amber-bg', fg: 'text-bp-tile-amber-fg' },
  green: { bg: 'bg-bp-tile-green-bg', fg: 'text-bp-tile-green-fg' },
  emerald: { bg: 'bg-bp-tile-emerald-bg', fg: 'text-bp-tile-emerald-fg' },
  rose: { bg: 'bg-bp-tile-rose-bg', fg: 'text-bp-tile-rose-fg' },
  slate: { bg: 'bg-bp-tile-slate-bg', fg: 'text-bp-tile-slate-fg' }
}