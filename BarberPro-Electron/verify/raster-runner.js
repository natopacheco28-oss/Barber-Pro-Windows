/**
 * Ejecuta el rasterizado del logo dentro de Electron y compara byte a byte
 * con la referencia generada por el código Python (verify/out/raster_logo_*.bin).
 * Escribe el resultado en verify/out/raster-check.json.
 *
 * Uso: electron verify/raster-runner.js
 */
const { app } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const OUT = path.resolve(__dirname, 'out')
const LOGO = path.resolve(__dirname, '..', '..', 'assets', 'logo.png')
const REPORT = path.join(OUT, 'raster-check.json')

function finish(results) {
  fs.writeFileSync(REPORT, JSON.stringify(results, null, 2))
  console.log(JSON.stringify(results))
  app.exit(results.every((result) => result.equal) ? 0 : 1)
}

app.whenReady()
  .then(async () => {
    const mod = require('./raster.bundle.js')
    const rasterLogo = mod.rasterLogo
    const results = []
    for (const [width, px] of [
      [32, 128],
      [48, 148]
    ]) {
      const actual = Buffer.from(rasterLogo(LOGO, px))
      const expected = fs.readFileSync(path.join(OUT, `raster_logo_${width}.bin`))
      const equal = actual.equals(expected)
      const detail = []
      if (!equal) {
        for (let i = 0; i < Math.max(expected.length, actual.length) && detail.length < 8; i += 1) {
          if (expected[i] !== actual[i]) {
            detail.push(
              `@${i} (fila ${Math.floor(i / 19)}, col ${i % 19}): py=0x${(expected[i] ?? 0).toString(16)} ts=0x${(actual[i] ?? 0).toString(16)}`
            )
          }
        }
      }
      results.push({ width, py: expected.length, ts: actual.length, equal, detail })
      fs.writeFileSync(path.join(OUT, `raster_logo_${width}.ts.bin`), actual)
    }
    finish(results)
  })
  .catch((error) => {
    fs.writeFileSync(REPORT, JSON.stringify({ error: String(error && error.stack) }))
    console.error(error)
    app.exit(1)
  })