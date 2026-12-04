import { obtenerToken } from './auth'

function cabeceras(): Record<string, string> {
  const token = obtenerToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

// Pide que se envíe al correo de la cuenta el enlace para descargar la GBD. El enlace no se muestra en pantalla.
export async function pedirEnlaceGbd(): Promise<{ mensaje: string }> {
  const respuesta = await fetch('/gbd/enlace', { method: 'POST', headers: cabeceras() })
  const datos = await respuesta.json().catch(() => null)
  if (!respuesta.ok) {
    const mensaje = Array.isArray(datos?.message) ? datos.message.join(' ') : datos?.message
    throw new Error(mensaje ?? 'No se pudo enviar el enlace de la GBD.')
  }
  return datos as { mensaje: string }
}

// Enlace de la GBD que se envía por correo. Solo lo ven y lo cambian los administradores.
export interface EnlaceGbd {
  enlace: string
  // Si el administrador lo guardó desde el sistema (false: se usa el enlace por defecto del servidor).
  personalizado: boolean
  actualizadoEn: string | null
  actualizadoPor: string
}

export const ENLACE_MAXIMO = 2000

async function leerError(respuesta: Response, mensajePorDefecto: string): Promise<never> {
  const datos = await respuesta.json().catch(() => null)
  const mensaje = Array.isArray(datos?.message) ? datos.message.join(' ') : datos?.message
  throw new Error(mensaje ?? mensajePorDefecto)
}

export async function obtenerEnlaceGbd(): Promise<EnlaceGbd> {
  const respuesta = await fetch('/gbd/enlace', { headers: cabeceras() })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudo cargar el enlace de la GBD.')
  return (await respuesta.json()) as EnlaceGbd
}

export async function guardarEnlaceGbd(enlace: string): Promise<EnlaceGbd> {
  const respuesta = await fetch('/gbd/enlace', {
    method: 'PUT',
    headers: { ...cabeceras(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ enlace }),
  })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudo guardar el enlace de la GBD.')
  return (await respuesta.json()) as EnlaceGbd
}

// Mismas reglas que el servidor, para avisar sin esperar su respuesta. Devuelve el aviso, o null si todo está bien.
export function validarEnlaceGbd(enlace: string): string | null {
  const valor = enlace.trim()
  if (valor === '') return 'Escribe el enlace.'
  if (valor.length > ENLACE_MAXIMO) return `El enlace no puede pasar de ${ENLACE_MAXIMO} caracteres.`
  let url: URL
  try {
    url = new URL(valor)
  } catch {
    return 'Escribe un enlace válido, por ejemplo https://drive.google.com/…'
  }
  if (url.protocol !== 'https:' || /\s/.test(valor)) return 'El enlace debe empezar con https:// y no puede llevar espacios.'
  return null
}
