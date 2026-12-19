/** Aclarar el layout de EnumPrintersW nivel 2 y leer las impresoras. */
const { app } = require('electron')
const koffi = require('koffi')

app
  .whenReady()
  .then(() => {
    const spool = koffi.load('winspool.drv')
    const PI2 = koffi.struct('PRINTER_INFO_2W', {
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
    console.log('sizeof PRINTER_INFO_2W:', koffi.sizeof(PI2))
    console.log('offsetof Attributes:', koffi.offsetof(PI2, 'Attributes'))
    console.log('offsetof pDriverName:', koffi.offsetof(PI2, 'pDriverName'))
    console.log('offsetof pPrinterName:', koffi.offsetof(PI2, 'pPrinterName'))

    const EnumPrintersW = spool.func(
      'int __stdcall EnumPrintersW(uint32_t Flags, const char16_t *Name, uint32_t Level, _Out_ uint8_t *pPrinterEnum, uint32_t cbBuf, _Out_ uint32_t *pcbNeeded, _Out_ uint32_t *pcReturned)'
    )
    const needed = [0]
    const returned = [0]
    EnumPrintersW(6, null, 2, null, 0, needed, returned)
    const buf = Buffer.alloc(needed[0])
    EnumPrintersW(6, null, 2, buf, needed[0], needed, returned)
    const count = returned[0]
    const tamStruct = koffi.sizeof(PI2)
    console.log('count:', count, 'cbNeeded:', needed[0], 'struct:', tamStruct, 'structs ocupan:', count * tamStruct)

    const base = koffi.address(buf)
    const leerTexto = (puntoEntrada) => {
      if (puntoEntrada + 8 > buf.length) return ''
      const puntero = buf.readBigUInt64LE(puntoEntrada)
      if (puntero === 0n) return ''
      const offset = Number(puntero - base)
      if (offset < 0 || offset >= buf.length) return ''
      let texto = ''
      try {
        texto = koffi.decode(buf.subarray(offset), 'char16_t *')
      } catch (error) {
        return `?${error.message}`
      }
      return texto
    }

    const impresoras = []
    for (let i = 0; i < count; i += 1) {
      const base2 = i * tamStruct
      impresoras.push({
        nombre: leerTexto(base2 + koffi.offsetof(PI2, 'pPrinterName')),
        driver: leerTexto(base2 + koffi.offsetof(PI2, 'pDriverName')),
        atributos: buf.readUInt32LE(base2 + koffi.offsetof(PI2, 'Attributes'))
      })
    }
    console.log(JSON.stringify(impresoras, null, 1))
    app.exit(impresoras.length > 0 && impresoras[0].nombre ? 0 : 1)
  })
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })