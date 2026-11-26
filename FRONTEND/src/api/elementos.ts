import { obtenerToken } from './auth'

export const CATEGORIAS = [
  'poste',
  'pozo',
  'transformador',
  'gabinete',
  'caja de revision',
  'cable',
  'otro',
] as const

export const ESTADOS = ['disponible', 'en uso', 'en mantenimiento', 'retirado'] as const

export type Categoria = (typeof CATEGORIAS)[number]
export type Estado = (typeof ESTADOS)[number]

// Nombres visibles de cada categoría.
export const ETIQUETAS_CATEGORIA: Record<Categoria, string> = {
  poste: 'Postes',
  pozo: 'Pozos',
  transformador: 'Transformadores',
  gabinete: 'Gabinetes',
  'caja de revision': 'Cajas de revisión',
  cable: 'Cables',
  otro: 'Otros',
}

export interface Subcategoria {
  valor: string
  etiqueta: string
}

// Subcategorías de cada categoría. Las que no tienen entrada no tienen subcategorías.
export const SUBCATEGORIAS: Partial<Record<Categoria, Subcategoria[]>> = {
  poste: [
    { valor: 'hormigon', etiqueta: 'Hormigón' },
    { valor: 'plastico', etiqueta: 'Plástico' },
  ],
  transformador: [
    { valor: 'monofasico', etiqueta: 'Monofásicos' },
    { valor: 'trifasico', etiqueta: 'Trifásicos' },
  ],
}

export function etiquetaSubcategoria(valor: string | null): string {
  if (!valor) return ''
  for (const lista of Object.values(SUBCATEGORIAS)) {
    const encontrada = lista?.find((s) => s.valor === valor)
    if (encontrada) return encontrada.etiqueta
  }
  return valor
}

export interface Elemento {
  id: number
  codigo: string
  nombre: string
  categoria: Categoria
  subcategoria: string | null
  cantidad: number
  descripcion: string
  estado: Estado
  motivoUso: string
  ubicacion: string
  creadoEn: string
}

export interface FiltrosConsulta {
  texto?: string
  categorias?: Categoria[]
  subcategorias?: string[]
  estado?: Estado | ''
}

async function obtenerJson<T>(ruta: string, params?: Record<string, string>): Promise<T> {
  const token = obtenerToken()
  const query = new URLSearchParams(
    Object.entries(params ?? {}).filter(([, valor]) => valor !== ''),
  ).toString()

  const respuesta = await fetch(query ? `${ruta}?${query}` : ruta, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  const datos = await respuesta.json().catch(() => null)

  if (!respuesta.ok) {
    const mensaje = Array.isArray(datos?.message) ? datos.message.join(' ') : datos?.message
    throw new Error(mensaje ?? 'No se pudo consultar los elementos.')
  }
  return datos as T
}

// Evita que una respuesta inesperada (por ejemplo, HTML de otra ruta) llegue como lista.
function esLista(datos: unknown): datos is Elemento[] {
  return Array.isArray(datos)
}

export async function consultarElementos(filtros: FiltrosConsulta): Promise<Elemento[]> {
  const datos = await obtenerJson<unknown>('/elementos', {
    texto: filtros.texto?.trim() ?? '',
    categoria: (filtros.categorias ?? []).join(','),
    subcategoria: (filtros.subcategorias ?? []).join(','),
    estado: filtros.estado ?? '',
  })
  if (!esLista(datos)) {
    throw new Error('La respuesta del servidor no tiene el formato esperado.')
  }
  return datos
}
