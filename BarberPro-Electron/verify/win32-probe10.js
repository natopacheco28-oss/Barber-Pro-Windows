/** Aislar: OpenPrinterW + GetPrinterW nivel 2. */
const { app } = require('electron')
const koffi = require('koffi')

app
  .whenReady()
  .then(() => {
    console.log('inicio')
    const spool = koffi.load('winspool.drv')
    const OpenPrinterW = spool.func(
      'int __stdcall OpenPrinterW(const char16_t *pPrinterName, _Out_ void **phPrinter, void *pDefault)'
    )
    const nombre = 'POS-58 (copy 1)'
    const hOut = [null]
    const ok = OpenPrinterW(nombre, hOut, null)
    console.log('OpenPrinterW:', ok, 'handle:', hOut[0] ? 'ok' : 'null')
    if (!ok || !hOut[0]) {
      app.exit(1)
      return
    }
    const GetPrinterW = spool.func(
      'int __stdcall GetPrinterW(void *hPrinter, uint32_t Level, _Out_ uint8_t *pPrinter, uint32_t cbBuf)'
    )
    console.log('funcion creada')
    const needed = [0]
    GetPrinterW(hOut[0], 2, null, 0)
    console.log('primera llamada ok')
    const raw = Buffer.alloc(8192)
    const ok2 = GetPrinterW(hOut[0], 2, raw, 8192)
    console.log('segunda llamada:', ok2, 'primeros bytes:', raw.slice(0, 8).toString('hex'))
    app.exit(0)
  })
  .catch((error) => {
    console.error('ERROR JS:', error)
    app.exit(1)
  })