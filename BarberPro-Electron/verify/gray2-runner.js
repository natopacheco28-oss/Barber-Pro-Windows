/** Aísla: gris TS SIN borrar vs gris PIL de la imagen contenida. */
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
      const contained = mod.containDebug(LOGO, px)
      fs.writeFileSync(
        path.join(OUT, `contained_${width}.recheck.raw`),
        Buffer.from(contained.rgb)
      )
    }
    console.log('ok')
    app.exit(0)
  })
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })