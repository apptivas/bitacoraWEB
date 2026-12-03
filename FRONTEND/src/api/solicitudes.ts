import { obtenerToken } from './auth'
import type { Categoria } from './catalogo'

export interface FiltroCategoriasSolicitudes {
  categorias: Categoria[]
  subcategorias: string[]
}

function consultaFiltros(filtros?: FiltroCategoriasSolicitudes): string {
  if (!filtros) return ''
  const params = new URLSearchParams()
  if (filtros.categorias.length > 0) params.set('categoria', filtros.categorias.join(','))
  if (filtros.subcategorias.length > 0) params.set('subcategoria', filtros.subcategorias.join(','))
  const texto = params.toString()
  return texto ? `?${texto}` : ''
}

// Un tipo de elemento pedido y cuántas unidades (mismo catálogo que el inventario).
export interface ElementoSolicitud {
  categoria: Categoria
  subcategoria: string | null
  cantidad: number
}

export interface NuevaSolicitud {
  // Nombre del proyecto para el que se piden los materiales y nombre de la persona que solicita.
  proyecto: string
  nombreSolicitante: string
  // Motivo por el que se solicitan los materiales.
  detalles: string
  // Una solicitud puede pedir varios tipos de elemento; todas sus unidades comparten el número de solicitud.
  elementos: ElementoSolicitud[]
  // Área marcada en el mapa: puntos [latitud, longitud]. Opcional.
  poligono?: [number, number][] | null
}

// Una solicitud registrada: una fila por unidad, con su código.
export interface Solicitud {
  id: number
  // Número visible de la solicitud, por ejemplo "SOL-0001". Puede faltar en solicitudes anteriores.
  numero: string | null
  categoria: Categoria
  subcategoria: string | null
  cantidad: number
  detalles: string
  // Vacíos en las solicitudes anteriores a que se pidieran estos datos.
  proyecto?: string
  nombreSolicitante?: string
  // Área marcada en el mapa (puntos [latitud, longitud]); null mientras no se marque.
  poligono: [number, number][] | null
  // Código asignado por el departamento de Geomática; null mientras no se asigne.
  codigo: string | null
  // Solo viene en el historial del sistema: true si el usuario puede eliminarla (administrador y la más reciente de su tipo).
  puedeEliminar?: boolean
  solicitante: string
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

// Una solicitud por unidad: la respuesta es la lista de solicitudes creadas.
export async function crearSolicitud(datos: NuevaSolicitud): Promise<Solicitud[]> {
  const respuesta = await fetch('/solicitudes', {
    method: 'POST',
    headers: cabeceras({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(datos),
  })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudo enviar la solicitud.')
  return (await respuesta.json()) as Solicitud[]
}

export async function listarSolicitudes(filtros?: FiltroCategoriasSolicitudes): Promise<Solicitud[]> {
  const respuesta = await fetch(`/solicitudes${consultaFiltros(filtros)}`, { headers: cabeceras() })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudieron cargar tus solicitudes.')
  const datos: unknown = await respuesta.json()
  if (!Array.isArray(datos)) {
    throw new Error('La respuesta del servidor no tiene el formato esperado.')
  }
  return datos as Solicitud[]
}

// Historial del sistema: todas las solicitudes, visibles para cualquier usuario con sesión.
export async function listarSolicitudesDelSistema(filtros?: FiltroCategoriasSolicitudes): Promise<Solicitud[]> {
  const respuesta = await fetch(`/solicitudes/todas${consultaFiltros(filtros)}`, { headers: cabeceras() })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudo cargar el historial del sistema.')
  const datos: unknown = await respuesta.json()
  if (!Array.isArray(datos)) {
    throw new Error('La respuesta del servidor no tiene el formato esperado.')
  }
  return datos as Solicitud[]
}

// Solo administradores, y solo para la solicitud más reciente de su tipo.
export async function eliminarSolicitud(id: number): Promise<void> {
  const respuesta = await fetch(`/solicitudes/admin/${id}`, {
    method: 'DELETE',
    headers: cabeceras(),
  })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudo eliminar la solicitud.')
}


// Descarga el reporte PDF de un número de solicitud (todas sus unidades).
export async function descargarComprobante(numero: string): Promise<void> {
  const respuesta = await fetch(`/solicitudes/numero/${encodeURIComponent(numero)}/comprobante`, {
    headers: cabeceras(),
  })
  if (!respuesta.ok) {
    const cuerpo = await respuesta.json().catch(() => null)
    throw new Error(cuerpo?.message ?? 'No se pudo descargar el reporte.')
  }
  const blob = await respuesta.blob()
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = `reporte-${numero}.pdf`
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
  URL.revokeObjectURL(url)
}

// Área de trabajo marcada en el mapa, con los datos de su solicitud.
export interface AreaDeTrabajo {
  numero: string
  categoria: string
  subcategoria: string | null
  unidades: number
  detalles: string
  proyecto: string
  creadoEn: string
  poligono: [number, number][]
  // Quién la solicitó: el correo de su cuenta y el nombre que escribió (vacío en las solicitudes anteriores a que se
  // pidiera). Todos los usuarios ven las áreas de todos.
  solicitante: string
  nombreSolicitante: string
}

export async function listarAreasDeTrabajo(): Promise<AreaDeTrabajo[]> {
  const respuesta = await fetch('/solicitudes/areas', { headers: cabeceras() })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudieron cargar las áreas de trabajo.')
  return (await respuesta.json()) as AreaDeTrabajo[]
}
