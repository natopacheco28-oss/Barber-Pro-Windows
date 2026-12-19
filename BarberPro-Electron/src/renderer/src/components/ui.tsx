/**
 * Componentes base de la UI.
 * Réplica de los componentes QML de la app original, con el acabado de la
 * skill de diseño: respuesta al pulsar, sombras suaves, easing propio y
 * entradas cortas (nada de animaciones en acciones de teclado).
 */
import {
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes
} from 'react'
import { STATUS_COLOR, STATUS_LABEL } from '../lib/status'
import type { AppointmentStatus } from '@shared/types'

type ButtonVariant = 'primary' | 'subtle' | 'danger' | 'ghost'

const BUTTON_BASE =
  'inline-flex h-11 items-center justify-center gap-2 rounded-[12px] px-[18px] text-[13px] font-bold tracking-[0.01em] outline-none focus-visible:ring-2 focus-visible:ring-bp-accent/40 disabled:pointer-events-none disabled:opacity-45 select-none'

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-bp-accent text-white shadow-[0_1px_2px_rgb(38_58_91/0.28),0_10px_24px_-14px_rgb(71_120_232/0.9)] hover:bg-bp-accentDark',
  subtle:
    'border border-bp-accent/25 bg-white text-bp-accentDark hover:border-bp-accent/45 hover:bg-bp-accentSoft',
  danger:
    'bg-bp-danger text-white shadow-[0_1px_2px_rgb(120_30_40/0.3),0_10px_24px_-14px_rgb(216_74_87/0.9)] hover:brightness-[0.97]',
  ghost: 'text-bp-textSecondary hover:bg-bp-surfaceAlt hover:text-bp-text'
}

export function Button({
  variant = 'primary',
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }): React.JSX.Element {
  return (
    <button type="button" className={`${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${className}`} {...rest}>
      {children}
    </button>
  )
}

