import { randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb) as (
  clave: string,
  sal: Buffer,
  longitud: number,
) => Promise<Buffer>;

const LONGITUD_HASH = 64;

// Reglas de una contraseña nueva (al crear la cuenta o al recuperarla): de 8 a 16 caracteres, solo letras y números
// (se permiten mayúsculas, minúsculas y dígitos). Al iniciar sesión no se aplican, para que entren las cuentas que ya
// tenían una contraseña distinta.
export const LONGITUD_MINIMA_CLAVE = 8;
export const LONGITUD_MAXIMA_CLAVE = 16;
export const MENSAJE_CLAVE_INVALIDA = `La contraseña debe tener de ${LONGITUD_MINIMA_CLAVE} a ${LONGITUD_MAXIMA_CLAVE} caracteres, solo letras y números.`;

export function claveNuevaValida(clave: string): boolean {
  return new RegExp(`^[A-Za-z0-9]{${LONGITUD_MINIMA_CLAVE},${LONGITUD_MAXIMA_CLAVE}}$`).test(clave);
}

// Contraseña temporal que genera el sistema cuando un administrador ayuda a recuperar una cuenta: 10 letras y números al
// azar (cumple la regla de una contraseña nueva). Sin caracteres ambiguos (0/O, 1/l/I) para que se pueda dictar o copiar.
const ALFABETO_TEMPORAL = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
export function generarClaveTemporal(): string {
  let clave = '';
  for (let i = 0; i < 10; i++) clave += ALFABETO_TEMPORAL[randomInt(ALFABETO_TEMPORAL.length)];
  return clave;
}

// Formato guardado: "scrypt$<sal en hex>$<hash en hex>"
export async function generarHash(clave: string): Promise<string> {
  const sal = randomBytes(16);
  const hash = await scrypt(clave, sal, LONGITUD_HASH);
  return `scrypt$${sal.toString('hex')}$${hash.toString('hex')}`;
}

export async function verificarClave(clave: string, almacenado: string): Promise<boolean> {
  const [algoritmo, salHex, hashHex] = almacenado.split('$');
  if (algoritmo !== 'scrypt' || !salHex || !hashHex) return false;

  const esperado = Buffer.from(hashHex, 'hex');
  const calculado = await scrypt(clave, Buffer.from(salHex, 'hex'), esperado.length);
  return timingSafeEqual(calculado, esperado);
}
