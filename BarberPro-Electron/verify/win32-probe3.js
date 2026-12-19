/** Encontrar la forma correcta de decodificar el array de impresoras. */
const { app } = require('electron')
const koffi = require('koffi')

app
  .whenReady()
  .then(() => {
    const spool = koffi.load('winspool.drv')
    const PI2 = koffi.pointer(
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
    EnumPrintersW(6, null, 2, null, 0, needed, returned)
    const buf = Buffer.alloc(needed[0])
    EnumPrintersW(6, null, 2, buf, needed[0], needed, returned)
    const count = returned[0]
    console.log('impresoras:', count, 'bytes:', needed[0], 'por struct:', needed[0] / count)

    const intentos = {
      'decode con array de tipos': () => {
        const arr = koffi.decode(buf, koffi.array('PRINTER_INFO_2W', count))
        return arr.map((p) => [p && p.pPrinterName, p && p.pDriverName, p && p.Attributes])
      },
      'decode con view': () => {
        const v = koffi.view ? koffi.view(buf, PI2, count) : null
        return v ? v.map((p) => [p && p.pPrinterName, p && p.pDriverName, p && p.Attributes]) : 'sin view'
      },
      'decode puntero unico': () => {
        const arr = koffi.decode(buf, PI2)
        return [[arr && arr.pPrinterName, arr && arr.pDriverName, arr && arr.Attributes]]
      },
      'decode tipo string por indice': () => {
        const arr = koffi.decode(buf, 'PRINTER_INFO_2W', count)
        return arr.map((p) => [p && p.pPrinterName, p && p.pDriverName, p && p.Attributes])
      }
    }
    for (const [nombre, fn] of Object.entries(intentos)) {
      try {
        console.log(nombre, '=>', JSON.stringify(fn()))
      } catch (error) {
        console.log(nombre, '=> ERROR', error.message)
      }
    }
    app.exit(0)
  })
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })