/** Cortafuegos de errores: una pantalla rota no debe tumbar toda la app. */
import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
  nombre?: string
}

interface State {
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // El detalle queda en la consola para el registro del proceso principal.
    console.error(`[ErrorBoundary${this.props.nombre ? ` ${this.props.nombre}` : ''}]`, error, info)
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 rounded-[14px] border border-bp-danger bg-bp-dangerSoft p-8 text-center">
          <h2 className="text-[18px] font-bold text-bp-danger">Ocurrió un error en esta sección</h2>
          <p className="max-w-[520px] text-[13px] text-bp-text">
            {this.state.error.message}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="h-10 rounded-[10px] bg-bp-accent px-[18px] text-[13px] font-bold text-white"
          >
            Reintentar
          </button>
        </div>
      )
    }
    return this.props.children
  }
}