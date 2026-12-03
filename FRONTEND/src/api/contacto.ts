import { obtenerToken } from './auth'

// Datos de la persona a la que se acude cuando hay problemas con el sistema (pantalla Contacto).
export interface DatosContacto {
  nombre: string
  // Texto que acompaña al nombre, por ejemplo su cargo. Puede quedar vacío.
  descripcion: string
  correo: string
  telefono: string
}

export interface Contacto extends DatosContacto {
  actualizadoEn: string
}

export const NOMBRE_MAXIMO = 150
export const DESCRIPCION_MAXIMA = 300
export const CORREO_MAXIMO = 255
export const TELEFONO_MAXIMO = 30

function cabeceras(extra: Record<string, string> = {}): Record<string, string> {
  const token = obtenerToken()
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra
}

async function leerError(respuesta: Response, mensajePorDefecto: string): Promise<never> {
  const datos = await respuesta.json().catch(() => null)
  const mensaje = Array.isArray(datos?.message) ? datos.message.join(' ') : datos?.message
  throw new Error(mensaje ?? mensajePorDefecto)
}

// Los ve cualquier usuario con sesión.
export async function obtenerContacto(): Promise<Contacto> {
  const respuesta = await fetch('/contacto', { headers: cabeceras() })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudieron cargar los datos de contacto.')
  return (await respuesta.json()) as Contacto
}

// Solo administradores.
export async function guardarContacto(datos: DatosContacto): Promise<Contacto> {
  const respuesta = await fetch('/contacto', {
    method: 'PUT',
    headers: cabeceras({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(datos),
  })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudieron guardar los datos de contacto.')
  return (await respuesta.json()) as Contacto
}

// Mismas reglas que el servidor, para avisar sin esperar su respuesta. Devuelve el aviso, o null si todo está bien.
// El nombre, el correo y el teléfono son obligatorios; la descripción puede quedar vacía. El teléfono lleva de 7 a 15
// dígitos, con espacios, guiones o paréntesis, y un + al inicio si lleva código de país.
export function validarDatosContacto(datos: DatosContacto): string | null {
  if (datos.nombre.trim() === '') return 'Escribe el nombre.'
  if (datos.correo.trim() === '') return 'Escribe el correo.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.correo.trim())) return 'Escribe un correo válido.'
  const telefono = datos.telefono.trim()
  if (telefono === '') return 'Escribe el teléfono.'
  const digitos = telefono.replace(/\D/g, '').length
  if (!/^\+?[\d\s()-]+$/.test(telefono) || digitos < 7 || digitos > 15) {
    return 'Escribe un teléfono válido: de 7 a 15 dígitos, con espacios, guiones o paréntesis, y un + al inicio si lleva código de país.'
  }
  return null
}
