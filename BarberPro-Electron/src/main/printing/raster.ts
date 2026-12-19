/**
 * Logo rasterizado en blanco y negro para `GS v 0`.
 * Réplica de app/printing/escpos.py::raster_logo y _erase_edge_background.
 *
 * - Decodifica la imagen con nativeImage de Electron (PNG/JPG/BMP/WebP).
 * - La contiene en (logoPx, logoPx) manteniendo proporción (Lanczos, como PIL).
 * - Ancho múltiplo de 8, relleno blanco, centrado horizontal.
 * - Borra el fondo conectado al borde (igual que el algoritmo de PIL).
 * - Umbral: se imprime (bit 0) todo píxel con gris >= 200.
 */
import { nativeImage } from 'electron'

const GS = 0x1d

export interface RgbImage {
  width: number
  height: number
  /** RGB entrelazado (3 bytes por píxel). */
  rgb: Uint8Array
}

/** Redondeo "a la mitad hacia el par" de Python (round()). */
function pyRound(value: number): number {
  const floor = Math.floor(value)
  const diff = value - floor
  if (diff > 0.5) return floor + 1
  if (diff < 0.5) return floor
  return floor % 2 === 0 ? floor : floor + 1
}

// ---------------------------------------------------------------------------
// Decodificación
// ---------------------------------------------------------------------------

function decodeImage(imagePath: string): RgbImage {
  const image = nativeImage.createFromPath(imagePath)
  if (image.isEmpty()) {
    throw new Error(`No se pudo abrir la imagen: ${imagePath}`)
  }
  const size = image.getSize()
  const bitmap = image.getBitmap() as unknown as Buffer // BGRA
  const pixelCount = size.width * size.height
  if (bitmap.length < pixelCount * 4) {
    throw new Error('Imagen con datos inválidos.')
  }
  const rgb = new Uint8Array(pixelCount * 3)
  for (let i = 0; i < pixelCount; i += 1) {
    const b = bitmap[i * 4]
    const g = bitmap[i * 4 + 1]
    const r = bitmap[i * 4 + 2]
    const a = bitmap[i * 4 + 3]
    if (a === 255) {
      rgb[i * 3] = r
      rgb[i * 3 + 1] = g
      rgb[i * 3 + 2] = b
    } else {
      // Componer sobre blanco (como alpha_composite del original)
      const alpha = a / 255
      rgb[i * 3] = Math.round(r * alpha + 255 * (1 - alpha))
      rgb[i * 3 + 1] = Math.round(g * alpha + 255 * (1 - alpha))
      rgb[i * 3 + 2] = Math.round(b * alpha + 255 * (1 - alpha))
    }
  }
  return { width: size.width, height: size.height, rgb }
}

// ---------------------------------------------------------------------------
// Redimensión Lanczos (equivalente a ImageOps.contain(..., LANCZOS))
// ---------------------------------------------------------------------------

function lanczos(x: number): number {
  if (x === 0) return 1
  const ax = Math.abs(x)
  if (ax >= 3) return 0
  const piX = Math.PI * ax
  const piX3 = piX / 3
  return (Math.sin(piX) / piX) * (Math.sin(piX3) / piX3)
}

/** Pesos de una pasada de redimensión (estrato dimensionado al soporte). */
interface Weights {
  /** Pesos por fila de salida. */
  data: Float64Array
  /** Número de pesos válidos por fila. */
  counts: Int32Array
  /** Primer índice de origen por fila. */
  offsets: Int32Array
  stride: number
}

