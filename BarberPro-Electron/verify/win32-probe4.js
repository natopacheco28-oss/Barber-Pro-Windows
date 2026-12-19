/** Decodificar las impresoras leyendo el buffer manualmente con koffi.address. */
const { app } = require('electron')
const koffi = require('koffi')

app
  .whenReady()
  .then(() => {
    const spool = koffi.load('winspool.drv')
    const EnumPrintersW = spool.func(
      'int __stdcall EnumPrintersW(uint32_t Flags, const char16_t *Name, uint32_t Level, _Out_ uint8_t *pPrinterEnum, uint32_t cbBuf, _Out_ uint32_t *pcbNeeded, _Out_ uint32_t *pcReturned)'
    )
    const needed = [0]
    const returned = [0]
    EnumPrintersW(6, null, 2, null, 0, needed, returned)
    const buf = Buffer.alloc(needed[0])
    EnumPrintersW(6, null, 2, buf, needed[0], needed, returned)
    const count = returned[0]
    const stride = needed[0] / count
    const base = koffi.address(buf)
    console.log('base:', base.toString(16), 'count:', count, 'stride:', stride)

    const leerTexto = (puntoEntrada) => {
      const puntero = buf.readBigUInt64LE(puntoEntrada)
      if (puntero === 0n) return ''
      const offset = Number(puntero - base)
      if (offset < 0 || offset >= buf.length) return ''
      return koffi.decode(buf.subarray(offset), 'char16_t *')
    }

    const impresoras = []
    for (let i = 0; i < count; i += 1) {
      const base2 = i * stride
      impresoras.push({
        nombre: leerTexto(base2),
        driver: leerTexto(base2 + 32),
        atributos: buf.readUInt32LE(base2 + 104)
      })
    }
    console.log(JSON.stringify(impresoras, null, 1))
    app.exit(impresoras.length > 0 && impresoras[0].nombre ? 0 : 1)
  })
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })