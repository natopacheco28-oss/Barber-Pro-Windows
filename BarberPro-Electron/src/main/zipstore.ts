/**
 * ZIP mínimo (método «store», sin compresión) para las copias de seguridad
 * completas de Barber Pro.
 *
 * Se implementa aquí, sin dependencias externas ni procesos hijo (no queremos
 * consolas de PowerShell ni cargar librerías de terceros): basta con poder
 * empaquetar la base de datos, la configuración, las credenciales y las
 * imágenes del negocio, y volver a leerlas al restaurar.
 */
import fs from 'node:fs'
import path from 'node:path'

/** Tabla CRC-32 (polinomio reflejado 0xEDB88320). */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

export function crc32(data: Buffer): number {
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i += 1) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

export interface ZipEntry {
  name: string
  data: Buffer
}

/** Fecha/hora en formato MS-DOS (2 segundos de resolución). */
function dosDateTime(date: Date): { time: number; date: number } {
  const time =
    (date.getHours() << 11) | (date.getMinutes() << 5) | (Math.floor(date.getSeconds() / 2) & 0x1f)
  const dayOfMonth = date.getDate() & 0x1f
  const monthFromJan = (date.getMonth() + 1) & 0x0f
  const yearFrom1980 = Math.max(0, date.getFullYear() - 1980) & 0x7f
  const packedDate = (yearFrom1980 << 9) | (monthFromJan << 5) | dayOfMonth
  return { time, date: packedDate }
}

/** Escribe un ZIP con las entradas dadas (sin compresión). */
export function createZip(entries: ZipEntry[], modified = new Date()): Buffer {
  const stamp = dosDateTime(modified)
  const local: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0

  for (const entry of entries) {
    const nameBytes = Buffer.from(entry.name, 'utf8')
    const checksum = crc32(entry.data)

    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(0x04034b50, 0) // firma
    localHeader.writeUInt16LE(20, 4) // versión necesaria
    localHeader.writeUInt16LE(0, 6) // banderas
    localHeader.writeUInt16LE(0, 8) // método: store
    localHeader.writeUInt16LE(stamp.time, 10)
    localHeader.writeUInt16LE(stamp.date, 12)
    localHeader.writeUInt32LE(checksum, 14)
    localHeader.writeUInt32LE(entry.data.length, 18)
    localHeader.writeUInt32LE(entry.data.length, 22)
    localHeader.writeUInt16LE(nameBytes.length, 26)
    localHeader.writeUInt16LE(0, 28) // sin campos extra
    local.push(localHeader, nameBytes, entry.data)

    const centralHeader = Buffer.alloc(46)
    centralHeader.writeUInt32LE(0x02014b50, 0)
    centralHeader.writeUInt16LE(20, 4) // versión que crea
    centralHeader.writeUInt16LE(20, 6) // versión necesaria
    centralHeader.writeUInt16LE(0, 8)
    centralHeader.writeUInt16LE(0, 10) // método: store
    centralHeader.writeUInt16LE(stamp.time, 12)
    centralHeader.writeUInt16LE(stamp.date, 14)
    centralHeader.writeUInt32LE(checksum, 16)
    centralHeader.writeUInt32LE(entry.data.length, 20)
    centralHeader.writeUInt32LE(entry.data.length, 24)
    centralHeader.writeUInt16LE(nameBytes.length, 28)
    centralHeader.writeUInt16LE(0, 30) // extra
    centralHeader.writeUInt16LE(0, 32) // comentario
    centralHeader.writeUInt16LE(0, 34) // número de disco
    centralHeader.writeUInt16LE(0, 36) // atributos internos
    centralHeader.writeUInt32LE(0, 38) // atributos externos
    centralHeader.writeUInt32LE(offset, 42) // offset del local header
    central.push(centralHeader, nameBytes)

    offset += localHeader.length + nameBytes.length + entry.data.length
  }

  const centralBuffer = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(0, 4) // número de disco
  end.writeUInt16LE(0, 6) // disco donde empieza
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralBuffer.length, 12)
  end.writeUInt32LE(offset, 16)
  end.writeUInt16LE(0, 20) // longitud del comentario

  return Buffer.concat([...local, centralBuffer, end])
}

/** Lee un ZIP «store» y devuelve sus entradas (nombre → contenido). */
export function readZip(buffer: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>()
  const end = buffer.length - 22
  if (end < 0) throw new Error('El archivo no es un ZIP válido.')
  // Comentario opcional al final: buscamos la firma hacia atrás.
  let endOffset = end
  while (endOffset >= 0 && buffer.readUInt32LE(endOffset) !== 0x06054b50) endOffset -= 1
  if (endOffset < 0) throw new Error('El archivo no es un ZIP válido.')

  const count = buffer.readUInt16LE(endOffset + 10)
  let pointer = buffer.readUInt32LE(endOffset + 16)

  for (let index = 0; index < count; index += 1) {
    if (buffer.readUInt32LE(pointer) !== 0x02014b50) {
      throw new Error('Copia de seguridad dañada (directorio central ilegible).')
    }
    const nameLength = buffer.readUInt16LE(pointer + 28)
    const extraLength = buffer.readUInt16LE(pointer + 30)
    const commentLength = buffer.readUInt16LE(pointer + 32)
    const localOffset = buffer.readUInt32LE(pointer + 42)
    const name = buffer.toString('utf8', pointer + 46, pointer + 46 + nameLength)
    if (buffer.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error('Copia de seguridad dañada (registro ilegible).')
    }
    const dataLength = buffer.readUInt32LE(localOffset + 18)
    const localNameLength = buffer.readUInt16LE(localOffset + 26)
    const localExtraLength = buffer.readUInt16LE(localOffset + 28)
    const start = localOffset + 30 + localNameLength + localExtraLength
    if (start + dataLength > buffer.length) {
      throw new Error('Copia de seguridad dañada (datos incompletos).')
    }
    entries.set(name, buffer.subarray(start, start + dataLength))
    pointer += 46 + nameLength + extraLength + commentLength
  }
  return entries
}

/** Nombres de archivo dentro de un directorio (recursivo). */
export function listFiles(root: string): string[] {
  const result: string[] = []
  const walk = (dir: string, prefix: string): void => {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      if (item.isDirectory()) walk(path.join(dir, item.name), `${prefix}${item.name}/`)
      else result.push(`${prefix}${item.name}`)
    }
  }
  if (!fs.existsSync(root)) return result
  walk(root, '')
  return result
}