function buildWeights(inSize: number, outSize: number): Weights {
  const scale = inSize / outSize
  const support = scale > 1 ? 3 * scale : 3
  const stride = Math.max(4, Math.ceil(support * 2) + 4)
  const data = new Float64Array(outSize * stride)
  const counts = new Int32Array(outSize)
  const offsets = new Int32Array(outSize)
  for (let i = 0; i < outSize; i += 1) {
    const center = (i + 0.5) * scale
    const xmin = Math.max(0, Math.ceil(center - support - 0.5))
    const xmax = Math.min(inSize, Math.floor(center + support - 0.5) + 1)
    const base = i * stride
    let total = 0
    let count = 0
    for (let x = xmin; x < xmax; x += 1) {
      const w = lanczos((x + 0.5 - center) / scale)
      data[base + count] = w
      total += w
      count += 1
    }
    // Normalizar (PIL divide por la suma para no alterar el brillo)
    if (total !== 0) {
      for (let k = 0; k < count; k += 1) {
        data[base + k] /= total
      }
    }
    counts[i] = count
    offsets[i] = xmin
  }
  return { data, counts, offsets, stride }
}

/** Pasada horizontal: origen float → salida de 8 bits (redondeo como PIL). */
function resizeHorizontalToBytes(
  src: Float64Array,
  srcW: number,
  srcH: number,
  outW: number
): Uint8Array {
  const weights = buildWeights(srcW, outW)
  const out = new Uint8Array(outW * srcH * 3)
  for (let y = 0; y < srcH; y += 1) {
    for (let x = 0; x < outW; x += 1) {
      const base = x * weights.stride
      const count = weights.counts[x]
      const offset = weights.offsets[x]
      let r = 0
      let g = 0
      let b = 0
      for (let k = 0; k < count; k += 1) {
        const w = weights.data[base + k]
        if (w === 0) continue
        const sx = offset + k
        r += w * src[(y * srcW + sx) * 3]
        g += w * src[(y * srcW + sx) * 3 + 1]
        b += w * src[(y * srcW + sx) * 3 + 2]
      }
      const o = (y * outW + x) * 3
      out[o] = clampRound(r)
      out[o + 1] = clampRound(g)
      out[o + 2] = clampRound(b)
    }
  }
  return out
}

/** Pasada vertical: entrada de 8 bits → salida de 8 bits (redondeo como PIL). */
function resizeVerticalToBytes(
  src: Uint8Array,
  srcW: number,
  srcH: number,
  outH: number
): Uint8Array {
  const weights = buildWeights(srcH, outH)
  const out = new Uint8Array(srcW * outH * 3)
  const row = new Float64Array(srcW * 3)
  for (let y = 0; y < outH; y += 1) {
    row.fill(0)
    const base = y * weights.stride
    const count = weights.counts[y]
    const offset = weights.offsets[y]
    for (let k = 0; k < count; k += 1) {
      const w = weights.data[base + k]
      if (w === 0) continue
      const sy = offset + k
      for (let i = 0; i < srcW * 3; i += 1) {
        row[i] += w * src[sy * srcW * 3 + i]
      }
    }
    for (let i = 0; i < srcW * 3; i += 1) {
      out[y * srcW * 3 + i] = clampRound(row[i])
    }
  }
  return out
}

/** Contiene la imagen en (box, box) como ImageOps.contain(..., LANCZOS). */
export function containToBox(image: RgbImage, box: number): RgbImage {
  const ratio = image.width / image.height
  const boxRatio = 1
  let newW: number
  let newH: number
  if (ratio === boxRatio) {
    newW = box
    newH = box
  } else if (ratio > boxRatio) {
    newW = box
    newH = pyRound(box / ratio)
  } else {
    newW = pyRound(box * ratio)
    newH = box
  }
  if (newW <= 0) newW = 1
  if (newH <= 0) newH = 1

  // Origen en float para la pasada horizontal
  const src = new Float64Array(image.width * image.height * 3)
  for (let i = 0; i < src.length; i += 1) src[i] = image.rgb[i]

  // PIL redondea a 8 bits entre pasadas: se replica para coincidir byte a byte.
  const horizontal = resizeHorizontalToBytes(src, image.width, image.height, newW)
  const vertical = resizeVerticalToBytes(horizontal, newW, image.height, newH)

  return { width: newW, height: newH, rgb: vertical }
}

