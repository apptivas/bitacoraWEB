import { obtenerToken } from './auth'

export interface CuentaUsuario {
  correo: string
  rol: 'admin' | 'usuario'
  creadoEn: string
  esPrincipal: boolean
  // Calculado por el servidor: solo la cuenta principal puede cambiar roles, y no la suya.
  puedeCambiarRol: boolean
}

function cabeceras(extra: Record<string, string> = {}): Record<string, string> {
  const token = obtenerToken()
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra
}

async function leerError(respuesta: Response, mensajePorDefecto: string): Promise<never> {
  const datos = await respuesta.json().catch(() => null)
  const mensaje = Array.isArray(datos?.message) ? datos.message.join(' ') : datos?.message
  throw new Error(mensaje ?? mensajePorDefecto)
}

// Solo administradores.
export async function listarCuentas(): Promise<CuentaUsuario[]> {
  const respuesta = await fetch('/admin/usuarios', { headers: cabeceras() })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudieron cargar las cuentas.')
  const datos: unknown = await respuesta.json()
  if (!Array.isArray(datos)) {
    throw new Error('La respuesta del servidor no tiene el formato esperado.')
  }
  return datos as CuentaUsuario[]
}

export async function cambiarRolCuenta(correo: string, rol: 'admin' | 'usuario'): Promise<void> {
  const respuesta = await fetch(`/admin/usuarios/${encodeURIComponent(correo)}/rol`, {
    method: 'PATCH',
    headers: cabeceras({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ rol }),
  })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudo cambiar el rol.')
}
