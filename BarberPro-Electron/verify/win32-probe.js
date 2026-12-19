/** Prueba las llamadas nativas (registro + impresoras). */
const { app } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

app
  .whenReady()
  .then(async () => {
    const { readMachineGuid, enumPrintersNative } = require('./win32.bundle.js')
    const guid = readMachineGuid()
    const printers = enumPrintersNative()
    const salida = {
      machineGuid: guid,
      machineGuidLargo: guid.length,
      impresoras: printers
    }
    fs.writeFileSync(path.resolve(__dirname, 'out', 'win32-probe.json'), JSON.stringify(salida, null, 2))
    console.log(JSON.stringify(salida))
    app.exit(guid.length === 32 && printers.length > 0 ? 0 : 1)
  })
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })