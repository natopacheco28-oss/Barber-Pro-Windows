/** Compara el mapa de grises TS con el de PIL (diagnóstico de paridad). */
const { app } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const OUT = path.resolve(__dirname, 'out')
const LOGO = path.resolve(__dirname, '..', '..', 'assets', 'logo.png')

app.whenReady().then(async () => {
  const { rasterDebug } = require('./raster.bundle.js')
  for (const [width, px] of [
    [32, 128],
    [48, 148]
  ]) {
    const result = rasterDebug(LOGO, px)
    const expected = fs.readFileSync(path.join(OUT, `gray_${width}.raw`))
    console.log(`width=${width} ts=${result.width}x${result.height} py=${expected.length} ts=${result.gray.length}`)
    const pad = result.width
    let diffs = 0
    const rows = []
    for (let i = 0; i < Math.min(expected.length, result.gray.length); i += 1) {
      if (expected[i] !== result.gray[i]) {
        diffs += 1
        if (rows.length < 10) {
          rows.push(
            `  (${i % pad},${Math.floor(i / pad)}) py=${expected[i]} ts=${result.gray[i]} delta=${result.gray[i] - expected[i]}`
          )
        }
      }
    }
    console.log(`  píxeles distintos: ${diffs} de ${expected.length}`)
    console.log(rows.join('\n'))
    fs.writeFileSync(path.join(OUT, `gray_${width}.ts.raw`), Buffer.from(result.gray))
  }
  app.exit(0)
})