/** Ver si koffi.address(buf) es la dirección de los datos. */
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
    console.log('count', count, 'bytes', needed[0], 'base', base.toString(16))
    for (let i = 0; i < count; i += 1) {
      for (const campo of [0, 8, 16, 24, 32, 40, 48, 56]) {
        const puntero = buf.readBigUInt64LE(i * 136 + campo)
        const offset = Number(puntero - base)
        console.log(
          `  impresora ${i} campo ${campo}: ptr=${puntero === 0n ? 'null' : '0x' + puntero.toString(16)} offset=${offset}`
        )
      }
      console.log('  atributos:', buf.readUInt32LE(i * 136 + 104))
    }
    // ¿El final del buffer contiene texto UTF-16?
    const cola = buf.slice(count * 136).toString('utf16le').replace(/[^\x20-\x7e]/g, '.')
    console.log('  texto al final del buffer:', cola.slice(0, 120))
    app.exit(0)
  })
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })