import { obtenerToken } from './auth'

// Activa: entra con normalidad. Deshabilitada: un administrador le quitó el acceso. Pendiente: su dueño todavía no la activa
// desde "Crear cuenta".
export type EstadoCuenta = 'activa' | 'deshabilitada' | 'pendiente'

export interface CuentaUsuario {
  correo: string
  rol: 'admin' | 'usuario'
  creadoEn: string
  estado: EstadoCuenta
  esPrincipal: boolean
  // Calculado por el servidor: solo la cuenta principal puede cambiar roles, y no la suya.
  puedeCambiarRol: boolean
  // Calculado por el servidor: no la propia, no la principal, y a otro administrador solo lo toca la principal.
  puedeDeshabilitar: boolean
  // Calculado por el servidor: solo cuentas activas, con las mismas reglas de quién toca a quién.
  puedeRestablecerClave: boolean
}

export interface ClaveRestablecida {
  correo: string
  // La contraseña temporal: solo se entrega una vez, al administrador que la pidió.
  claveTemporal: string
  // false si la contraseña cambió pero el correo al usuario no se pudo enviar.
  correoEnviado: boolean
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

// Solo administradores. Ayuda a un usuario que olvidó su contraseña: el servidor genera una temporal, se la envía por
// correo y la devuelve aquí una sola vez.
export async function restablecerClaveCuenta(correo: string): Promise<ClaveRestablecida> {
  const respuesta = await fetch(`/admin/usuarios/${encodeURIComponent(correo)}/restablecer-clave`, {
    method: 'POST',
    headers: cabeceras(),
  })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudo restablecer la contraseña.')
  return (await respuesta.json()) as ClaveRestablecida
}

// Solo administradores. Una cuenta deshabilitada no puede ingresar y su sesión abierta deja de servir.
export async function cambiarHabilitadaCuenta(correo: string, habilitada: boolean): Promise<void> {
  const respuesta = await fetch(`/admin/usuarios/${encodeURIComponent(correo)}/habilitada`, {
    method: 'PATCH',
    headers: cabeceras({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ habilitada }),
  })
  if (!respuesta.ok) return leerError(respuesta, habilitada ? 'No se pudo habilitar la cuenta.' : 'No se pudo deshabilitar la cuenta.')
}
