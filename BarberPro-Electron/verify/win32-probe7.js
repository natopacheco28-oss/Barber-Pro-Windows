/** Lectura manual del buffer (UTF-16 hasta NUL) para listar impresoras. */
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

    const impresoras = []
    for (let i = 0; i < count; i += 1) {
      const base2 = i * 136
      impresoras.push({
        nombre: leerTexto(base2),
        servidor: leerTexto(base2 + 8),
        compartido: leerTexto(base2 + 16),
        puerto: leerTexto(base2 + 24),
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