function clampRound(value: number): number {
  const rounded = Math.floor(value + 0.5)
  return rounded < 0 ? 0 : rounded > 255 ? 255 : rounded
}

// ---------------------------------------------------------------------------
// Borrado del fondo del borde (réplica de _erase_edge_background)
// ---------------------------------------------------------------------------

function eraseEdgeBackground(img: RgbImage): void {
  const { width, height, rgb } = img
  if (width < 3 || height < 3) return

  const border: number[][] = []
  for (let x = 0; x < width; x += 1) {
    border.push([rgb[x * 3], rgb[x * 3 + 1], rgb[x * 3 + 2]])
    const bottom = (height - 1) * width + x
    border.push([rgb[bottom * 3], rgb[bottom * 3 + 1], rgb[bottom * 3 + 2]])
  }
  for (let y = 0; y < height; y += 1) {
    const left = y * width
    const right = y * width + width - 1
    border.push([rgb[left * 3], rgb[left * 3 + 1], rgb[left * 3 + 2]])
    border.push([rgb[right * 3], rgb[right * 3 + 1], rgb[right * 3 + 2]])
  }

  const erased = new Uint8Array(width * height)

  const flood = (bg: number[], seeds: Array<[number, number]>): number => {
    const queue: Array<[number, number]> = []
    for (const [x, y] of seeds) {
      const i = y * width + x
      if (!erased[i]) {
        erased[i] = 1
        queue.push([x, y])
      }
    }
    let count = 0
    while (queue.length) {
      const [x, y] = queue.shift() as [number, number]
      count += 1
      const idx = (y * width + x) * 3
      rgb[idx] = 255
      rgb[idx + 1] = 255
      rgb[idx + 2] = 255
      const neighbors: Array<[number, number]> = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1]
      ]
      for (const [nx, ny] of neighbors) {
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
        const i = ny * width + nx
        if (erased[i]) continue
        const p = i * 3
        const distance =
          (rgb[p] - bg[0]) ** 2 + (rgb[p + 1] - bg[1]) ** 2 + (rgb[p + 2] - bg[2]) ** 2
        if (distance < 70 * 70) {
          erased[i] = 1
          queue.push([nx, ny])
        }
      }
    }
    return count
  }

  const median = (values: number[][]): number[] => {
    const channels: number[][] = [[], [], []]
    for (const pixel of values) {
      channels[0].push(pixel[0])
      channels[1].push(pixel[1])
      channels[2].push(pixel[2])
    }
    return channels.map((channel) => {
      const sorted = [...channel].sort((a, b) => a - b)
      const middle = Math.floor(sorted.length / 2)
      if (sorted.length === 0) return 0
      if (sorted.length % 2 === 1) return sorted[middle]
      return Math.floor((sorted[middle - 1] + sorted[middle]) / 2)
    })
  }

  const pixelAt = (x: number, y: number): number[] => {
    const i = (y * width + x) * 3
    return [rgb[i], rgb[i + 1], rgb[i + 2]]
  }

  // Pasada 1: fondo del borde de la imagen.
  const bg = median(border)
  const seeds: Array<[number, number]> = []
  for (let x = 0; x < width; x += 1) {
    seeds.push([x, 0])
    seeds.push([x, height - 1])
  }
  for (let y = 0; y < height; y += 1) {
    seeds.push([0, y])
    seeds.push([width - 1, y])
  }
  const filteredSeeds = seeds.filter(([x, y]) => {
    const p = pixelAt(x, y)
    return (p[0] - bg[0]) ** 2 + (p[1] - bg[1]) ** 2 + (p[2] - bg[2]) ** 2 < 70 * 70
  })
  flood(bg, filteredSeeds)

  // Pasadas siguientes: el cuadro interior toca la zona borrada.
  for (let pass = 0; pass < 6; pass += 1) {
    const frontier: Array<[number, number]> = []
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (erased[y * width + x]) continue
        const p = pixelAt(x, y)
        // Nunca borrar el dibujo plateado del centro (tono claro).
        if (0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2] > 90) continue
        const neighbors: Array<[number, number]> = [
          [x - 1, y],
          [x + 1, y],
          [x, y - 1],
          [x, y + 1]
        ]
        for (const [nx, ny] of neighbors) {
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
          if (erased[ny * width + nx]) {
            frontier.push([x, y])
            break
          }
        }
      }
    }
    if (frontier.length === 0) break
    const bg2 = median(frontier.map(([x, y]) => pixelAt(x, y)))
    const seeds2 = frontier.filter(([x, y]) => {
      const p = pixelAt(x, y)
      return (p[0] - bg2[0]) ** 2 + (p[1] - bg2[1]) ** 2 + (p[2] - bg2[2]) ** 2 < 70 * 70
    })
    if (flood(bg2, seeds2) === 0) break
  }
}

