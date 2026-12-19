/**
 * Punto de entrada del proceso principal de Barber Pro (Electron).
 * Réplica de app/application.py: arranque portable, base de datos, servicios
 * y ventana principal; respaldo automático al cerrar.
 */
import { app, BrowserWindow, screen, shell } from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import {
  appBaseDir,
  ensureDirectories,
  iconAssetPath,
  isBaseDirWritable,
  logsDir
} from './paths'
import { log } from './logger'
import { initContext, getContext } from './store'
import { registerIpcHandlers } from './ipc/handlers'
import { defaultMasterKey, defaultUser, defaultPassword } from './secrets'
import { APP_DESCRIPTION, APP_NAME, APP_VERSION, DEFAULT_SETTINGS } from '@shared/constants'

let mainWindow: BrowserWindow | null = null

/** Ruta para guardar una captura de pantalla de diagnóstico. */
function rutaCaptura(nombre: string): string {
  const dir = path.join(dataLogsDir(), 'pantallas')
  fs.mkdirSync(dir, { recursive: true })
  return path.join(dir, `${nombre}.png`)
}

function dataLogsDir(): string {
  return logsDir()
}

function createWindow(): void {
  // Tamaño máximo 1320x760, mínimo 1024x620 (como la app original),
  // ajustado a la pantalla disponible con margen para la barra de tareas.
  const primary = screen.getPrimaryDisplay()
  const available = primary.workAreaSize
  const width = Math.min(1320, Math.max(1024, available.width - 40))
  const height = Math.min(760, Math.max(620, available.height - 60))

  mainWindow = new BrowserWindow({
    width,
    height,
    minWidth: Math.min(1024, width),
    minHeight: Math.min(620, height),
    backgroundColor: '#f4f6fa',
    title: `${APP_NAME} — ${APP_DESCRIPTION}`,
    icon: fs.existsSync(iconAssetPath()) ? iconAssetPath() : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  // Los enlaces externos se abren en el navegador del sistema.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  // Diagnóstico: la consola y los fallos del renderizador quedan en el log.
  // (Firma tolerante: Electron 45 usa un objeto, versiones anteriores, argumentos.)
  mainWindow.webContents.on('console-message', ((...args: unknown[]) => {
    try {
      let message = ''
      let level = 3
      let line = 0
      let source = ''
      const first = args[0] as { message?: string; level?: unknown; lineNumber?: number; sourceId?: string }
      if (first && typeof first === 'object' && 'message' in first) {
        message = String(first.message ?? '')
        level = first.level === 'error' ? 3 : first.level === 'warning' ? 2 : Number(first.level ?? 3)
        line = Number(first.lineNumber ?? 0)
        source = String(first.sourceId ?? '')
      } else {
        message = String(args[2] ?? '')
        level = Number(args[1] ?? 3)
        line = Number(args[3] ?? 0)
        source = String(args[4] ?? '')
      }
      const text = `[render] ${message} (${source}:${line})`
      if (level >= 3) log.error(text)
      else if (level === 2) log.warn(text)
      else log.info(text)
    } catch {
      /* el registro nunca debe tumbar la app */
    }
  }) as never)
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, url) => {
    log.error(`No se pudo cargar la interfaz (${errorCode}: ${errorDescription}) en ${url}`)
  })
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    log.error(`El proceso de renderizado terminó: ${JSON.stringify(details)}`)
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

/** Respaldo automático al cerrar (nunca impide el cierre). */
function autoBackup(): void {
  try {
    const { settings, backup } = getContext()
    if (settings.get('backup.auto_on_close', true)) {
      const created = backup.backupNow('auto_close')
      log.info(`Respaldo automático creado: ${created}`)
    }
  } catch (error) {
    log.warn(`No se pudo crear el respaldo automático: ${String(error)}`)
  }
}

app.whenReady().then(() => {
  ensureDirectories()
  if (!isBaseDirWritable()) {
    log.error(`Sin permisos de escritura en ${appBaseDir()}`)
    app.exit(1)
    return
  }

  log.info(`Barber Pro ${APP_VERSION} — carpeta base: ${appBaseDir()}`)

  try {
    initContext()
  } catch (error) {
    log.error('Fallo al inicializar la base de datos', error)
    app.exit(1)
    return
  }

  // Actualizar plantillas de WhatsApp a las textos exactos de la versión 1.3.0.
  // Se reemplazan sólo las versiones conocidas del programa; si el usuario
  // personalizó sus plantillas, se respeta su contenido.
  try {
    const { settings } = getContext()
    const legacyByKey: Record<string, RegExp[]> = {
      'whatsapp.confirm_template': [
        /^Hola \{cliente\}, te confirmamos tu cita en \{negocio\}/,
        /^💈 \*¡Tu cita está confirmada!\* 💈/
      ],
      'whatsapp.reminder_template': [
        /^Hola \{cliente\}, te recordamos tu cita en \{negocio\}/,
        /^⏰ \*Recordatorio de cita\* ⏰/
      ]
    }
    const updates: Record<string, string> = {}
    for (const [key, patterns] of Object.entries(legacyByKey)) {
      const current = String(settings.get(key, ''))
      if (patterns.some((pattern) => pattern.test(current))) {
        updates[key] =
          key === 'whatsapp.confirm_template'
            ? DEFAULT_SETTINGS.whatsapp.confirm_template
            : DEFAULT_SETTINGS.whatsapp.reminder_template
      }
    }
    if (Object.keys(updates).length > 0) {
      settings.update(updates)
      log.info('Plantillas de WhatsApp actualizadas.')
    }
  } catch (error) {
    log.warn(`No se pudieron actualizar las plantillas: ${String(error)}`)
  }

  // Clave maestra inicial si es el primer arranque (su valor NO se registra).
  try {
    const { security } = getContext()
    if (!security.masterConfigured()) {
      const key = defaultMasterKey()
      security.configureMaster(key, key)
      log.info('Clave maestra inicial configurada.')
    }
  } catch (error) {
    log.warn(`No se pudo configurar la clave maestra inicial: ${String(error)}`)
  }

  registerIpcHandlers()
  createWindow()

  // Modo prueba: cierra solo tras unos segundos (para verificaciones automáticas).
  const smokeSeconds = Number(process.env.BARBER_SMOKE_QUIT ?? 0)
  if (smokeSeconds > 0) {
    setTimeout(async () => {
      log.info(`Modo prueba: cerrando tras ${smokeSeconds}s`)
      try {
        if (mainWindow) {
          // La primera captura llega antes del primer pintado de la ventana:
          // se espera un momento para no perderla.
          await new Promise((resolve) => setTimeout(resolve, 1200))
          // --- Inicio de sesión único (antes de capturar nada) ---
          // Orden real de la app: primero acceder, y sólo después (si es el
          // primer arranque) aparece el asistente inicial del negocio.
          const entro = await mainWindow.webContents.executeJavaScript(`(async () => {
            const esperar = (ms) => new Promise((r) => setTimeout(r, ms))
            const setValor = (elemento, valor) => {
              const setter = Object.getOwnPropertyDescriptor(
                window.HTMLInputElement.prototype,
                'value'
              ).set
              setter.call(elemento, valor)
              elemento.dispatchEvent(new Event('input', { bubbles: true }))
            }
            const boton = (texto) => Array.from(document.querySelectorAll('button')).find((b) =>
              (b.textContent || '').includes(texto)
            )

            // 1) Acceso: espera al botón e introduce las credenciales por defecto.
            let botonLogin = null
            for (let i = 0; i < 30 && !botonLogin; i += 1) {
              botonLogin = boton('Iniciar sesi')
              if (!botonLogin) await esperar(400)
            }
            if (botonLogin) {
              const campos = Array.from(document.querySelectorAll('input'))
              setValor(campos[0], '${defaultUser()}')
              setValor(campos[1], '${defaultPassword()}')
              await esperar(150)
              botonLogin.click()
            }
            // 2) Si aparece el asistente inicial, se completa.
            let botonCrear = null
            for (let i = 0; i < 30 && !botonCrear; i += 1) {
              botonCrear = boton('Crear negocio')
              if (!botonCrear) {
                // Si ya se ve el panel, no hay asistente que completar.
                if (document.querySelector('aside [data-nav]')) return true
                await esperar(400)
              }
            }
            if (botonCrear) {
              const campos = Array.from(document.querySelectorAll('input'))
              if (campos[0]) setValor(campos[0], 'Barbería de prueba')
              if (campos[1]) setValor(campos[1], '9812345678')
              if (campos[2]) setValor(campos[2], 'Calle Principal 123')
              await esperar(150)
              botonCrear.click()
            }
            // 3) Confirma que el panel está visible.
            for (let i = 0; i < 30; i += 1) {
              if (document.querySelector('aside [data-nav]')) return true
              await esperar(400)
            }
            return false
          })()`)
          if (!entro) log.warn('Modo prueba: no se pudo iniciar sesión; las capturas pueden mostrar el login.')

          // Capturas de cada pantalla para revisar el acabado visual.
          const pantallas = [
            'dashboard',
            'agenda',
            'clients',
            'services',
            'barbers',
            'cash',
            'loyalty',
            'reports',
            'notifications',
            'settings',
            // Pestañas internas de Ajustes (se recorren tras abrir Ajustes).
            'tab-ticket',
            'tab-backups',
            'tab-notifications',
            'tab-about'
          ]
          for (const pantalla of pantallas) {
            try {
              await mainWindow.webContents.executeJavaScript(`(async () => {
                const esperar = (ms) => new Promise((r) => setTimeout(r, ms))
                // Pestañas de Ajustes: abrir Ajustes y pulsar la pestaña.
                if ('${pantalla}'.startsWith('tab-')) {
                  const ajustes = document.querySelector('[data-nav="settings"]')
                  if (ajustes) ajustes.click()
                  await esperar(400)
                  const pestana = document.querySelector('[data-tab="' + '${pantalla}'.slice(4) + '"]')
                  if (pestana) {
                    pestana.click()
                    await esperar(250)
                    // Cierra el panel «Más» para que la captura muestre la pestaña.
                    const cerrar = document.querySelector('[aria-label="Cerrar"]')
                    if (cerrar) cerrar.click()
                    return true
                  }
                  return false
                }
                const nav = document.querySelector('[data-nav="${pantalla}"]')
                // 'settings' es el botón «Más»: esa pantalla va tras el panel.
                if (nav && '${pantalla}' !== 'settings') { nav.click(); return true }
                const mas = document.querySelector('[data-nav="settings"]')
                if (mas) mas.click()
                await esperar(600)
                const tile = document.querySelector('[data-tile]')
                const tiles = Array.from(document.querySelectorAll('[data-tile]'))
                const buscado = tiles.find((t) => (t.getAttribute('data-tile') || '').toLowerCase() === '${pantalla}')
                  || tiles.find((t) => ({
                      barbers: 'barberos', cash: 'caja', loyalty: 'fidelidad', reports: 'reportes',
                      notifications: 'notificaciones', settings: 'ajustes'
                    }['${pantalla}'] || '') && (t.getAttribute('data-tile') || '').toLowerCase().includes(({
                      barbers: 'barbero', cash: 'caja', loyalty: 'fidelidad', reports: 'reportes',
                      notifications: 'notificaciones', settings: 'ajustes'
                    }['${pantalla}'] || 'zzz')))
                if (buscado) { buscado.click(); return true }
                return false
              })()`)
              await new Promise((resolve) => setTimeout(resolve, 1200))
              const imagen = await mainWindow.webContents.capturePage()
              fs.writeFileSync(rutaCaptura(pantalla), imagen.toPNG())
            } catch (error) {
              // Visible a propósito: una captura perdida debe poder diagnosticarse.
              log.warn(`No se pudo capturar la pantalla ${pantalla}: ${String(error)}`)
            }
          }
        }
      } catch (error) {
        log.warn(`No se pudieron capturar las pantallas: ${String(error)}`)
      }

  try {
        if (mainWindow) {
          const conLimite = <T,>(promesa: Promise<T>, ms: number): Promise<T> =>
            Promise.race([
              promesa,
              new Promise<T>((_, rechazar) =>
                setTimeout(() => rechazar(new Error(`tiempo agotado (${ms}ms)`)), ms)
              )
            ])
          const report = await conLimite(
            mainWindow.webContents.executeJavaScript(`(async () => {
            const api = window.barberApi
            const errores = Array.from(window.__bpErrors || [])
            const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
            const paginas = []

            // (la sesión ya se inició antes de las capturas)
            for (const boton of Array.from(document.querySelectorAll('aside button'))) {
              const etiqueta = (boton.textContent || '').trim()
              if (etiqueta.includes('Más')) continue
              try {
                boton.click()
                await esperar(1800)
                const main = document.querySelector('main')
                const texto = (main && main.textContent ? main.textContent : '').trim()
                const paginaActual = main ? main.getAttribute('data-page') : ''
                paginas.push({
                  etiqueta,
                  render: texto.length > 0,
                  pagina: paginaActual,
                  largo: texto.length,
                  muestra: texto.slice(0, 100)
                })
              } catch (error) {
                paginas.push({ etiqueta, render: false, error: String(error) })
              }
            }

            // Verificación de TODOS los canales IPC usados por la interfaz.
            const canales = [
              ['auth:currentUser', undefined],
              ['auth:appVersion', undefined],
              ['settings:businessProfile', undefined],
              ['settings:ticketSettings', undefined],
              ['settings:ticketPreview', undefined],
              ['reports:dashboard', undefined],
              ['reports:summary', { period: 'month' }],
              ['reports:incomeByDay', { period: 'month' }],
              ['reports:topServices', { period: 'month' }],
              ['reports:barberRanking', { period: 'month' }],
              ['reports:appointmentsByStatus', { period: 'month' }],
              ['barbers:list', { includeInactive: true }],
              ['barbers:stats', undefined],
              ['barbers:dailyHistory', { barberId: 1, days: 14 }],
              ['services:list', { includeInactive: true }],
              ['clients:search', { query: '' }],
              ['clients:detail', { clientId: 1 }],
              ['appointments:listDay', { day: '2026-12-14' }],
              ['appointments:monthCounts', { year: 2026, month: 12 }],
              ['appointments:upcoming', { limit: 5 }],
              ['cash:currentSession', undefined],
              ['cash:summary', undefined],
              ['cash:salesHistory', { limit: 30 }],
              ['cash:sessionsHistory', undefined],
              ['loyalty:config', undefined],
              ['loyalty:rewards', { includeInactive: true }],
              ['loyalty:topClients', undefined],
              ['notifications:list', { unreadOnly: false }],
              ['notifications:unreadCount', undefined],
              ['whatsapp:config', undefined],
              ['maintenance:listBackups', undefined]
            ]
            const fallos = []
            for (const [canal, payload] of canales) {
              try {
                await api.invoke(canal, payload)
              } catch (error) {
                fallos.push(\`\${canal}: \${String(error)}\`)
              }
            }

            // Panel «Más»: abrir el panel fresco para cada tile y visitar la página.
            const titulos = ['Barberos', 'Caja', 'Fidelidad', 'Reportes', 'Notificaciones', 'Ajustes']
            const abrirPanel = async () => {
              const mas = Array.from(document.querySelectorAll('aside button')).find((b) =>
                (b.textContent || '').includes('Más')
              )
              if (!mas) return false
              mas.click()
              await esperar(700)
              return true
            }
            for (const titulo of titulos) {
              try {
                if (!(await abrirPanel())) break
                const tile = Array.from(document.querySelectorAll('button')).find((b) =>
                  (b.textContent || '').includes(titulo)
                )
                if (!tile) {
                  paginas.push({ etiqueta: 'Más · ' + titulo, render: false, error: 'tile no encontrado' })
                  continue
                }
                tile.click()
                await esperar(1800)
                const main = document.querySelector('main')
                const texto = (main && main.textContent ? main.textContent : '').trim()
                paginas.push({
                  etiqueta: 'Más · ' + titulo,
                  render: texto.length > 0,
                  pagina: main ? main.getAttribute('data-page') : '',
                  largo: texto.length,
                  muestra: texto.slice(0, 100)
                })
              } catch (error) {
                paginas.push({ etiqueta: 'Más · ' + titulo, render: false, error: String(error) })
              }
            }

            return {
              ok: fallos.length === 0,
              apiPresente: Boolean(api),
              usuario: String(await api.invoke('auth:currentUser', undefined)),
              impresoras: (await api.invoke('settings:ticketSettings', undefined)).printers,
              entradas: document.querySelectorAll('input, select, textarea').length,
              htmlLen: document.getElementById('root')?.innerHTML.length ?? 0,
              textoInicial: (document.getElementById('root')?.textContent || '').slice(0, 80),
              errores,
              fallos,
              paginas
            }
          })()`),
            150_000
          )
          log.info(`Diagnóstico del renderizador: ${JSON.stringify(report)}`)
        }
      } catch (error) {
        log.error('No se pudo diagnosticar el renderizador', error)
      }
      app.quit()
    }, smokeSeconds * 1000)
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  autoBackup()
})

process.on('uncaughtException', (error) => {
  log.error('Error no capturado', error)
})
