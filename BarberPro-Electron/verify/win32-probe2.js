/** Diagnóstico detallado de koffi: registro y EnumPrinters. */
const { app } = require('electron')
const koffi = require('koffi')

app
  .whenReady()
  .then(() => {
    const adv = koffi.load('advapi32.dll')
    const spool = koffi.load('winspool.drv')

    const RegOpenKeyExW = adv.func(
      'int __stdcall RegOpenKeyExW(void *hKey, const char16_t *lpSubKey, uint32_t ulOptions, uint32_t samDesired, _Out_ void **phkResult)'
    )
    const RegQueryValueExW = adv.func(
      'int __stdcall RegQueryValueExW(void *hKey, const char16_t *lpValueName, void *lpReserved, _Out_ uint32_t *lpType, _Out_ uint8_t *lpData, _Inout_ uint32_t *lpcbData)'
    )
    const RegCloseKey = adv.func('int __stdcall RegCloseKey(void *hKey)')

    // --- Registro: MachineGuid ---
    const keyOut = [null]
    const err = RegOpenKeyExW(0x80000002, 'SOFTWARE\\Microsoft\\Cryptography', 1, 1, keyOut)
    console.log('RegOpenKeyExW errorCode:', err, 'key:', keyOut[0] ? 'ok' : 'null')
    if (err === 0 && keyOut[0]) {
      const type = [0]
      const size = [512]
      const data = Buffer.alloc(512)
      const q = RegQueryValueExW(keyOut[0], 'MachineGuid', null, type, data, size)
      console.log('RegQueryValueExW:', q, 'type:', type[0], 'size:', size[0])
      if (q === 0 && type[0] === 1) {
        console.log('valor:', data.toString('utf16le', 0, size[0]).replace(/\0+$/, ''))
      }
      RegCloseKey(keyOut[0])
    }

    // --- EnumPrintersW nivel 2 ---
    const PRINTER_INFO_2W = koffi.pointer(
      'PRINTER_INFO_2W',
      koffi.struct({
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
    )
    const EnumPrintersW = spool.func(
      'int __stdcall EnumPrintersW(uint32_t Flags, const char16_t *Name, uint32_t Level, _Out_ uint8_t *pPrinterEnum, uint32_t cbBuf, _Out_ uint32_t *pcbNeeded, _Out_ uint32_t *pcReturned)'
    )
    const needed = [0]
    const returned = [0]
    const r1 = EnumPrintersW(0x00000006, null, 2, null, 0, needed, returned)
    console.log('EnumPrintersW tamaño:', r1, 'needed:', needed[0])
    const buf = Buffer.alloc(needed[0])
    const r2 = EnumPrintersW(0x00000006, null, 2, buf, needed[0], needed, returned)
    console.log('EnumPrintersW datos:', r2, 'devueltos:', returned[0])
    const arr = koffi.decode(buf, PRINTER_INFO_2W, returned[0])
    console.log('tipo decodificado:', Array.isArray(arr) ? `array(${arr.length})` : typeof arr)
    if (Array.isArray(arr)) {
      for (const p of arr.slice(0, 5)) {
        console.log('  impresora:', p && p.pPrinterName, '| driver:', p && p.pDriverName, '| attr:', p && p.Attributes)
      }
    }

    app.exit(0)
  })
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })