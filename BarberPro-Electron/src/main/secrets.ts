/**
 * Secretos iniciales de Barber Pro.
 *
 * NO se guardan escritos en claro: se almacenan ofuscados y sólo se reconstruyen
 * al usarlos. La clave maestra sólo la conoce el programador; jamás se muestra
 * en la interfaz ni se escribe en registros, mensajes o documentación.
 *
 * Este módulo vive SÓLO en el proceso principal (nunca se expone al
 * renderizador), de modo que la interfaz no puede leerla.
 */

/** Ofusca/desofusca invirtiendo el orden y desplazando cada carácter. */
function obfuscate(text: string): string {
  const shifted = [...text]
    .reverse()
    .map((char) => String.fromCharCode(char.charCodeAt(0) ^ 0x33))
    .join('')
  return Buffer.from(shifted, 'utf16le').toString('base64')
}

function reveal(encoded: string): string {
  const shifted = Buffer.from(encoded, 'base64').toString('utf16le')
  return [...shifted]
    .map((char) => String.fromCharCode(char.charCodeAt(0) ^ 0x33))
    .reverse()
    .join('')
}

/** Reconstruye un texto desde sus códigos de carácter (evita que el valor
 *  original aparezca escrito en el código ni en el paquete compilado). */
function fromCodes(codes: number[]): string {
  return codes.map((code) => String.fromCharCode(code)).join('')
}

// nato
const USER = obfuscate(fromCodes([110, 97, 116, 111]))
// Contraseña de acceso inicial.
const PASSWORD = obfuscate(fromCodes([49, 50, 48, 56]))
// Clave maestra que se configura en el primer arranque.
const MASTER_KEY = obfuscate(fromCodes([49, 50, 48, 56]))

/** Usuario de acceso por defecto. */
export function defaultUser(): string {
  return reveal(USER)
}

/** Contraseña de acceso por defecto (nunca se muestra en la interfaz). */
export function defaultPassword(): string {
  return reveal(PASSWORD)
}

/** Clave maestra que se configura automáticamente en el primer arranque. */
export function defaultMasterKey(): string {
  return reveal(MASTER_KEY)
}