/**
 * Tabla de codificación CP437 (equivalente a `line.encode("cp437")` de Python).
 * Las impresoras térmicas interpretan estos bytes con acentos y ñ nativos.
 * Los caracteres fuera de la tabla se reemplazan por '?' (errors="replace").
 */

const CP437_HIGH: string[] = [
  // 0x80 – 0x8F
  'Ç', 'ü', 'é', 'â', 'ä', 'à', 'å', 'ç', 'ê', 'ë', 'è', 'ï', 'î', 'ì', 'Ä', 'Å',
  // 0x90 – 0x9F
  'É', 'æ', 'Æ', 'ô', 'ö', 'ò', 'û', 'ù', 'ÿ', 'Ö', 'Ü', '¢', '£', '¥', '₧', 'ƒ',
  // 0xA0 – 0xAF
  'á', 'í', 'ó', 'ú', 'ñ', 'Ñ', 'ª', 'º', '¿', '⌐', '¬', '½', '¼', '¡', '«', '»',
  // 0xB0 – 0xBF
  '░', '▒', '▓', '│', '┤', '╡', '╢', '╖', '╕', '╣', '║', '╗', '╝', '╜', '╛', '┐',
  // 0xC0 – 0xCF
  '└', '┴', '┬', '├', '─', '┼', '╞', '╟', '╚', '╔', '╩', '╦', '╠', '╬', '╧', '╨',
  // 0xD0 – 0xDF
  '╤', '╥', '╙', '╘', '╒', '╓', '╫', '┃', '┛', '┗', '┓', '┏', '┳', '┫', '┻', '┣',
  // 0xE0 – 0xEF
  '▄', '▀', 'Γ', 'π', 'Σ', 'σ', 'µ', 'τ', 'Φ', 'Θ', 'Ω', 'δ', '∞', 'φ', 'ε', '∩',
  // 0xF0 – 0xFF
  '≡', '±', '≥', '≤', '⌠', '⌡', '÷', '≈', '°', '∙', '·', '√', 'ⁿ', '²', '■', '\u00a0'
]

const CHAR_TO_BYTE = new Map<string, number>()
for (let code = 0x20; code <= 0x7e; code += 1) {
  CHAR_TO_BYTE.set(String.fromCharCode(code), code)
}
CHAR_TO_BYTE.set('\u2302', 0x7f) // ⌂ (casa)
CP437_HIGH.forEach((char, index) => {
  CHAR_TO_BYTE.set(char, 0x80 + index)
})

/** Codifica una cadena en CP437 (los no representables → '?'). */
export function encodeCp437(text: string): Uint8Array {
  const bytes: number[] = []
  for (const char of text) {
    if (char === '\n' || char === '\r') {
      bytes.push(0x0a)
      continue
    }
    const byte = CHAR_TO_BYTE.get(char)
    if (byte !== undefined) {
      bytes.push(byte)
    } else {
      bytes.push(0x3f) // '?'
    }
  }
  return new Uint8Array(bytes)
}

export const TEXT_ENCODING = 'cp437'