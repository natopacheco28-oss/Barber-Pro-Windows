/**
 * Copia los recursos necesarios al build (logo del renderizador).
 * Uso: node scripts/copy-assets.js
 */
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const copies = [
  [path.join(root, 'resources', 'logo.png'), path.join(root, 'out', 'renderer', 'assets', 'logo.png')],
  [path.join(root, 'resources', 'icon.ico'), path.join(root, 'out', 'renderer', 'assets', 'icon.ico')]
]

for (const [from, to] of copies) {
  if (!fs.existsSync(from)) {
    console.warn(`(copy-assets) no existe ${from}`)
    continue
  }
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.copyFileSync(from, to)
  console.log(`(copy-assets) ${path.basename(to)} copiado`)
}