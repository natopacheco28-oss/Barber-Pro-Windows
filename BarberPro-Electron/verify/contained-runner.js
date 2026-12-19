/** Vuelca la imagen contenida (decode + contain) que produce TS. */
const { app } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const OUT = path.resolve(__dirname, 'out')
const LOGO = path.resolve(__dirname, '..', '..', 'assets', 'logo.png')

app.whenReady()
  .then(async () => {
    const mod = require('./raster.bundle.js')
    for (const [width, px] of [
      [32, 128],
      [48, 148]
    ]) {
      const result = mod.containDebug(LOGO, px)
      fs.writeFileSync(
        path.join(OUT, `contained_${width}.ts.raw`),
        Buffer.from(result.rgb)
      )
      fs.writeFileSync(
        path.join(OUT, `contained_${width}.ts.json`),
        JSON.stringify({ width: result.width, height: result.height })
      )
    }
    console.log('ok')
    app.exit(0)
  })
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })