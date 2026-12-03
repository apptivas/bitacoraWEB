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
