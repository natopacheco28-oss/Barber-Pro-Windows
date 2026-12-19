/**
 * Constantes compartidas entre el proceso principal y el renderizador.
 * Réplica exacta de los catálogos de la app Python original.
 */

export const APP_NAME = 'Barber Pro'
export const APP_FULL_NAME = 'Barber Pro'
export const APP_DESCRIPTION = 'Administración profesional de barberías'
export const APP_VERSION = '1.3.0'
export const APP_BUILD = '3'
export const APP_PUBLISHER = 'Nathanael Pacheco'
export const APP_URL = 'https://github.com/natopacheco28-oss/Barber-Pro-Windows'

/** Usuario de acceso por defecto. La contraseña y la clave maestra iniciales
 *  viven en el proceso principal (src/main/secrets.ts) y no se muestran nunca. */
export const DEFAULT_USER = 'nato'

// --- Citas -----------------------------------------------------------------
export const APPOINTMENT_STATUSES = [
  'scheduled',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'no_show'
] as const
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number]

export const APPOINTMENT_ACTIVE_STATUSES: AppointmentStatus[] = [
  'scheduled',
  'confirmed',
  'in_progress'
]

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  scheduled: 'Pendiente',
  confirmed: 'Confirmada',
  in_progress: 'En curso',
  completed: 'Completada',
  cancelled: 'Cancelada',
  no_show: 'No asistió'
}

/** Transiciones de estado permitidas (réplica del servicio Python). */
export const APPOINTMENT_STATUS_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  scheduled: ['confirmed', 'cancelled', 'no_show'],
  confirmed: ['in_progress', 'cancelled', 'no_show', 'scheduled'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: ['scheduled'],
  no_show: ['scheduled']
}

// --- Pagos -----------------------------------------------------------------
export const PAYMENT_METHODS = ['cash', 'card', 'transfer'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]
export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  card: 'Tarjeta',
  transfer: 'Transferencia'
}

// --- Comisiones ------------------------------------------------------------
export const COMMISSION_TYPES = ['percent', 'fixed'] as const
export type CommissionType = (typeof COMMISSION_TYPES)[number]
export const COMMISSION_TYPE_LABELS: Record<CommissionType, string> = {
  percent: 'Porcentaje (%)',
  fixed: 'Monto fijo ($)'
}

// --- Fidelidad -------------------------------------------------------------
export const REWARD_TYPES = ['discount', 'free_service'] as const
export type RewardType = (typeof REWARD_TYPES)[number]
export const REWARD_TYPE_LABELS: Record<RewardType, string> = {
  discount: 'Descuento en dinero',
  free_service: 'Servicio gratuito'
}

// --- Notificaciones ---------------------------------------------------------
export const NOTIFICATION_TYPES = ['reminder', 'pending', 'info', 'loyalty', 'system'] as const
export type NotificationType = (typeof NOTIFICATION_TYPES)[number]

// --- Impresión ---------------------------------------------------------------
/** Ancho imprimible en puntos por tamaño de papel. */
export const PRINTER_DOTS: Record<number, number> = { 32: 384, 44: 512, 48: 576 }
/** Tamaño del logo impreso (cuadrado, px) por formato. */
export const LOGO_PX: Record<number, number> = { 32: 128, 44: 148, 48: 148 }
/** Anchos de papel soportados en el ticket (mm → caracteres). */
export const PAPER_WIDTHS: Record<number, number> = { 58: 32, 80: 48 }
/** Ancho en caracteres por formato detectado de impresora. */
export const FORMAT_WIDTH_CHARS: Record<string, number> = { '58mm': 32, '80mm': 44 }
export const FORMAT_DOTS: Record<string, number> = { '58mm': 384, '80mm': 512 }

// --- Colores de marca (paleta Barber Pro) -----------------------------------
export const BP_COLORS = {
  graphite: '#20232B',
  deepBlue: '#263A5B',
  electricBlue: '#4778E8',
  turquoise: '#24B8A6',
  gold: '#D6A84B',
  lightBg: '#F4F6FA',
  white: '#FFFFFF',
  success: '#20A675',
  warning: '#F0A33B',
  error: '#DF5B63',
  textPrimary: '#202534',
  textSecondary: '#788195',
  noShow: '#8B5CF6'
} as const

/** Colores por estado de cita (badges). */
export const STATUS_COLORS: Record<AppointmentStatus, string> = {
  scheduled: BP_COLORS.warning,
  confirmed: BP_COLORS.success,
  in_progress: BP_COLORS.electricBlue,
  completed: BP_COLORS.textSecondary,
  cancelled: BP_COLORS.error,
  no_show: BP_COLORS.noShow
}

/** Colores disponibles al crear/editar barberos. */
export const BARBER_COLORS = [
  '#4778E8',
  '#24B8A6',
  '#D6A84B',
  '#20A675',
  '#F0A33B',
  '#263A5B',
  '#8B5CF6',
  '#DF5B63'
] as const

/** Ajustes por defecto (réplica de DEFAULT_SETTINGS de Python). */
export const DEFAULT_SETTINGS = {
  business: {
    configured: false,
    name: 'Barber Pro',
    address: '',
    phone: '',
    whatsapp: '',
    email: '',
    logo_path: '',
    currency: 'MXN',
    currency_symbol: '$',
    open_time: '09:00',
    lunch_out: '14:00',
    lunch_in: '16:00',
    close_time: '20:00',
    /** Formato de hora de la interfaz: 12 h (a. m./p. m.) o 24 h. */
    time_format: '12',
    working_days: '1,2,3,4,5,6',
    default_duration: 30
  },
  ticket: {
    currency: '$',
    footer: '¡Gracias por su visita! Vuelva pronto.',
    header_note: '',
    width_chars: 48,
    printer_name: '',
    show_logo: true,
    auto_cut: true,
    auto_print: true,
    open_drawer: false
  },
  loyalty: {
    enabled: true,
    pesos_per_point: 100,
    points_per_visit: 1,
    point_value: 1.0,
    min_redeem: 50
  },
  notifications: {
    reminders_enabled: true,
    reminder_minutes: 60
  },
  whatsapp: {
    country_code: '52',
    confirm_template: [
      '💈 *¡CITA CONFIRMADA!* 💈',
      '',
      'Hola {cliente}, tu cita en {negocio} ha sido confirmada.',
      '',
      'Fecha: {fecha}',
      'Hora: {hora}',
      'Servicio: {servicio}',
      'Barbero: {barbero}',
      'Duración: {duracion}',
      'Precio: {precio}',
      'Dirección: {direccion}',
      'Teléfono: {telefono_negocio}',
      '',
      '¡Te esperamos! ✨'
    ].join('\n'),
    reminder_template: [
      '⏰ *RECORDATORIO DE CITA* ⏰',
      '',
      'Hola {cliente}, te recordamos tu cita en {negocio}.',
      '',
      'Hora: {hora}',
      'Servicio: {servicio}',
      'Barbero: {barbero}',
      'Dirección: {direccion}',
      '',
      '¡Te esperamos! 💈✨'
    ].join('\n')
  },
  paths: {
    backup_dir: ''
  },
  backup: {
    auto_on_close: true,
    keep: 10
  }
} as const

export type Settings = typeof DEFAULT_SETTINGS