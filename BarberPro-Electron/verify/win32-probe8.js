/** Probar EnumPrintersW nivel 4 (simple) y si powershell muestra ventana. */
const { app } = require('electron')
const koffi = require('koffi')
const { spawnSync } = require('child_process')

app
  .whenReady()
  .then(() => {
    const spool = koffi.load('winspool.drv')
    const EnumPrintersW = spool.func(
      'int __stdcall EnumPrintersW(uint32_t Flags, const char16_t *Name, uint32_t Level, _Out_ uint8_t *pPrinterEnum, uint32_t cbBuf, _Out_ uint32_t *pcbNeeded, _Out_ uint32_t *pcReturned)'
    )
    const nivel = Number(process.argv[1] || 4)
    const needed = [0]
    const returned = [0]
    EnumPrintersW(6, null, nivel, null, 0, needed, returned)
    const buf = Buffer.alloc(needed[0])
    EnumPrintersW(6, null, nivel, buf, needed[0], needed, returned)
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

    const stride = nivel === 4 ? 24 : 40
    const impresoras = []
    for (let i = 0; i < count; i += 1) {
      const base2 = i * stride
      impresoras.push({
        nombre: leerTexto(base2),
        servidor: leerTexto(base2 + 8),
        descripcion: stride === 40 ? leerTexto(base2 + 16) : undefined,
        atributos:
          stride === 40
            ? buf.readUInt32LE(base2 + 32)
            : buf.readUInt32LE(base2 + 16)
      })
    }
    console.log('nivel', nivel, 'count', count, 'bytes', needed[0])
    console.log(JSON.stringify(impresoras, null, 1))

    // ¿Muestra ventana powershell con windowsHide?
    const inicio = Date.now()
    spawnSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', 'Get-CimInstance Win32_Printer | Select -First 1 Name'],
      { encoding: 'utf-8', windowsHide: true, timeout: 20000 }
    )
    console.log('powershell (windowsHide) tardo', Date.now() - inicio, 'ms')
    app.exit(0)
  })
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })