/** Avisos flotantes (equivalente a los toasts de QML). */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'

export type ToastKind = 'ok' | 'error'

interface Toast {
  id: number
  message: string
  kind: ToastKind
}

interface ToastValue {
  toasts: Toast[]
  show: (message: string, kind?: ToastKind, durationMs?: number) => void
}

const ToastContext = createContext<ToastValue | null>(null)

export function ToastProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [toasts, setToasts] = useState<Toast[]>([])
  const counter = useRef(0)

  const show = useCallback((message: string, kind: ToastKind = 'ok', durationMs = 3000) => {
    counter.current += 1
    const id = counter.current
    setToasts((current) => [...current, { id, message, kind }])
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id))
    }, durationMs)
  }, [])

  const value = useMemo<ToastValue>(() => ({ toasts, show }), [toasts, show])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={[
              'pointer-events-auto max-w-[560px] rounded-lg px-4 py-2.5 text-[13px] shadow-lg',
              toast.kind === 'error'
                ? 'bg-bp-dangerSoft text-bp-danger'
                : 'bg-bp-successSoft text-bp-success'
            ].join(' ')}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastValue {
  const value = useContext(ToastContext)
  if (!value) throw new Error('useToast debe usarse dentro de ToastProvider')
  return value
}