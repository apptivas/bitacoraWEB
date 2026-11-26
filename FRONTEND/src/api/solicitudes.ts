import { obtenerToken } from './auth'

export const TIPOS_SOLICITUD = ['poste', 'transformador', 'gabinete', 'pozo'] as const
export const DESTINOS_SOLICITUD = ['stock', 'proyecto', 'cliente'] as const

export type TipoSolicitud = (typeof TIPOS_SOLICITUD)[number]
export type DestinoSolicitud = (typeof DESTINOS_SOLICITUD)[number]

export const ISLAS = ['Santa Cruz', 'San Cristóbal', 'Isabela', 'Floreana'] as const
export type Isla = (typeof ISLAS)[number]

export interface NuevaSolicitud {
  tipoElemento: TipoSolicitud
  nombre: string
  isla: Isla
  cantidad: number
  destino: DestinoSolicitud
  proyecto: string
  ubicacion: string
  observaciones: string
}

export interface Solicitud extends NuevaSolicitud {
  id: number
  // Código asignado por el departamento de Geomática; null mientras no se asigne.
  codigo: string | null
  solicitante: string
  estado: string
  creadoEn: string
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

export async function crearSolicitud(datos: NuevaSolicitud): Promise<Solicitud> {
  const respuesta = await fetch('/solicitudes', {
    method: 'POST',
    headers: cabeceras({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(datos),
  })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudo enviar la solicitud.')
  return (await respuesta.json()) as Solicitud
}

export async function listarSolicitudes(): Promise<Solicitud[]> {
  const respuesta = await fetch('/solicitudes', { headers: cabeceras() })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudieron cargar tus solicitudes.')
  const datos: unknown = await respuesta.json()
  if (!Array.isArray(datos)) {
    throw new Error('La respuesta del servidor no tiene el formato esperado.')
  }
  return datos as Solicitud[]
}

// Historial del sistema: todas las solicitudes, visibles para cualquier usuario con sesión.
export async function listarSolicitudesDelSistema(): Promise<Solicitud[]> {
  const respuesta = await fetch('/solicitudes/todas', { headers: cabeceras() })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudo cargar el historial del sistema.')
  const datos: unknown = await respuesta.json()
  if (!Array.isArray(datos)) {
    throw new Error('La respuesta del servidor no tiene el formato esperado.')
  }
  return datos as Solicitud[]
}

export interface SolicitudAdmin extends Solicitud {
  // Calculado por el servidor: solo la más reciente de cada tipo de material puede eliminarse.
  puedeEliminar: boolean
}

// Solo administradores: todas las solicitudes del sistema.
export async function listarTodasSolicitudes(): Promise<SolicitudAdmin[]> {
  const respuesta = await fetch('/solicitudes/admin/todas', { headers: cabeceras() })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudieron cargar las solicitudes.')
  const datos: unknown = await respuesta.json()
  if (!Array.isArray(datos)) {
    throw new Error('La respuesta del servidor no tiene el formato esperado.')
  }
  return datos as SolicitudAdmin[]
}

// Solo administradores, y solo para la solicitud más reciente de su tipo.
export async function eliminarSolicitud(id: number): Promise<void> {
  const respuesta = await fetch(`/solicitudes/admin/${id}`, {
    method: 'DELETE',
    headers: cabeceras(),
  })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudo eliminar la solicitud.')
}