// ---------------------------------------------------------------------------
// Conversión a ráster GS v 0
// ---------------------------------------------------------------------------

/** Gris según la conversión L24 de PIL (r*299 + g*587 + b*114 sobre 1000). */
function toGray(img: RgbImage): Uint8Array {
  const gray = new Uint8Array(img.width * img.height)
  for (let i = 0; i < gray.length; i += 1) {
    const r = img.rgb[i * 3]
    const g = img.rgb[i * 3 + 1]
    const b = img.rgb[i * 3 + 2]
    gray[i] = (r * 19595 + g * 38470 + b * 7471 + 0x8000) >> 16
  }
  return gray
}

/** Diagnóstico: mapa de grises final (para verificar paridad con PIL). */
export function rasterDebug(
  imagePath: string,
  logoPx: number
): { width: number; height: number; gray: Uint8Array } {
  const decoded = decodeImage(imagePath)
  const contained = containToBox(decoded, logoPx)
  const paddedWidth = Math.ceil(contained.width / 8) * 8
  const canvas: RgbImage = {
    width: paddedWidth,
    height: contained.height,
    rgb: new Uint8Array(paddedWidth * contained.height * 3).fill(255)
  }
  const offsetX = Math.floor((paddedWidth - contained.width) / 2)
  for (let y = 0; y < contained.height; y += 1) {
    for (let x = 0; x < contained.width; x += 1) {
      const src = (y * contained.width + x) * 3
      const dst = (y * paddedWidth + offsetX + x) * 3
      canvas.rgb[dst] = contained.rgb[src]
      canvas.rgb[dst + 1] = contained.rgb[src + 1]
      canvas.rgb[dst + 2] = contained.rgb[src + 2]
    }
  }
  eraseEdgeBackground(canvas)
  return { width: paddedWidth, height: contained.height, gray: toGray(canvas) }
}

/** Diagnóstico: imagen contenida (decode + contain), sin borrar fondo. */
export function containDebug(
  imagePath: string,
  logoPx: number
): RgbImage {
  return containToBox(decodeImage(imagePath), logoPx)
}

/** Diagnóstico: RGB tras el borrado de fondo (para comparar con PIL). */
export function erasedDebug(imagePath: string, logoPx: number): RgbImage {
  const decoded = decodeImage(imagePath)
  const contained = containToBox(decoded, logoPx)
  const paddedWidth = Math.ceil(contained.width / 8) * 8
  const canvas: RgbImage = {
    width: paddedWidth,
    height: contained.height,
    rgb: new Uint8Array(paddedWidth * contained.height * 3).fill(255)
  }
  const offsetX = Math.floor((paddedWidth - contained.width) / 2)
  for (let y = 0; y < contained.height; y += 1) {
    for (let x = 0; x < contained.width; x += 1) {
      const src = (y * contained.width + x) * 3
      const dst = (y * paddedWidth + offsetX + x) * 3
      canvas.rgb[dst] = contained.rgb[src]
      canvas.rgb[dst + 1] = contained.rgb[src + 1]
      canvas.rgb[dst + 2] = contained.rgb[src + 2]
    }
  }
  eraseEdgeBackground(canvas)
  return { width: canvas.width, height: canvas.height, rgb: canvas.rgb }
}

