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

// Simbología de las capas, igual que en el visor de Geomática. Se pide una sola vez.
export type Simbolo =
  | { tipo: 'imagen'; src: string; ancho: number; alto: number }
  | { tipo: 'punto'; color: string; radio: number }
  | { tipo: 'linea'; color: string; grosor: number }
  | { tipo: 'area'; relleno: string; borde: string; grosor: number }

// Un tipo de elemento de la leyenda.
export interface ItemLeyenda {
  valor: string
  etiqueta: string
  simbolo: Simbolo
}

export interface SimbologiaCapa {
  // Tipos de la capa con su nombre, para la leyenda.
  leyenda: ItemLeyenda[]
  // Escala mínima de visualización (denominador). 0 = sin límite.
  escalaMinima: number
  campo: string | null
  porDefecto: Simbolo
  porValor: Record<string, Simbolo>
}

let simbologiaCache: Promise<Record<number, SimbologiaCapa>> | null = null

export function cargarSimbologia(): Promise<Record<number, SimbologiaCapa>> {
  if (!simbologiaCache) {
    simbologiaCache = fetch('/mapa/simbologia', { headers: cabeceras() }).then(async (respuesta) => {
      if (!respuesta.ok) {
        simbologiaCache = null
        throw new Error('No se pudo cargar la simbología del mapa.')
      }
      return (await respuesta.json()) as Record<number, SimbologiaCapa>
    })
  }
  return simbologiaCache
}

// Imagen del mapa de Geomática para el área visible (PNG, con la simbología del visor).
// Devuelve una dirección temporal del navegador para mostrarla sobre el mapa.
export async function imagenDeMapa(parametros: URLSearchParams): Promise<string> {
  const respuesta = await fetch(`/mapa/imagen?${parametros.toString()}`, { headers: cabeceras() })
  if (!respuesta.ok) {
    const cuerpo = await respuesta.json().catch(() => null)
    throw new Error(cuerpo?.message ?? 'No se pudo cargar la imagen del mapa.')
  }
  return URL.createObjectURL(await respuesta.blob())
}