export function IconButton({
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement>): React.JSX.Element {
  return (
    <button
      type="button"
      className={`inline-flex h-10 w-10 items-center justify-center rounded-[12px] text-bp-textSecondary outline-none hover:bg-bp-surfaceAlt hover:text-bp-text focus-visible:ring-2 focus-visible:ring-bp-accent/40 ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}

export function Field({
  label,
  hint,
  error,
  children,
  className = ''
}: {
  label?: string
  hint?: string
  error?: string | null
  children: ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <label className={`block ${className}`}>
      {label ? (
        <span className="mb-1.5 block text-[11px] font-bold tracking-[0.04em] text-bp-textSecondary uppercase">
          {label}
        </span>
      ) : null}
      {children}
      {error ? (
        <span className="mt-1 block text-[11px] font-medium text-bp-danger">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-[11px] text-bp-textSecondary">{hint}</span>
      ) : null}
    </label>
  )
}

const INPUT_BASE =
  'h-11 w-full rounded-[12px] border border-bp-border bg-white px-3 text-[13px] text-bp-text outline-none placeholder:text-bp-textSecondary/55 focus:border-bp-accent focus:bg-white focus:ring-4 focus:ring-bp-accent/12'

export function TextInput({
  className = '',
  ...rest
}: InputHTMLAttributes<HTMLInputElement>): React.JSX.Element {
  return <input className={`${INPUT_BASE} ${className}`} {...rest} />
}

export function TextArea({
  className = '',
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement>): React.JSX.Element {
  return (
    <textarea
      className={`min-h-[64px] w-full rounded-[12px] border border-bp-border bg-white px-3 py-2 text-[13px] leading-relaxed text-bp-text outline-none placeholder:text-bp-textSecondary/55 focus:border-bp-accent focus:ring-4 focus:ring-bp-accent/12 ${className}`}
      {...rest}
    />
  )
}

export function Select({
  className = '',
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>): React.JSX.Element {
  return (
    <select className={`${INPUT_BASE} cursor-pointer appearance-none pr-8 ${className}`} {...rest}>
      {children}
    </select>
  )
}

export function Switch({
  checked,
  onChange,
  label
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label?: string
}): React.JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-bp-accent/40 ${
        checked ? 'bg-bp-accent' : 'bg-bp-border'
      }`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgb(16_24_40/0.3)] transition-[left] duration-200 ${
          checked ? 'left-[22px]' : 'left-0.5'
        }`}
        style={{ transitionTimingFunction: 'var(--ease-out)' }}
      />
    </button>
  )
}

export function Checkbox({
  checked,
  onChange,
  label
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label?: ReactNode
}): React.JSX.Element {
  const id = useId()
  return (
    <div className="flex items-center gap-2.5">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 cursor-pointer rounded accent-bp-accent"
      />
      {label ? (
        <label htmlFor={id} className="cursor-pointer text-[13px] text-bp-text">
          {label}
        </label>
      ) : null}
    </div>
  )
}

export function SectionCard({
  title,
  description,
  action,
  children,
  className = ''
}: {
  title?: string
  description?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <section
      className={`rounded-[16px] border border-bp-border/70 bg-white p-3 shadow-card ${className}`}
    >
      {title || action ? (
        <header className="mb-2 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title ? (
              <h2 className="text-[15px] font-bold tracking-[-0.01em] text-bp-text">{title}</h2>
            ) : null}
            {description ? (
              <p className="mt-0.5 text-[11px] text-bp-textSecondary">{description}</p>
            ) : null}
          </div>
          {action}
        </header>
      ) : null}
      {children}
    </section>
  )
}

export function StatCard({
  icon,
  title,
  value,
  subtitle,
  tone = 'blue'
}: {
  icon: ReactNode
  title: string
  value: string
  subtitle?: string
  tone?: 'blue' | 'amber' | 'green' | 'emerald' | 'rose' | 'slate' | 'gold'
}): React.JSX.Element {
  const tones: Record<string, string> = {
    blue: 'bg-bp-tile-blue-bg text-bp-tile-blue-fg',
    amber: 'bg-bp-tile-amber-bg text-bp-tile-amber-fg',
    green: 'bg-bp-tile-green-bg text-bp-tile-green-fg',
    emerald: 'bg-bp-tile-emerald-bg text-bp-tile-emerald-fg',
    rose: 'bg-bp-tile-rose-bg text-bp-tile-rose-fg',
    slate: 'bg-bp-tile-slate-bg text-bp-tile-slate-fg',
    gold: 'bg-bp-goldSoft text-bp-gold'
  }
  return (
    <div className="flex h-24 min-w-0 flex-1 flex-col justify-between rounded-[16px] border border-bp-border/70 bg-white p-4 shadow-card">
      <div className="flex items-center gap-3">
        <span
          className={`flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[14px] text-[20px] ${tones[tone]}`}
        >
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[12px] font-medium text-bp-textSecondary">{title}</span>
          <span className="block truncate text-[24px] font-bold leading-tight tracking-[-0.02em] text-bp-text">
            {value}
          </span>
        </span>
      </div>
      {subtitle ? <span className="text-[11px] text-bp-textSecondary">{subtitle}</span> : null}
    </div>
  )
}

export function StatusBadge({ status }: { status: AppointmentStatus | string }): React.JSX.Element {
  const key = (status in STATUS_LABEL ? status : 'completed') as AppointmentStatus
  return (
    <span
      className={`inline-flex h-[22px] items-center rounded-full px-2.5 text-[11px] font-bold text-white ${STATUS_COLOR[key]}`}
    >
      {STATUS_LABEL[key]}
    </span>
  )
}

export function Pill({
  children,
  tone = 'neutral',
  className = ''
}: {
  children: ReactNode
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'accent' | 'gold'
  className?: string
}): React.JSX.Element {
  const tones: Record<string, string> = {
    neutral: 'bg-bp-surfaceAlt text-bp-textSecondary',
    success: 'bg-bp-successSoft text-bp-success',
    warning: 'bg-bp-warningSoft text-bp-warning',
    danger: 'bg-bp-dangerSoft text-bp-danger',
    accent: 'bg-bp-accentSoft text-bp-accentDeep',
    gold: 'bg-bp-goldSoft text-bp-gold'
  }
  return (
    <span
      className={`inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-bold ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  )
}

export function EmptyState({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <div className="flex min-h-24 items-center justify-center rounded-[12px] border border-dashed border-bp-border bg-bp-surfaceAlt/60 p-6 text-center text-[11px] leading-relaxed text-bp-textSecondary">
      {children}
    </div>
  )
}

export function TileIcon({
  icon,
  bg,
  fg,
  size = 40
}: {
  icon: ReactNode
  bg: string
  fg: string
  size?: number
}): React.JSX.Element {
  return (
    <span
      className={`flex items-center justify-center rounded-full ${bg} ${fg}`}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {icon}
    </span>
  )
}

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  width = 480
}: {
  open: boolean
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  width?: number
}): React.JSX.Element | null {
  if (!open) return null
  return (
    <div
      className="bp-overlay-in fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-bp-accentDeep/25 p-6 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bp-pop-in my-auto flex max-h-[calc(100vh-48px)] w-full origin-center flex-col overflow-hidden rounded-[16px] border border-bp-border/70 bg-white shadow-float"
        style={{ maxWidth: width }}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-bp-border/70 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-[18px] font-bold tracking-[-0.01em] text-bp-text">{title}</h2>
            {description ? (
              <p className="mt-0.5 text-[12px] text-bp-textSecondary">{description}</p>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-bp-border text-[12px] text-bp-textSecondary hover:bg-bp-bg hover:text-bp-text"
          >
            ✕
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? (
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-bp-border/70 bg-bp-surfaceAlt/40 px-5 py-3.5">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>
  )
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Eliminar',
  tone = 'danger',
  onConfirm,
  onCancel
}: {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  tone?: 'danger' | 'primary'
  onConfirm: () => void
  onCancel: () => void
}): React.JSX.Element {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      width={420}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="whitespace-pre-line text-[13px] leading-relaxed text-bp-text">{message}</p>
    </Modal>
  )
}