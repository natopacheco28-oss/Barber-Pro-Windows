/** Vuelca el RGB tras el borrado (TS) para comparar con PIL. */
const { app } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

app
  .whenReady()
  .then(() => {
    const mod = require('./raster.bundle.js')
    const logo = path.resolve(__dirname, '..', '..', 'assets', 'logo.png')
    for (const [w, px] of [
      [32, 128],
      [48, 148]
    ]) {
      const result = mod.erasedDebug(logo, px)
      fs.writeFileSync(path.resolve(__dirname, 'out', `erased_${w}.ts.raw`), Buffer.from(result.rgb))
    }
    console.log('volcado ts ok')
    app.exit(0)
  })
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })