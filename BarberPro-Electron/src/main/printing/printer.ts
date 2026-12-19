/**
 * Gestor de impresión térmica de tickets — réplica de app/printing/printer.py.
 *
 * Impresión DIRECTA, sin abrir ventanas de Windows:
 * 1. Se elige la impresora: la configurada en Ajustes; si falta o no existe,
 *    la predeterminada de Windows; si tampoco hay, la primera disponible.
 * 2. Se DETECTA el formato de papel (58 mm u 80 mm) por el nombre/driver.
 * 3. Si el ticket venía formateado para otro ancho, se REALINEA línea por
 *    línea (anti «escalera»).
 * 4. Se envía RAW/ESC-POS con winspool.drv (vía koffi): init ESC @, logo
 *    rasterizado GS v 0, texto CP437 y corte GS V.
 */
import { execFileSync } from 'node:child_process'
import { log } from '../logger'
import { FORMAT_WIDTH_CHARS } from '@shared/constants'
import { buildEscpos } from './escpos'
import { realignTicketText, ticketSourceWidth } from './ticket'
import { enumPrintersNative } from './win32'

// ---------------------------------------------------------------------------
// Detección de formato de papel (portada de ABCell Pro)
// ---------------------------------------------------------------------------

const RE_80MM = new RegExp(
  '(^|[^0-9])(80\\s*mm|pos[-\\s_]*80|xp[-\\s_]*80|rp[-\\s_]*80|tp[-\\s_]*80|' +
    'ec[-\\s_]*pm[-\\s_]*80|atp[-\\s_]*80|tm[-\\s_]*t88|tm[-\\s_]*t82|' +
    'tm[-\\s_]*m30|srp[-\\s_]*3[35]0|tsp\\s*1[04]|ct[-\\s_]*s310|72\\s*mm|80c\\b)',
  'i'
)
const RE_58MM = new RegExp(
  '(^|[^0-9])(58\\s*mm|pos[-\\s_]*58|xp[-\\s_]*58|rp[-\\s_]*58|tp[-\\s_]*58|' +
    'ec[-\\s_]*pm[-\\s_]*58|pt[-\\s_]*210|tm[-\\s_]*t20|mtp[-\\s_]*(ii|2|3)|' +
    'goojprt|48\\s*mm|58c\\b)',
  'i'
)

/** Determina si una impresora térmica es de formato 80 mm o 58 mm. */
export function classifyPaperFormat(
  printerName = '',
  driverName = '',
  formName = '',
  paperWidthTenths = 0
): string {
  const text = `${printerName} ${driverName} ${formName}`.trim()
  if (RE_80MM.test(text)) return '80mm'
  if (RE_58MM.test(text)) return '58mm'
  const width = Math.trunc(Number(paperWidthTenths) || 0)
  if (width >= 650 && width <= 950) return '80mm'
  if (width >= 380 && width < 650) return '58mm'
  return ''
}

// ---------------------------------------------------------------------------
// winspool.drv vía koffi (equivalente a pywin32/win32print)
// ---------------------------------------------------------------------------

interface KoffiLibrary {
  func: (signature: string) => (...args: unknown[]) => number
}

interface KoffiModule {
  load: (library: string) => KoffiLibrary
  struct: (name: string, fields: Record<string, string>) => unknown
  decode: (pointer: unknown, type: unknown) => Record<string, unknown>
  sizeof: (type: unknown) => number
}

function loadKoffi(): KoffiModule {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return require('koffi') as KoffiModule
}

interface WinspoolApi {
  OpenPrinterW(name: string, handleOut: unknown[], defaults: unknown): number
  ClosePrinter(handle: unknown): number
  GetPrinterW(
    handle: unknown,
    level: number,
    buffer: Buffer,
    size: number,
    needed: unknown[]
  ): number
  StartDocPrinterW(handle: unknown, level: number, docInfo: Record<string, unknown>): number
  StartPagePrinter(handle: unknown): number
  WritePrinter(handle: unknown, data: Uint8Array, count: number, written: unknown[]): number
  EndPagePrinter(handle: unknown): number
  EndDocPrinter(handle: unknown): number
}

