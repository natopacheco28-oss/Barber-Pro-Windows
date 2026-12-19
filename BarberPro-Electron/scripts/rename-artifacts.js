/**
 * Renombra los artefactos de electron-builder al formato comercial:
 *   Barber Pro V<versión>-Setup.exe      (instalador)
 *   Barber Pro V<versión>-Windows.zip    (portable)
 * Uso: node scripts/rename-artifacts.js
 */
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const dist = path.join(root, 'dist')
const version = require(path.join(root, 'package.json')).version

if (!fs.existsSync(dist)) {
  console.error('(rename) no existe la carpeta dist/')
  process.exit(1)
}

const renombres = [
  [`Barber Pro V${version}-x64.exe`, `Barber Pro V${version}-Setup.exe`],
  [`Barber Pro Setup ${version}.exe`, `Barber Pro V${version}-Setup.exe`],
  [`Barber Pro V${version}-x64.zip`, `Barber Pro V${version}-Windows.zip`],
  [`Barber Pro-${version}-x64.zip`, `Barber Pro V${version}-Windows.zip`]
]

let cambiados = 0
for (const [desde, hasta] of renombres) {
  const origen = path.join(dist, desde)
  const destino = path.join(dist, hasta)
  if (fs.existsSync(origen) && !fs.existsSync(destino)) {
    fs.renameSync(origen, destino)
    console.log(`(rename) ${desde} → ${hasta}`)
    cambiados += 1
  }
}

console.log('(rename) artefactos finales:')
for (const entry of fs.readdirSync(dist)) {
  const full = path.join(dist, entry)
  if (fs.statSync(full).isFile()) {
    console.log(`  ${entry} (${(fs.statSync(full).size / 1024 / 1024).toFixed(1)} MB)`)
  }
}