/** Diagnóstico: lienzo padded SIN borrar (para comparar con PIL). */
export function canvasDebug(imagePath: string, logoPx: number): RgbImage {
  const decoded = decodeImage(imagePath)
  const contained = containToBox(decoded, logoPx)
  const paddedWidth = Math.ceil(contained.width / 8) * 8
  const canvas: RgbImage = {
    width: paddedWidth,
    height: contained.height,
    rgb: new Uint8Array(paddedWidth * contained.height * 3).fill(255)
  }
  const offsetX = Math.floor((paddedWidth - contained.width) / 2)
  for (let y = 0; y < contained.height; y += 1) {
    for (let x = 0; x < contained.width; x += 1) {
      const src = (y * contained.width + x) * 3
      const dst = (y * paddedWidth + offsetX + x) * 3
      canvas.rgb[dst] = contained.rgb[src]
      canvas.rgb[dst + 1] = contained.rgb[src + 1]
      canvas.rgb[dst + 2] = contained.rgb[src + 2]
    }
  }
  return canvas
}

/** Convierte el logo a un bitmap 1-bit (GS v 0) con ancho múltiplo de 8. */
export function rasterLogo(imagePath: string, logoPx: number): Uint8Array {
  const decoded = decodeImage(imagePath)
  const contained = containToBox(decoded, logoPx)

  // Ancho múltiplo de 8 para empaquetar bytes limpio (relleno blanco)
  const paddedWidth = Math.ceil(contained.width / 8) * 8
  const canvas: RgbImage = {
    width: paddedWidth,
    height: contained.height,
    rgb: new Uint8Array(paddedWidth * contained.height * 3).fill(255)
  }
  const offsetX = Math.floor((paddedWidth - contained.width) / 2)
  for (let y = 0; y < contained.height; y += 1) {
    for (let x = 0; x < contained.width; x += 1) {
      const src = (y * contained.width + x) * 3
      const dst = (y * paddedWidth + offsetX + x) * 3
      canvas.rgb[dst] = contained.rgb[src]
      canvas.rgb[dst + 1] = contained.rgb[src + 1]
      canvas.rgb[dst + 2] = contained.rgb[src + 2]
    }
  }

  eraseEdgeBackground(canvas)

  const gray = toGray(canvas)
  const height = canvas.height
  const rowBytes = paddedWidth / 8
  const packed = new Uint8Array(rowBytes * height)
  for (let y = 0; y < height; y += 1) {
    for (let byteIndex = 0; byteIndex < rowBytes; byteIndex += 1) {
      let byte = 0
      for (let bit = 0; bit < 8; bit += 1) {
        const x = byteIndex * 8 + bit
        const value = gray[y * paddedWidth + x]
        // bit 1 = blanco (no se imprime) cuando gris < 200
        byte = (byte << 1) | (value < 200 ? 1 : 0)
      }
      packed[y * rowBytes + byteIndex] = byte
    }
  }

  // GS v 0: xL/xH = bytes por fila (puntos/8), yL/yH = filas en puntos.
  const header = new Uint8Array(8)
  header[0] = GS
  header[1] = 0x76
  header[2] = 0x30
  header[3] = 0x00
  header[4] = rowBytes & 0xff
  header[5] = (rowBytes >> 8) & 0xff
  header[6] = height & 0xff
  header[7] = (height >> 8) & 0xff

  const result = new Uint8Array(8 + packed.length)
  result.set(header, 0)
  result.set(packed, 8)
  return result
}