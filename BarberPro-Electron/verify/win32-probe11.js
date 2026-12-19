/** Aislar: GetPrinterW con buffer directo (sin consulta de tamaño). */
const { app } = require('electron')
const koffi = require('koffi')

app
  .whenReady()
  .then(() => {
    const spool = koffi.load('winspool.drv')
    const OpenPrinterW = spool.func(
      'int __stdcall OpenPrinterW(const char16_t *pPrinterName, _Out_ void **phPrinter, void *pDefault)'
    )
    const GetPrinterW = spool.func(
      'int __stdcall GetPrinterW(void *hPrinter, uint32_t Level, _Out_ uint8_t *pPrinter, uint32_t cbBuf)'
    )
    const ClosePrinter = spool.func('int __stdcall ClosePrinter(void *hPrinter)')
    const hOut = [null]
    if (!OpenPrinterW('POS-58 (copy 1)', hOut, null) || !hOut[0]) {
      console.log('no se pudo abrir')
      app.exit(1)
      return
    }
    const handle = hOut[0]
    const raw = Buffer.alloc(8192)
    const ok = GetPrinterW(handle, 2, raw, 8192)
    console.log('GetPrinterW:', ok, 'bytes usados (primeros 64):', raw.slice(0, 64).toString('hex'))
    // pDevMode debería estar en offset 56 (8 bytes)
    const pDevMode = raw.readBigUInt64LE(56)
    console.log('pDevMode (offset 56):', '0x' + pDevMode.toString(16))
    // El nombre de la impresora debería ser un puntero en offset 0 → apuntar al buffer
    const base = koffi.address(raw)
    const pName = raw.readBigUInt64LE(0)
    console.log('pPrinterName ptr:', '0x' + pName.toString(16), 'offset:', Number(pName - base))
    if (pName !== 0n) {
      const off = Number(pName - base)
      let texto = ''
      for (let i = off; i + 1 < raw.length; i += 2) {
        const code = raw.readUInt16LE(i)
        if (code === 0) break
        texto += String.fromCharCode(code)
      }
      console.log('nombre leído:', texto)
    }
    ClosePrinter(handle)
    app.exit(0)
  })
  .catch((error) => {
    console.error('ERROR JS:', error)
    app.exit(1)
  })