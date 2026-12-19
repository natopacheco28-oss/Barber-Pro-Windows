/**
 * Selector de servicios con texto predictivo y lista desplegable en columna.
 * Se usa en Atención rápida y en Nueva cita: escribe para filtrar o pulsa la
 * flecha para desplegar el catálogo completo, y selecciona con un clic.
 *
 * La lista se renderiza en un portal (fuera del modal) para que nunca sea
 * recortada por el área de desplazamiento del diálogo.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ServiceRow } from '@shared/types'
import { money } from '../lib/format'
import { Checkbox } from './ui'

export interface ServicePickerProps {
  services: ServiceRow[]
  selectedIds: number[]
  onChange: (ids: number[]) => void
  /** Etiqueta del campo; por defecto "Servicios". */
  label?: string
  placeholder?: string
  /** Altura máxima de la lista desplegable. */
  maxListHeight?: number
}

interface DropdownPosition {
  top: number
  left: number
  width: number
}

/** Normaliza para búsqueda: sin acentos y en minúsculas. */
function normalize(text: string): string {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

export function ServicePicker({
  services,
  selectedIds,
  onChange,
  label = 'Servicios',
  placeholder = 'Escribe un servicio o pulsa la flecha…',
  maxListHeight = 190
}: ServicePickerProps): React.JSX.Element {
  const id = useId()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<DropdownPosition>({ top: 0, left: 0, width: 0 })
  const rootRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const placeDropdown = useCallback((): void => {
    const rect = rootRef.current?.getBoundingClientRect()
    if (!rect) return
    setPosition({ top: rect.bottom + 4, left: rect.left, width: rect.width })
  }, [])

  const show = useCallback((): void => {
    placeDropdown()
    setOpen(true)
  }, [placeDropdown])

  // Cerrar al pulsar fuera del componente o al desplazarse/redimensionar.
  useEffect(() => {
    if (!open) return
    const outside = (event: MouseEvent): void => {
      const target = event.target as Node
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        !(target instanceof Element && target.closest('[data-service-picker-list]'))
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', outside)
    window.addEventListener('resize', placeDropdown)
    window.addEventListener('scroll', placeDropdown, true)
    return () => {
      document.removeEventListener('mousedown', outside)
      window.removeEventListener('resize', placeDropdown)
      window.removeEventListener('scroll', placeDropdown, true)
    }
  }, [open, placeDropdown])

  const filtered = useMemo(() => {
    const needle = normalize(query.trim())
    if (!needle) return services
    return services.filter((service) => normalize(service.name).includes(needle))
  }, [services, query])

  const selectedServices = services.filter((service) => selectedIds.includes(service.id))

  const toggle = (serviceId: number): void => {
    onChange(
      selectedIds.includes(serviceId)
        ? selectedIds.filter((value) => value !== serviceId)
        : [...selectedIds, serviceId]
    )
  }

  const list = open
    ? createPortal(
        <div
          data-service-picker-list
          className="fixed z-60 overflow-y-auto rounded-[12px] border border-bp-border bg-white p-1.5 shadow-float"
          style={{
            top: position.top,
            left: position.left,
            width: position.width,
            maxHeight: maxListHeight
          }}
          role="listbox"
          aria-multiselectable="true"
        >
          {filtered.length === 0 ? (
            <p className="px-2.5 py-3 text-center text-[11px] text-bp-textSecondary">
              No hay servicios que coincidan.
            </p>
          ) : (
            filtered.map((service) => (
              <label
                key={service.id}
                role="option"
                aria-selected={selectedIds.includes(service.id)}
                className="flex cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 py-2 hover:bg-bp-accentSoft/60"
              >
                <Checkbox
                  checked={selectedIds.includes(service.id)}
                  onChange={() => toggle(service.id)}
                />
                <span className="min-w-0 flex-1 truncate text-[13px] text-bp-text">
                  {service.name}
                </span>
                <span className="shrink-0 text-[11px] text-bp-textSecondary">
                  {service.duration_min} min · {money(service.price)}
                </span>
              </label>
            ))
          )}
        </div>,
        document.body
      )
    : null

  return (
    <div ref={rootRef} className="relative">
      <label
        htmlFor={id}
        className="mb-1.5 block text-[11px] font-bold tracking-[0.04em] text-bp-textSecondary uppercase"
      >
        {label}
      </label>
      <div
        className={`flex h-11 items-center gap-2 rounded-[12px] border bg-white px-3 transition-colors ${
          open ? 'border-bp-accent ring-4 ring-bp-accent/12' : 'border-bp-border'
        }`}
      >
        <input
          ref={inputRef}
          id={id}
          value={query}
          onFocus={show}
          onChange={(event) => {
            setQuery(event.target.value)
            placeDropdown()
            setOpen(true)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setOpen(false)
            if (event.key === 'Enter') {
              event.preventDefault()
              if (filtered.length > 0 && !selectedIds.includes(filtered[0].id)) {
                toggle(filtered[0].id)
              }
              setQuery('')
            }
          }}
          placeholder={placeholder}
          className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-bp-text outline-none placeholder:text-bp-textSecondary/55"
          autoComplete="off"
        />
        <button
          type="button"
          aria-label={open ? 'Cerrar lista de servicios' : 'Desplegar lista de servicios'}
          aria-expanded={open}
          onClick={() => (open ? setOpen(false) : show())}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] text-[13px] text-bp-accent hover:bg-bp-accentSoft"
        >
          <span className={`inline-block transition-transform ${open ? 'rotate-180' : ''}`}>▾</span>
        </button>
      </div>

      {selectedServices.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {selectedServices.map((service) => (
            <button
              key={service.id}
              type="button"
              title="Quitar servicio"
              onClick={() => toggle(service.id)}
              className="inline-flex h-[30px] items-center gap-1.5 rounded-full border border-bp-accent/25 bg-bp-accentSoft px-2.5 text-[11px] font-semibold text-bp-accentDeep hover:border-bp-accent/50"
            >
              {service.name} · {money(service.price)}
              <span aria-hidden="true" className="text-[12px] leading-none">×</span>
            </button>
          ))}
        </div>
      ) : null}

      {list}
    </div>
  )
}
