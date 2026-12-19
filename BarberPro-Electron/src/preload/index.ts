/**
 * Preload: expone la API tipada al renderizador mediante contextBridge.
 */
import { contextBridge, ipcRenderer } from 'electron'
import type { Channel, IpcContract } from '@shared/ipc'

// Captura de errores del renderizador (diagnóstico; se lee en modo prueba).
const capturedErrors: string[] = []
window.addEventListener('error', (event) => {
  capturedErrors.push(`error: ${event.message}`)
})
window.addEventListener('unhandledrejection', (event) => {
  capturedErrors.push(`rejection: ${String((event as PromiseRejectionEvent).reason)}`)
})
;(window as unknown as { __bpErrors: string[] }).__bpErrors = capturedErrors

const invoke = <K extends Channel>(
  channel: K,
  payload: IpcContract[K]['payload']
): Promise<IpcContract[K]['result']> =>
  ipcRenderer.invoke(channel as string, payload as unknown) as Promise<IpcContract[K]['result']>

const api = { invoke }

contextBridge.exposeInMainWorld('barberApi', api)

export type BarberApi = typeof api