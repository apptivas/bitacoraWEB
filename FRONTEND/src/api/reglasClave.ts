// Reglas de una contraseña nueva (al crear la cuenta o al recuperarla): de 8 a 16 caracteres, solo letras y números
// (se permiten mayúsculas, minúsculas y dígitos). Son las mismas que valida el servidor. Al iniciar sesión no se
// aplican, para que entren las cuentas que ya tenían una contraseña distinta.
export const LONGITUD_MINIMA_CLAVE = 8
export const LONGITUD_MAXIMA_CLAVE = 16
export const MENSAJE_CLAVE_INVALIDA = `La contraseña debe tener de ${LONGITUD_MINIMA_CLAVE} a ${LONGITUD_MAXIMA_CLAVE} caracteres, solo letras y números.`
export const AYUDA_CLAVE_NUEVA = `De ${LONGITUD_MINIMA_CLAVE} a ${LONGITUD_MAXIMA_CLAVE} caracteres, solo letras y números (puedes usar mayúsculas).`

export function claveNuevaValida(clave: string): boolean {
  return new RegExp(`^[A-Za-z0-9]{${LONGITUD_MINIMA_CLAVE},${LONGITUD_MAXIMA_CLAVE}}$`).test(clave)
}
