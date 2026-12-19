/**
 * Llamadas nativas a Windows vía koffi (SIN procesos hijo).
 *
 * - Lectura del MachineGuid del registro (equivalente a winreg).
 * - Enumerado de impresoras (winspool: EnumPrintersW nivel 4).
 * - Driver de cada impresora (registro: ...\Print\Printers\<nombre>).
 *
 * Equivalen a lo que hacía la app Python (winreg/win32print) pero sin lanzar
 * `reg.exe` ni `powershell.exe`, para que jamás aparezca una ventana de consola
 * ante el usuario.
 */
import { log } from '../logger'

const HKEY_CLASSES_ROOT = 0x80000000
const HKEY_CURRENT_USER = 0x80000001
const HKEY_LOCAL_MACHINE = 0x80000002
const REG_SZ = 1
const KEY_QUERY_VALUE = 0x0001
const KEY_ENUMERATE_SUB_KEYS = 0x0008
const PRINTER_ENUM_FLAGS = 0x00000006 // local + connections
const PRINTER_ATTRIBUTE_DEFAULT = 0x00000004
const PRINT_REG_PATH = 'SYSTEM\\CurrentControlSet\\Control\\Print\\Printers'

interface KoffiModule {
  load: (library: string) => Record<string, (...args: unknown[]) => number>
  pointer: (name: string, inner?: unknown) => unknown
  decode: (pointer: unknown, type: unknown, count?: number) => unknown
  address: (buffer: Buffer | ArrayBuffer) => bigint
}

interface Win32Api {
  advapi32: {
    RegOpenKeyExW(
      key: unknown,
      subKey: string,
      options: number,
      access: number,
      outKey: unknown
    ): number
    RegQueryValueExW(
      key: unknown,
      valueName: string,
      reserved: unknown,
      type: unknown,
      data: unknown,
      size: unknown
    ): number
    RegEnumKeyExW(
      key: unknown,
      index: number,
      name: unknown,
      nameSize: unknown,
      reserved: unknown,
      className: unknown,
      classSize: unknown,
      lastWrite: unknown
    ): number
    RegCloseKey(key: unknown): number
  }
  winspool: {
    EnumPrintersW(
      flags: number,
      name: unknown,
      level: number,
      buffer: unknown,
      size: number,
      needed: unknown,
      returned: unknown
    ): number
  }
}

let api: Win32Api | null | undefined

function loadKoffi(): KoffiModule {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return require('koffi') as KoffiModule
}

function loadApi(): Win32Api | null {
  if (api !== undefined) return api
  try {
    const koffi = loadKoffi()
    const advapi32 = koffi.load('advapi32.dll') as unknown as {
      func: (signature: string) => unknown
    }
    const winspool = koffi.load('winspool.drv') as unknown as {
      func: (signature: string) => unknown
    }
    const apiValue: Win32Api = {
      advapi32: {
        RegOpenKeyExW: advapi32.func(
          'int __stdcall RegOpenKeyExW(void *hKey, const char16_t *lpSubKey, uint32_t ulOptions, uint32_t samDesired, _Out_ void **phkResult)'
        ) as unknown as Win32Api['advapi32']['RegOpenKeyExW'],
        RegQueryValueExW: advapi32.func(
          'int __stdcall RegQueryValueExW(void *hKey, const char16_t *lpValueName, void *lpReserved, _Out_ uint32_t *lpType, _Out_ uint8_t *lpData, _Inout_ uint32_t *lpcbData)'
        ) as unknown as Win32Api['advapi32']['RegQueryValueExW'],
        RegEnumKeyExW: advapi32.func(
          'int __stdcall RegEnumKeyExW(void *hKey, uint32_t dwIndex, char16_t *lpName, _Inout_ uint32_t *lpcchName, void *lpReserved, char16_t *lpClass, _Inout_ uint32_t *lpcchClass, void *lpftLastWriteTime)'
        ) as unknown as Win32Api['advapi32']['RegEnumKeyExW'],
        RegCloseKey: advapi32.func(
          'int __stdcall RegCloseKey(void *hKey)'
        ) as unknown as Win32Api['advapi32']['RegCloseKey']
      },
      winspool: {
        EnumPrintersW: winspool.func(
          'int __stdcall EnumPrintersW(uint32_t Flags, const char16_t *Name, uint32_t Level, _Out_ uint8_t *pPrinterEnum, uint32_t cbBuf, _Out_ uint32_t *pcbNeeded, _Out_ uint32_t *pcReturned)'
        ) as unknown as Win32Api['winspool']['EnumPrintersW']
      }
    }
    api = apiValue
    return apiValue
  } catch (error) {
    api = null
    log.warn(`Llamadas nativas no disponibles: ${String(error)}`)
    return null
  }
}

