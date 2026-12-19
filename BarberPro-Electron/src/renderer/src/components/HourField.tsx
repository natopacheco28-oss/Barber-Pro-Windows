/**
 * Campo de hora amigable: acepta 12 h (a. m./p. m.) o 24 h mientras se escribe
 * y guarda el valor en formato 24 h ('HH:MM').
 *
 * A diferencia de un campo controlado directo, aquí el usuario puede teclear a
 * su ritmo ('9', '9:', '9:00', '9:00 p...') sin que el texto se reescriba
 * debajo del cursor; sólo se normaliza al perder el foco o al pulsar Enter.
 */
import { useEffect, useRef, useState } from 'react'
import { formatHour, parseHourInput } from '../lib/format'

export function HourField({
  value,
  timeFormat,
  onChange,
  placeholder,
  id
}: {
  /** Hora en formato 24 h ('HH:MM') o '' si está vacía. */
  value: string
  /** Formato de presentación: '12' o '24'. */
  timeFormat: string
  /** Se llama con la hora normalizada en 24 h (o '' si se borró). */
  onChange: (hour24: string) => void
  placeholder?: string
  id?: string
}): React.JSX.Element {
  const [text, setText] = useState(() => formatHour(value, timeFormat))
  const editing = useRef(false)

  // Si cambia el valor desde fuera (carga de ajustes, cambio de formato),
  // se refresca el texto mostrado, salvo que el usuario esté escribiendo.
  useEffect(() => {
    if (!editing.current) setText(formatHour(value, timeFormat))
  }, [value, timeFormat])

  const commit = (): void => {
    editing.current = false
    if (!text.trim()) {
      onChange('')
      setText('')
      return
    }
    const parsed = parseHourInput(text)
    if (parsed) {
      onChange(parsed)
      setText(formatHour(parsed, timeFormat))
      return
    }
    // Texto no reconocido: se vuelve al último valor válido.
    setText(formatHour(value, timeFormat))
  }

  return (
    <input
      id={id}
      className="h-9 w-full rounded-[10px] border border-bp-border bg-white px-2.5 text-[13px] text-bp-text outline-none transition-colors placeholder:text-bp-textSecondary/60 focus:border-bp-accent focus:shadow-card"
      value={text}
      placeholder={placeholder}
      inputMode="text"
      autoComplete="off"
      spellCheck={false}
      onFocus={() => {
        editing.current = true
      }}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          commit()
        }
        if (event.key === 'Escape') {
          editing.current = false
          setText(formatHour(value, timeFormat))
        }
      }}
    />
  )
}