interface WinspoolContext {
  api: WinspoolApi
  PRINTER_INFO_2W: unknown
  DEVMODEW: unknown
  DOC_INFO_1W: unknown
}

let spoolContext: WinspoolContext | null | undefined

function loadWinspool(): WinspoolContext | null {
  if (spoolContext !== undefined) return spoolContext
  try {
    const koffi = loadKoffi()
    const spool = koffi.load('winspool.drv')

    // Las estructuras se registran por nombre: los punteros se declaran ya en
    // la firma de cada función (`_Out_`, `_In_`). Declararlas con koffi.pointer
    // y pasar una instancia hacía que koffi esperara un doble puntero.
    const PRINTER_INFO_2W = koffi.struct('PRINTER_INFO_2W', {
      pPrinterName: 'char16_t *',
      pServerName: 'char16_t *',
      pShareName: 'char16_t *',
      pPortName: 'char16_t *',
      pDriverName: 'char16_t *',
      pComment: 'char16_t *',
      pLocation: 'char16_t *',
      pDevMode: 'void *',
      pSepFile: 'char16_t *',
      pPrintProcessor: 'char16_t *',
      pDataType: 'char16_t *',
      pParameters: 'char16_t *',
      pSecurityDescriptor: 'void *',
      Attributes: 'uint32_t',
      Priority: 'uint32_t',
      DefaultPriority: 'uint32_t',
      StartTime: 'uint32_t',
      UntilTime: 'uint32_t',
      Status: 'uint32_t',
      cJobs: 'uint32_t',
      AveragePPM: 'uint32_t'
    })

    // DEVMODEW real: la unión de impresión ocupa 16 bytes (8 campos int16_t).
    const DEVMODEW = koffi.struct('DEVMODEW', {
      dmDeviceName: 'uint8_t[64]',
      dmSpecVersion: 'uint16_t',
      dmDriverVersion: 'uint16_t',
      dmSize: 'uint16_t',
      dmDriverExtra: 'uint16_t',
      dmFields: 'uint32_t',
      dmOrientation: 'int16_t',
      dmPaperSize: 'int16_t',
      dmPaperLength: 'int16_t',
      dmPaperWidth: 'int16_t',
      dmScale: 'int16_t',
      dmCopies: 'int16_t',
      dmDefaultSource: 'int16_t',
      dmPrintQuality: 'int16_t',
      dmColor: 'int16_t',
      dmDuplex: 'int16_t',
      dmYResolution: 'int16_t',
      dmTTOption: 'int16_t',
      dmCollate: 'int16_t',
      dmFormName: 'uint8_t[64]',
      dmLogPixels: 'uint16_t',
      dmBitsPerPel: 'uint32_t',
      dmPelsWidth: 'uint32_t',
      dmPelsHeight: 'uint32_t',
      dmDisplayFlags: 'uint32_t',
      dmDisplayFrequency: 'uint32_t',
      dmICMMethod: 'uint32_t',
      dmICMIntent: 'uint32_t',
      dmMediaType: 'uint32_t',
      dmDitherType: 'uint32_t',
      dmReserved1: 'uint32_t',
      dmReserved2: 'uint32_t',
      dmPanningWidth: 'uint32_t',
      dmPanningHeight: 'uint32_t'
    })

    const DOC_INFO_1W = koffi.struct('DOC_INFO_1W', {
      pDocName: 'char16_t *',
      pOutputFile: 'char16_t *',
      pDataType: 'char16_t *'
    })

    const api = {
      OpenPrinterW: spool.func(
        'int __stdcall OpenPrinterW(const char16_t *pPrinterName, _Out_ void **phPrinter, void *pDefault)'
      ),
      ClosePrinter: spool.func('int __stdcall ClosePrinter(void *hPrinter)'),
      GetPrinterW: spool.func(
        'int __stdcall GetPrinterW(void *hPrinter, uint32_t Level, _Out_ uint8_t *pPrinter, ' +
          'uint32_t cbBuf, _Out_ uint32_t *pcbNeeded)'
      ),
      StartDocPrinterW: spool.func(
        'int __stdcall StartDocPrinterW(void *hPrinter, uint32_t Level, _In_ ' +
          'DOC_INFO_1W *pDocInfo)'
      ),
      StartPagePrinter: spool.func('int __stdcall StartPagePrinter(void *hPrinter)'),
      WritePrinter: spool.func(
        'int __stdcall WritePrinter(void *hPrinter, _In_ const uint8_t *pBuf, ' +
          'uint32_t cbBuf, _Out_ uint32_t *pcWritten)'
      ),
      EndPagePrinter: spool.func('int __stdcall EndPagePrinter(void *hPrinter)'),
      EndDocPrinter: spool.func('int __stdcall EndDocPrinter(void *hPrinter)')
    } as unknown as WinspoolApi

    spoolContext = { api, PRINTER_INFO_2W, DEVMODEW, DOC_INFO_1W }
    return spoolContext
  } catch (error) {
    spoolContext = null
    log.warn(`koffi no disponible (impresión RAW deshabilitada): ${String(error)}`)
    return null
  }
}