/** Lee un valor REG_SZ del registro; '' si no existe. */
function readRegistryString(root: number, path: string, valueName: string): string {
  const context = loadApi()
  if (!context) return ''
  const keyOut: unknown[] = [null]
  const opened = context.advapi32.RegOpenKeyExW(
    root,
    path,
    KEY_QUERY_VALUE,
    KEY_QUERY_VALUE,
    keyOut
  )
  if (opened !== 0 || !keyOut[0]) return ''
  try {
    const type: unknown[] = [0]
    const size: unknown[] = [1024]
    const data = Buffer.alloc(Number(size[0]))
    const queried = context.advapi32.RegQueryValueExW(keyOut[0], valueName, null, type, data, size)
    if (queried !== 0 || Number(type[0]) !== REG_SZ) return ''
    const bytes = Number(size[0])
    if (bytes <= 0) return ''
    return data.toString('utf16le', 0, bytes).replace(/\0+$/, '')
  } catch {
    return ''
  } finally {
    try {
      context.advapi32.RegCloseKey(keyOut[0])
    } catch {
      /* ignorar */
    }
  }
}

/** Abre una clave del registro; devuelve null si no existe. */
function openRegistryKey(root: number, path: string, access: number): unknown | null {
  const context = loadApi()
  if (!context) return null
  const keyOut: unknown[] = [null]
  const opened = context.advapi32.RegOpenKeyExW(root, path, 0, access, keyOut)
  return opened === 0 && keyOut[0] ? keyOut[0] : null
}

function closeRegistryKey(key: unknown): void {
  if (!key) return
  const context = loadApi()
  if (!context) return
  try {
    context.advapi32.RegCloseKey(key)
  } catch {
    /* ignorar */
  }
}

/** ¿Existe la clave indicada? */
function registryKeyExists(root: number, path: string): boolean {
  const key = openRegistryKey(root, path, KEY_QUERY_VALUE)
  if (!key) return false
  closeRegistryKey(key)
  return true
}

/** Nombres de las subclaves de una clave del registro. */
function registrySubKeys(root: number, path: string): string[] {
  const context = loadApi()
  if (!context) return []
  const key = openRegistryKey(root, path, KEY_QUERY_VALUE | KEY_ENUMERATE_SUB_KEYS)
  if (!key) return []
  const names: string[] = []
  try {
    for (let index = 0; index < 512; index += 1) {
      const buffer = Buffer.alloc(512 * 2)
      const size: unknown[] = [512]
      const result = context.advapi32.RegEnumKeyExW(
        key,
        index,
        buffer,
        size,
        null,
        null,
        null,
        null
      )
      if (result !== 0) break // 259 = ERROR_NO_MORE_ITEMS
      names.push(buffer.toString('utf16le', 0, Number(size[0]) * 2).replace(/\0+$/, ''))
    }
  } catch {
    /* clave sin permisos: seguir con lo que se pudo leer */
  } finally {
    closeRegistryKey(key)
  }
  return names
}

/**
 * ¿Está registrado el protocolo whatsapp:// en Windows?
 * Es la señal más fiable de que la app de escritorio está instalada (también
 * cubre la versión de Microsoft Store, cuyo ejecutable no está en Program Files).
 */
export function whatsappProtocolRegistered(): boolean {
  if (process.platform !== 'win32') return false
  const roots = [HKEY_CURRENT_USER, HKEY_CLASSES_ROOT, HKEY_LOCAL_MACHINE]
  const paths = [
    'Software\\Classes\\whatsapp\\shell\\open\\command',
    'whatsapp\\shell\\open\\command'
  ]
  for (const root of roots) {
    for (const keyPath of paths) {
      const command = readRegistryString(root, keyPath, '')
      if (/whatsapp/i.test(command)) return true
    }
  }
  // WhatsApp desde Microsoft Store: el protocolo vive dentro del paquete
  // AppModel, por ejemplo ...\Packages\5319275A.WhatsAppDesktop_...\
  //   5319275A.WhatsAppDesktop_...!App\windows.protocol\whatsapp
  const appModelBase =
    'SOFTWARE\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\CurrentVersion\\AppModel\\PackageRepository\\Packages'
  for (const root of [HKEY_LOCAL_MACHINE, HKEY_CURRENT_USER]) {
    for (const packageName of registrySubKeys(root, appModelBase)) {
      if (!/WhatsAppDesktop/i.test(packageName)) continue
      const packagePath = `${appModelBase}\\${packageName}`
      // Dentro del paquete hay una clave con el AppUserModelId, por ejemplo
      // `5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App`.
      for (const appName of registrySubKeys(root, packagePath)) {
        const protocol = `${packagePath}\\${appName}\\windows.protocol\\whatsapp`
        if (registryKeyExists(root, protocol)) return true
      }
      // Algunas versiones registran el protocolo directamente en el paquete.
      if (registryKeyExists(root, `${packagePath}\\windows.protocol\\whatsapp`)) return true
    }
  }
  return false
}

