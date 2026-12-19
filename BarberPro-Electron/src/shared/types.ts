import type {
  AppointmentStatus,
  CommissionType,
  NotificationType,
  PaymentMethod,
  RewardType
} from './constants'

export type { AppointmentStatus, CommissionType, NotificationType, PaymentMethod, RewardType }

/** Fila de la tabla `barbers`. */
export interface BarberRow {
  id: number
  name: string
  phone: string
  specialty: string
  color: string
  commission_type: CommissionType
  commission_value: number
  active: number
  created_at: string
}

/** Fila de la tabla `services`. */
export interface ServiceRow {
  id: number
  name: string
  description: string
  price: number
  duration_min: number
  active: number
  sort_order: number
  created_at: string
}

/** Fila de la tabla `clients` con métricas calculadas. */
export interface ClientRow {
  id: number
  name: string
  phone: string
  notes: string
  points: number
  active: number
  created_at: string
  visits?: number
  total_spent?: number
}

/** Fila de la tabla `appointments` con datos unidos. */
export interface AppointmentRow {
  id: number
  client_id: number | null
  barber_id: number | null
  starts_at: string
  ends_at: string
  status: AppointmentStatus
  price: number
  discount: number
  notes: string
  created_at: string
  updated_at: string
  client_name?: string | null
  client_phone?: string | null
  barber_name?: string | null
  /** Servicios concatenados con ", " (GROUP_CONCAT). */
  services?: string | null
}

/** Fila de `cash_sessions`. */
export interface CashSessionRow {
  id: number
  opened_at: string
  closed_at: string | null
  initial_fund: number
  counted: number | null
  expected: number | null
  difference: number | null
  status: 'open' | 'closed'
  opened_by: string
  closed_by: string
  note: string
}

/** Fila de `sales` con nombres unidos. */
export interface SaleRow {
  id: number
  folio: number
  appointment_id: number | null
  client_id: number | null
  barber_id: number | null
  subtotal: number
  discount: number
  total: number
  payment_method: PaymentMethod
  paid: number
  change_due: number
  cash_session_id: number | null
  points_earned: number
  points_redeemed: number
  created_at: string
  client_name?: string | null
  barber_name?: string | null
}

/** Fila de `sale_items` con nombre de barbero unido. */
export interface SaleItemRow {
  id: number
  sale_id: number
  service_id: number | null
  service_name: string
  quantity: number
  unit_price: number
  barber_id: number | null
  line_total: number
  barber_name?: string | null
}

/** Venta completa (con partidas) que devuelve `get_sale`. */
export interface SaleDetail extends SaleRow {
  items: SaleItemRow[]
}

/** Fila de `cash_movements`. */
export interface CashMovementRow {
  id: number
  session_id: number | null
  datetime: string
  type: 'in' | 'out' | 'sale'
  concept: string
  amount: number
  method: PaymentMethod
  sale_id: number | null
}

/** Fila de `loyalty_ledger`. */
export interface LoyaltyLedgerRow {
  id: number
  client_id: number
  sale_id: number | null
  delta: number
  balance: number
  concept: string
  created_at: string
}

/** Fila de `loyalty_rewards`. */
export interface LoyaltyRewardRow {
  id: number
  name: string
  description: string
  points_cost: number
  reward_type: RewardType
  value: number
  service_id: number | null
  active: number
}

/** Fila de `notifications` con nombre de cliente unido. */
export interface NotificationRow {
  id: number
  type: NotificationType
  title: string
  body: string
  client_id: number | null
  appointment_id: number | null
  read: number
  created_at: string
  client_name?: string | null
}

/** Resultado genérico de las operaciones de mensajería (Wails-like). */
export interface OkMessage {
  ok: boolean
  message?: string
}

/** Parte de una venta al crear el ticket. */
export interface CheckoutItem {
  service_id?: number | null
  name?: string
  quantity?: number
  unit_price?: number
  barber_id?: number | null
}

/** KPIs del panel (dashboard). */
export interface DashboardKpis {
  today_total: number
  pending: number
  income_today: number
  income_week: number
  clients: number
  cuts_today: number
}

/** Configuración del programa de fidelidad. */
export interface LoyaltyConfig {
  enabled: boolean
  pesos_per_point: number
  points_per_visit: number
  point_value: number
  min_redeem: number
}

/** Resumen de reportes por período. */
export interface ReportsSummary {
  period: string
  from: string
  to: string
  tickets: number
  income: number
  avg_ticket: number
  clients: number
  services_done: number
  discounts: number
}