/** Código de error de Windows para enriquecer los mensajes de impresión. */
function windowsError(): string {
  try {
    const getLastError = loadKoffi().load('kernel32.dll').func('uint32_t GetLastError()')
    const code = Number(getLastError())
    return code > 0 ? ` (código de Windows: ${code})` : ''
  } catch {
    return ''
  }
}

/** Lee PaperWidth (décimas de mm) del DEVMODE de una impresora. 0 si no se puede. */
export function devmodePaperWidth(printerName: string): number {
  const context = loadWinspool()
  if (!context || !printerName) return 0
  const koffi = loadKoffi()
  let handle: unknown = null
  try {
    // Los parámetros `_Out_ void **` de koffi se pasan como arreglo de un
    // elemento; un objeto `{ value: ... }` provoca "expected void **".
    const handleOut: unknown[] = [null]
    if (!context.api.OpenPrinterW(printerName, handleOut, null)) return 0
    handle = handleOut[0]
    const buffer = Buffer.alloc(koffi.sizeof(context.PRINTER_INFO_2W) + 8192)
    const needed: unknown[] = [0]
    if (!context.api.GetPrinterW(handle, 2, buffer, buffer.length, needed)) return 0
    const info = koffi.decode(buffer, context.PRINTER_INFO_2W)
    const devmodePointer = info.pDevMode
    if (!devmodePointer) return 0
    const devmode = koffi.decode(devmodePointer, context.DEVMODEW)
    const width = Number(devmode.dmPaperWidth ?? 0)
    return width > 0 ? width : 0
  } catch {
    return 0
  } finally {
    if (handle) {
      try {
        context.api.ClosePrinter(handle)
      } catch {
        /* ignorar */
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Enumeración de impresoras (PowerShell / CIM)
// ---------------------------------------------------------------------------

export interface PrinterInfo {
  name: string
  driver: string
  isDefault: boolean
}

let printerCache: { at: number; printers: PrinterInfo[] } | null = null
const PRINTER_CACHE_MS = 30_000

/** Impresoras instaladas en el sistema (nombre, driver, ¿predeterminada?). */
export function listPrinters(force = false): PrinterInfo[] {
  const now = Date.now()
  if (!force && printerCache && now - printerCache.at < PRINTER_CACHE_MS) {
    return printerCache.printers
  }
  const printers: PrinterInfo[] = []

  // Vía nativa (winspool): sin procesos externos y sin ventanas de consola.
  const nativas = enumPrintersNative()
  if (nativas.length > 0) {
    printers.push(...nativas)
  } else {
    // Respaldo: PowerShell (oculto) para sistemas donde koffi no esté disponible.
    try {
      const out = execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          'Get-CimInstance Win32_Printer | Select-Object Name,DriverName,Default | ConvertTo-Json -Compress'
        ],
        { encoding: 'utf-8', windowsHide: true, timeout: 20_000, maxBuffer: 10 * 1024 * 1024 }
      )
      const parsed = JSON.parse(out.trim() || '[]') as unknown
      const rows = (Array.isArray(parsed) ? parsed : parsed ? [parsed] : []) as Array<{
        Name?: string
        DriverName?: string
        Default?: boolean
      }>
      for (const row of rows) {
        if (row.Name) {
          printers.push({
            name: String(row.Name),
            driver: String(row.DriverName ?? ''),
            isDefault: Boolean(row.Default)
          })
        }
      }
    } catch (error) {
      log.warn(`No se pudo enumerar impresoras: ${String(error)}`)
    }
  }
  printerCache = { at: now, printers }
  return printers
}

export function defaultPrinterName(): string {
  const found = listPrinters().find((printer) => printer.isDefault)
  return found ? found.name : ''
}

/** Formato de papel de una impresora instalada ("", "58mm" u "80mm"). */
export function detectPaperFormat(printerName: string): string {
  if (!printerName) return ''
  const info = listPrinters().find(
    (printer) => printer.name.toLowerCase() === printerName.toLowerCase()
  )
  if (!info) return classifyPaperFormat(printerName)
  const byNameOrDriver = classifyPaperFormat(info.name, info.driver)
  if (byNameOrDriver) return byNameOrDriver
  // Como en la app original: como respaldo se consulta el ancho del DEVMODE.
  const paperWidth = devmodePaperWidth(printerName)
  return classifyPaperFormat(info.name, info.driver, '', paperWidth)
}

/** Elige la impresora SIN abrir ventanas: configurada → predeterminada → primera. */
export function resolvePrinter(configured: string): [string, string] {
  const installed = listPrinters()
  const names = installed.map((printer) => printer.name)
  let name = ''
  const wanted = String(configured ?? '').trim()
  if (wanted && names.some((candidate) => candidate === wanted)) {
    name = wanted
  }
  if (!name) {
    const candidate = defaultPrinterName()
    if (candidate && names.some((item) => item === candidate)) {
      name = candidate
      log.info(`Usando la impresora predeterminada de Windows: ${name}`)
    }
  }
  if (!name && installed.length) {
    name = installed[0].name
    log.info(`Usando la primera impresora disponible: ${name}`)
  }
  return [name, detectPaperFormat(name)]
}

// ---------------------------------------------------------------------------
// Envío RAW (winspool.drv) — sin ventanas
// ---------------------------------------------------------------------------

/** Envía bytes RAW (ESC/POS) a la impresora de Windows. */
export function printRawWindows(printerName: string, data: Uint8Array): void {
  const context = loadWinspool()
  if (!context) {
    throw new Error('koffi no está disponible (impresión RAW deshabilitada).')
  }
  let handle: unknown = null
  try {
    // `void **` y `uint32_t *` se entregan como arreglos de un elemento.
    const handleOut: unknown[] = [null]
    if (!context.api.OpenPrinterW(printerName, handleOut, null)) {
      throw new Error(`OpenPrinterW falló para «${printerName}»${windowsError()}`)
    }
    handle = handleOut[0]
    const docInfo: Record<string, unknown> = {
      pDocName: 'Barber Pro - Ticket',
      pOutputFile: null,
      pDataType: 'RAW'
    }
    if (!context.api.StartDocPrinterW(handle, 1, docInfo)) {
      throw new Error(`StartDocPrinterW falló${windowsError()}`)
    }
    try {
      if (!context.api.StartPagePrinter(handle)) {
        throw new Error(`StartPagePrinter falló${windowsError()}`)
      }
      const written: unknown[] = [0]
      if (!context.api.WritePrinter(handle, data, data.length, written)) {
        throw new Error(`WritePrinter falló${windowsError()}`)
      }
      if (!context.api.EndPagePrinter(handle)) {
        throw new Error(`EndPagePrinter falló${windowsError()}`)
      }
    } finally {
      context.api.EndDocPrinter(handle)
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new Error(
      `No se pudo imprimir en «${printerName}» por el método RAW.\nDetalle: ${detail}`
    )
  } finally {
    if (handle) {
      try {
        context.api.ClosePrinter(handle)
      } catch {
        /* ignorar */
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Orquestador
// ---------------------------------------------------------------------------

export class PrinterManager {
  constructor(private readonly getSetting: (key: string, fallback?: unknown) => unknown) {}

  currentPrinter(): string {
    return String(this.getSetting('ticket.printer_name', '') ?? '')
  }

  /** Imprime el ticket DIRECTO, sin abrir ventanas. Devuelve (éxito, mensaje). */
  printSaleTicket(ticketText: string, logoPath?: string | null): { ok: boolean; message: string } {
    try {
      return this.print(ticketText, logoPath)
    } catch (error) {
      log.error('Impresión falló', error)
      const detail = error instanceof Error ? error.message : String(error)
      return {
        ok: false,
        message:
          'No se pudo imprimir el ticket.\n' +
          `Detalle: ${detail}\n\n` +
          'Verifica que la impresora esté encendida, con papel y sin errores en ' +
          'Windows (panel de impresoras).'
      }
    }
  }

  private print(
    ticketText: string,
    logoPath: string | null | undefined
  ): { ok: boolean; message: string } {
    const [printerName, paperFormat] = resolvePrinter(this.currentPrinter())

    if (!printerName) {
      const message =
        'No hay ninguna impresora instalada en Windows.\n' +
        'Conecta la impresora térmica e instálala en el panel de impresoras de Windows.'
      log.error(message)
      return { ok: false, message }
    }

    if (this.currentPrinter() && this.currentPrinter() !== printerName) {
      log.info(
        `La impresora configurada «${this.currentPrinter()}» no está disponible; se usa «${printerName}».`
      )
    }

    // Ancho real del papel: detectado; si no, el configurado
    let configuredWidth = 48
    try {
      configuredWidth = Number(this.getSetting('ticket.width_chars', 48) ?? 48) || 48
    } catch {
      configuredWidth = 48
    }
    const targetChars = paperFormat
      ? (FORMAT_WIDTH_CHARS[paperFormat] ?? configuredWidth)
      : configuredWidth
    const sourceWidth = ticketSourceWidth(ticketText)
    if (targetChars && sourceWidth > targetChars) {
      ticketText = realignTicketText(ticketText, targetChars)
      log.info(
        `Ticket realineado de ${sourceWidth} a ${targetChars} columnas (formato ${paperFormat || 'configurado'}).`
      )
    }

    const widthChars = targetChars || configuredWidth

    const data = buildEscpos(ticketText, {
      logoPath: logoPath ?? null,
      widthChars,
      showLogo: Boolean(this.getSetting('ticket.show_logo', true)),
      autoCut: Boolean(this.getSetting('ticket.auto_cut', true)),
      openDrawer: Boolean(this.getSetting('ticket.open_drawer', false))
    })

    try {
      printRawWindows(printerName, data)
      return {
        ok: true,
        message:
          `Ticket enviado a «${printerName}»` +
          (paperFormat ? ` (formato ${paperFormat}).` : '.')
      }
    } catch (error) {
      log.error(`Impresión RAW falló en «${printerName}»`, error)
      const detail = error instanceof Error ? error.message : String(error)
      return {
        ok: false,
        message:
          `No se pudo imprimir en «${printerName}» (RAW/ESC-POS).\n` +
          `Detalle: ${detail}\n\n` +
          'Verifica que la impresora esté encendida, con papel, sin trabajos ' +
          'atascados y configurada como impresora predeterminada de Windows.'
      }
    }
  }
}