/** MachineGuid de Windows leído del registro (sin reg.exe). '' si no existe. */
export function readMachineGuid(): string {
  if (process.platform !== 'win32') return ''
  return readRegistryString(
    HKEY_LOCAL_MACHINE,
    'SOFTWARE\\Microsoft\\Cryptography',
    'MachineGuid'
  ).trim().toLowerCase()
}

/** Driver de una impresora instalada (registro de Windows). */
export function printerDriverByName(printerName: string): string {
  if (process.platform !== 'win32' || !printerName) return ''
  return readRegistryString(HKEY_LOCAL_MACHINE, `${PRINT_REG_PATH}\\${printerName}`, 'Printer Driver')
}

export interface PrinterEntry {
  name: string
  driver: string
  isDefault: boolean
}

/** Lee un texto UTF-16 (terminado en nulo) apuntado por un puntero del buffer. */
function readWideString(buf: Buffer, position: number, base: bigint): string {
  if (position < 0 || position + 8 > buf.length) return ''
  let pointer: bigint
  try {
    pointer = buf.readBigUInt64LE(position)
  } catch {
    return ''
  }
  if (pointer === 0n) return ''
  const offset = Number(pointer - base)
  if (!Number.isFinite(offset) || offset < 0 || offset >= buf.length) return ''
  let text = ''
  for (let i = offset; i + 1 < buf.length; i += 2) {
    const code = buf.readUInt16LE(i)
    if (code === 0) break
    text += String.fromCharCode(code)
    if (text.length > 512) break
  }
  return text
}

/** Impresoras instaladas (local + conectadas) con su driver y marca de predeterminada. */
export function enumPrintersNative(): PrinterEntry[] {
  if (process.platform !== 'win32') return []
  const context = loadApi()
  if (!context) return []
  const koffi = loadKoffi()
  try {
    const needed: unknown[] = [0]
    const returned: unknown[] = [0]
    // Primera llamada: conocer el tamaño del buffer.
    if (context.winspool.EnumPrintersW(PRINTER_ENUM_FLAGS, null, 4, null, 0, needed, returned) === 0) {
      return []
    }
    const size = Math.max(Number(needed[0]), 1)
    const buffer = Buffer.alloc(size)
    if (!context.winspool.EnumPrintersW(PRINTER_ENUM_FLAGS, null, 4, buffer, size, needed, returned)) {
      return []
    }
    const count = Math.max(Number(returned[0]), 0)
    if (count === 0 || count > 512) return []
    const base = koffi.address(buffer)

    // PRINTER_INFO_4W: {pPrinterName, pServerName, Attributes} → 24 bytes con relleno.
    const strides = [16, 20, 24]
    let stride = 0
    for (const candidate of strides) {
      let ok = true
      for (let i = 0; i < count && ok; i += 1) {
        const pointer = buffer.readBigUInt64LE(i * candidate)
        const offset = Number(pointer - base)
        if (offset < 0 || offset >= buffer.length) ok = false
      }
      if (ok) {
        stride = candidate
        break
      }
    }
    if (!stride) return []

    const printers: PrinterEntry[] = []
    for (let i = 0; i < count; i += 1) {
      const start = i * stride
      const name = readWideString(buffer, start, base)
      if (!name) continue
      let attributes = 0
      try {
        attributes = buffer.readUInt32LE(start + 16)
      } catch {
        attributes = 0
      }
      printers.push({
        name,
        driver: printerDriverByName(name),
        isDefault: (attributes & PRINTER_ATTRIBUTE_DEFAULT) !== 0
      })
    }
    return printers
  } catch (error) {
    log.warn(`EnumPrintersW falló: ${String(error)}`)
    return []
  }
}