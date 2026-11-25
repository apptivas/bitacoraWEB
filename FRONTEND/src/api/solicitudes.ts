import { obtenerToken } from './auth'

export const TIPOS_SOLICITUD = ['poste', 'transformador', 'gabinete', 'pozo'] as const
export const DESTINOS_SOLICITUD = ['stock', 'proyecto', 'cliente'] as const

export type TipoSolicitud = (typeof TIPOS_SOLICITUD)[number]
export type DestinoSolicitud = (typeof DESTINOS_SOLICITUD)[number]

export interface NuevaSolicitud {
  tipoElemento: TipoSolicitud
  cantidad: number
  destino: DestinoSolicitud
  proyecto: string
  ubicacion: string
  observaciones: string
}

export interface Solicitud extends NuevaSolicitud {
  id: number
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

// Solo administradores: todas las solicitudes del sistema.
export async function listarTodasSolicitudes(): Promise<Solicitud[]> {
  const respuesta = await fetch('/solicitudes/admin/todas', { headers: cabeceras() })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudieron cargar las solicitudes.')
  const datos: unknown = await respuesta.json()
  if (!Array.isArray(datos)) {
    throw new Error('La respuesta del servidor no tiene el formato esperado.')
  }
  return datos as Solicitud[]
}

export async function aprobarSolicitud(id: number): Promise<Solicitud> {
  const respuesta = await fetch(`/solicitudes/${id}/aprobar`, {
    method: 'PATCH',
    headers: cabeceras(),
  })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudo aprobar la solicitud.')
  return (await respuesta.json()) as Solicitud
}

export async function rechazarSolicitud(id: number, motivo: string): Promise<Solicitud> {
  const respuesta = await fetch(`/solicitudes/${id}/rechazar`, {
    method: 'PATCH',
    headers: cabeceras({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ motivo }),
  })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudo rechazar la solicitud.')
  return (await respuesta.json()) as Solicitud
}
