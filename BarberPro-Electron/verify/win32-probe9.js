/** Probe final: EnumPrintersW nivel 4 + GetPrinterW con puntero DEVMODE. */
const { app } = require('electron')
const koffi = require('koffi')

app
  .whenReady()
  .then(() => {
    const spool = koffi.load('winspool.drv')
    const adv = koffi.load('advapi32.dll')

    const EnumPrintersW = spool.func(
      'int __stdcall EnumPrintersW(uint32_t Flags, const char16_t *Name, uint32_t Level, _Out_ uint8_t *pPrinterEnum, uint32_t cbBuf, _Out_ uint32_t *pcbNeeded, _Out_ uint32_t *pcReturned)'
    )
    const OpenPrinterW = spool.func(
      'int __stdcall OpenPrinterW(const char16_t *pPrinterName, _Out_ void **phPrinter, void *pDefault)'
    )
    const GetPrinterW = spool.func(
      'int __stdcall GetPrinterW(void *hPrinter, uint32_t Level, _Out_ uint8_t *pPrinter, uint32_t cbBuf)'
    )
    const ClosePrinter = spool.func('int __stdcall ClosePrinter(void *hPrinter)')
    const RegOpenKeyExW = adv.func(
      'int __stdcall RegOpenKeyExW(void *hKey, const char16_t *lpSubKey, uint32_t ulOptions, uint32_t samDesired, _Out_ void **phkResult)'
    )
    const RegQueryValueExW = adv.func(
      'int __stdcall RegQueryValueExW(void *hKey, const char16_t *lpValueName, void *lpReserved, _Out_ uint32_t *lpType, _Out_ uint8_t *lpData, _Inout_ uint32_t *lpcbData)'
    )
    const RegCloseKey = adv.func('int __stdcall RegCloseKey(void *hKey)')

    // --- EnumPrintersW nivel 4 con detección automática de stride ---
    const needed = [0]
    const returned = [0]
    EnumPrintersW(6, null, 4, null, 0, needed, returned)
    const buf = Buffer.alloc(needed[0])
    EnumPrintersW(6, null, 4, buf, needed[0], needed, returned)
    const count = returned[0]
    const base = koffi.address(buf)

    const leerTexto = (pos) => {
      if (pos < 0 || pos + 8 > buf.length) return ''
      const puntero = buf.readBigUInt64LE(pos)
      if (puntero === 0n) return ''
      const offset = Number(puntero - base)
      if (offset < 0 || offset >= buf.length) return ''
      let texto = ''
      for (let i = offset; i + 1 < buf.length; i += 2) {
        const code = buf.readUInt16LE(i)
        if (code === 0) break
        texto += String.fromCharCode(code)
        if (texto.length > 512) break
      }
      return texto
    }

    const strides = [16, 20, 24]
    let stride = 0
    for (const s of strides) {
      let ok = count > 0
      for (let i = 0; i < count && ok; i += 1) {
        const ptr = buf.readBigUInt64LE(i * s)
        const off = Number(ptr - base)
        if (off < 0 || off >= buf.length) ok = false
      }
      if (ok) {
        stride = s
        break
      }
    }
    console.log('count', count, 'bytes', needed[0], 'stride detectado', stride)
    const nombres = []
    for (let i = 0; i < count && stride; i += 1) {
      nombres.push({
        nombre: leerTexto(i * stride),
        atributos: buf.readUInt32LE(i * stride + 16)
      })
    }
    console.log(JSON.stringify(nombres))

    // --- Driver por nombre (registro) ---
    const driverDe = (nombre) => {
      const keyOut = [null]
      const err = RegOpenKeyExW(
        0x80000002,
        'SYSTEM\\CurrentControlSet\\Control\\Print\\Printers\\' + nombre,
        1,
        1,
        keyOut
      )
      if (err !== 0 || !keyOut[0]) return ''
      try {
        const type = [0]
        const size = [512]
        const data = Buffer.alloc(512)
        const q = RegQueryValueExW(keyOut[0], 'Printer Driver', null, type, data, size)
        if (q !== 0 || type[0] !== 1) return ''
        return data.toString('utf16le', 0, size[0]).replace(/\0+$/, '')
      } finally {
        RegCloseKey(keyOut[0])
      }
    }
    for (const n of nombres) {
      if (n.nombre) console.log('  driver de', n.nombre, '=>', driverDe(n.nombre))
    }

    // --- GetPrinterW nivel 2 para el papel ---
    const DEVMODEW = koffi.struct('DEVMODEW', {
      dmDeviceName: 'char16_t[32]',
      dmSpecVersion: 'uint16_t',
      dmDriverVersion: 'uint16_t',
      dmSize: 'uint16_t',
      dmDriverExtra: 'uint16_t',
      dmFields: 'uint32_t',
      dmPositionX: 'int32_t',
      dmPositionY: 'int32_t',
      dmScale: 'uint16_t',
      dmCopies: 'uint16_t',
      dmDefaultSource: 'uint16_t',
      dmPrintQuality: 'uint16_t',
      dmColor: 'uint16_t',
      dmDuplex: 'uint16_t',
      dmOrientation: 'uint16_t',
      dmPaperSize: 'uint16_t',
      dmPaperLength: 'uint16_t',
      dmPaperWidth: 'uint16_t',
      dmMinScale: 'uint16_t',
      dmMajScale: 'uint16_t',
      dmICMMethod: 'uint32_t',
      dmICMIntent: 'uint32_t',
      dmMediaType: 'uint32_t',
      dmDitherType: 'uint32_t',
      dmReserved1: 'uint32_t',
      dmReserved2: 'uint32_t',
      dmPanningWidth: 'uint32_t'
    })
    for (const n of nombres) {
      if (!n.nombre) continue
      const hOut = [null]
      if (!OpenPrinterW(n.nombre, hOut, null) || !hOut[0]) {
        console.log('  no se pudo abrir', n.nombre)
        continue
      }
      try {
        const raw = Buffer.alloc(4096)
        if (!GetPrinterW(hOut[0], 2, raw, 4096)) {
          console.log('  GetPrinterW falló para', n.nombre)
          continue
        }
        const devmodePtr = raw.readBigUInt64LE(56)
        console.log(
          '  ' + n.nombre + ': pDevMode=' + (devmodePtr === 0n ? 'null' : '0x' + devmodePtr.toString(16))
        )
        if (devmodePtr !== 0n) {
          const dm = koffi.decode(devmodePtr, DEVMODEW)
          console.log(
            '     dmFormName=' + String(dm.dmFormName ?? '') +
              ' dmPaperWidth=' + dm.dmPaperWidth +
              ' dmPaperLength=' + dm.dmPaperLength +
              ' dmSize=' + dm.dmSize
          )
        }
      } finally {
        ClosePrinter(hOut[0])
      }
    }

    app.exit(0)
  })
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })