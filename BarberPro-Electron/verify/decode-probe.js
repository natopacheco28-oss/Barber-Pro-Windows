/** Diagnóstico 2: distribución de alfa y canales. */
const { app, nativeImage } = require('electron')
const path = require('node:path')

const LOGO = path.resolve(__dirname, '..', '..', 'assets', 'logo.png')

app.whenReady()
  .then(() => {
    const image = nativeImage.createFromPath(LOGO)
    const bitmap = image.getBitmap()
    const pixels = bitmap.length / 4
    const alfa = new Map()
    let noCero = 0
    const ejemplos = []
    for (let i = 0; i < pixels; i += 1) {
      const a = bitmap[i * 4 + 3]
      alfa.set(a, (alfa.get(a) || 0) + 1)
      if (a > 0 && ejemplos.length < 8) {
        ejemplos.push(
          `(${i % 512},${Math.floor(i / 512)}) rgba=${bitmap[i * 4]},${bitmap[i * 4 + 1]},${bitmap[i * 4 + 2]},${a}`
        )
      }
      if (a > 0) noCero += 1
    }
    console.log('píxeles con alfa>0:', noCero, 'de', pixels)
    console.log('valores de alfa distintos (primeros 10):', [...alfa.entries()].slice(0, 10).map(([k, v]) => `${k}:${v}`).join(' '))
    console.log('ejemplos con alfa:', ejemplos.join(' | '))
    app.exit(0)
  })
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })