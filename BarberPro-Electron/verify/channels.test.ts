/**
 * Consistencia de canales IPC: todo canal que usa el renderizador debe estar
 * registrado en el proceso principal (y viceversa: sin canales fantasma).
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = path.resolve(__dirname, '..')
const handlersSource = readFileSync(path.join(root, 'src/main/ipc/handlers.ts'), 'utf-8')
const apiSource = readFileSync(path.join(root, 'src/renderer/src/api.ts'), 'utf-8')
const contractSource = readFileSync(path.join(root, 'src/shared/ipc.ts'), 'utf-8')

function unique(values: string[]): string[] {
  return [...new Set(values)].sort()
}

describe('canales IPC', () => {
  it('el contrato declara todos los canales una sola vez', () => {
    const declarados = unique(
      [...contractSource.matchAll(/^\s{2}'([a-z]+:[a-zA-Z]+)':/gm)].map((match) => match[1])
    )
    const registradosMain = unique(
      [...handlersSource.matchAll(/ipcMain\.handle\(\s*CHANNELS\.(\w+)/g)].map(
        (match) => `CHANNELS.${match[1]}`
      )
    )
    const usadosRenderer = unique(
      [...apiSource.matchAll(/call\('([a-z]+:[a-zA-Z]+)'/g)].map((match) => match[1])
    )
    // Nombres de constante ↔ cadena del contrato
    const constantes = Object.fromEntries(
      [...contractSource.matchAll(/^\s{2}(\w+): '([a-z]+:[a-zA-Z]+)',?/gm)].map((match) => [
        match[1],
        match[2]
      ])
    )
    expect(declarados.length).toBeGreaterThan(40)
    expect(new Set(declarados).size).toBe(declarados.length)
    expect(new Set(usadosRenderer).size).toBe(usadosRenderer.length)

    for (const canal of usadosRenderer) {
      expect(declarados, `canal usado por el renderizador sin declarar: ${canal}`).toContain(canal)
    }
    const canalesMain = registradosMain.map((constante) => constantes[constante.replace('CHANNELS.', '')])
    for (const canal of canalesMain) {
      expect(declarados, `canal registrado sin declarar en el contrato: ${canal}`).toContain(canal)
    }
    // Los canales que usa el renderizador deben estar registrados en main
    for (const canal of usadosRenderer) {
      expect(canalesMain, `canal del renderizador sin handler: ${canal}`).toContain(canal)
    }
  })
})