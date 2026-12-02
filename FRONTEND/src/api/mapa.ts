import type { Feature } from 'geojson'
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
  features: Feature[]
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

// Ramales a las casas de una zona: los tramos de baja tensión que salen de un poste y terminan en el aire.
// El resultado son los ids de esos tramos por capa ({ 6: [...], 7: [...] }), para ocultarlos en el mapa.
export async function cargarRamales(area: AreaMapa): Promise<Record<number, number[]>> {
  const parametros = new URLSearchParams({
    minLon: String(area.minLon),
    minLat: String(area.minLat),
    maxLon: String(area.maxLon),
    maxLat: String(area.maxLat),
  })
  const respuesta = await fetch(`/mapa/ramales?${parametros.toString()}`, { headers: cabeceras() })
  if (!respuesta.ok) throw new Error('No se pudieron calcular los ramales.')
  return (await respuesta.json()) as Record<number, number[]>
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

// Icono propio asignado por el administrador a un tipo de elemento ('*' = general de la capa).
export interface IconoPersonal {
  capa: number
  valor: string
  imagen: string
  ancho: number
  alto: number
}

export async function listarIconosPersonales(): Promise<IconoPersonal[]> {
  const respuesta = await fetch('/mapa/simbologia-personal', { headers: cabeceras() })
  if (!respuesta.ok) throw new Error('No se pudieron cargar los iconos del mapa.')
  return (await respuesta.json()) as IconoPersonal[]
}

async function enviarIcono(url: string, metodo: 'PUT' | 'DELETE', cuerpo?: unknown): Promise<void> {
  const respuesta = await fetch(url, {
    method: metodo,
    headers: { ...cabeceras(), ...(cuerpo === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  })
  if (!respuesta.ok) {
    const datos = await respuesta.json().catch(() => null)
    throw new Error(datos?.message ?? 'No se pudo guardar el icono.')
  }
}

export function guardarIconoPersonal(datos: IconoPersonal): Promise<void> {
  return enviarIcono('/mapa/simbologia-personal', 'PUT', datos)
}

export function quitarIconoPersonal(capa: number, valor: string): Promise<void> {
  return enviarIcono(`/mapa/simbologia-personal/${capa}/${encodeURIComponent(valor)}`, 'DELETE')
}

// Lee una imagen elegida por el administrador y la prepara como icono: máximo 150 KB y 48 píxeles.
export async function leerIcono(archivo: File): Promise<Omit<IconoPersonal, 'capa' | 'valor'>> {
  if (!['image/png', 'image/jpeg', 'image/gif'].includes(archivo.type)) {
    throw new Error('El icono debe ser PNG, JPEG o GIF.')
  }
  if (archivo.size > 150 * 1024) throw new Error('El icono debe pesar menos de 150 KB.')
  const imagen = await new Promise<string>((resolver, rechazar) => {
    const lector = new FileReader()
    lector.onload = () => resolver(lector.result as string)
    lector.onerror = () => rechazar(new Error('No se pudo leer la imagen.'))
    lector.readAsDataURL(archivo)
  })
  const medidas = await new Promise<{ ancho: number; alto: number }>((resolver, rechazar) => {
    const img = new Image()
    img.onload = () => resolver({ ancho: img.naturalWidth, alto: img.naturalHeight })
    img.onerror = () => rechazar(new Error('La imagen no es válida.'))
    img.src = imagen
  })
  const escala = Math.min(1, 48 / Math.max(medidas.ancho, medidas.alto, 1))
  return {
    imagen,
    ancho: Math.max(4, Math.round(medidas.ancho * escala)),
    alto: Math.max(4, Math.round(medidas.alto * escala)),
  }
}
