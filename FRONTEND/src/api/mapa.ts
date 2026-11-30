import { obtenerToken } from './auth'

// Capas del servicio de Geomática, a través del backend.
export interface CapaMapa {
  id: number
  nombre: string
  geometria: 'punto' | 'linea' | 'poligono'
}

export interface AreaMapa {
  minLon: number
  minLat: number
  maxLon: number
  maxLat: number
}

export interface RespuestaCapa {
  type: 'FeatureCollection'
  capa: string
  // true si el área tiene más elementos de los que se pueden mostrar de una vez.
  limitado: boolean
  features: GeoJSON.Feature[]
}

function cabeceras(): Record<string, string> {
  const token = obtenerToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export async function listarCapasMapa(): Promise<CapaMapa[]> {
  const respuesta = await fetch('/mapa/capas', { headers: cabeceras() })
  if (!respuesta.ok) throw new Error('No se pudieron cargar las capas del mapa.')
  return (await respuesta.json()) as CapaMapa[]
}

export async function cargarCapa(id: number, area: AreaMapa): Promise<RespuestaCapa> {
  const parametros = new URLSearchParams({
    minLon: String(area.minLon),
    minLat: String(area.minLat),
    maxLon: String(area.maxLon),
    maxLat: String(area.maxLat),
  })
  const respuesta = await fetch(`/mapa/capas/${id}?${parametros.toString()}`, { headers: cabeceras() })
  if (!respuesta.ok) {
    const cuerpo = await respuesta.json().catch(() => null)
    throw new Error(cuerpo?.message ?? 'No se pudo cargar la capa.')
  }
  return (await respuesta.json()) as RespuestaCapa
}
