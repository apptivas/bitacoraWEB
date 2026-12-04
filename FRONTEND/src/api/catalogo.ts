import { useEffect, useReducer } from 'react'
import { obtenerToken } from './auth'

// Catálogo de materiales. Viene del servidor: las pantallas lo leen con `useCatalogo()`,
// que carga los datos una vez y vuelve a dibujar cuando cambian.

export interface OpcionCatalogo {
  id: number
  valor: string
  etiqueta: string
  activa: boolean
  // En un grupo que depende de otro: valores de las opciones de aquel a las que aplica ("15 kVA" aplica a monofásico y a
  // trifásico). Vacío: aplica a todas.
  padres: string[]
}

export interface GrupoCatalogo {
  id: number
  clave: string
  etiqueta: string
  activo: boolean
  // Grupo de la misma categoría del que depende: sus opciones se ofrecen según lo elegido allí (Capacidad según Fases).
  dependeDeGrupoId: number | null
  opciones: OpcionCatalogo[]
}

export interface CategoriaCatalogo {
  clave: string
  etiqueta: string
  prefijo: string
  digitos: number
  inicio: number
  activa: boolean
  grupos: GrupoCatalogo[]
}

// Una categoría del catálogo se identifica por su clave (poste, pozo, caja...).
export type Categoria = string

// Lo que ven los usuarios: solo lo activo.
let datos: CategoriaCatalogo[] = []
let listo = false
let errorCarga: string | null = null
const suscriptores = new Set<() => void>()

function avisar(): void {
  suscriptores.forEach((avisa) => avisa())
}

function cabeceras(extra: Record<string, string> = {}): Record<string, string> {
  const token = obtenerToken()
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra
}

async function leerError(respuesta: Response, mensajePorDefecto: string): Promise<never> {
  const cuerpo = await respuesta.json().catch(() => null)
  const mensaje = Array.isArray(cuerpo?.message) ? cuerpo.message.join(' ') : cuerpo?.message
  throw new Error(mensaje ?? mensajePorDefecto)
}

export async function cargarCatalogo(): Promise<void> {
  const respuesta = await fetch('/catalogo', { headers: cabeceras() })
  if (!respuesta.ok) {
    errorCarga = 'No se pudo cargar el catálogo.'
    avisar()
    return leerError(respuesta, errorCarga)
  }
  datos = (await respuesta.json()) as CategoriaCatalogo[]
  listo = true
  errorCarga = null
  avisar()
}

// Carga el catálogo si hace falta y vuelve a dibujar el componente cuando cambia.
export function useCatalogo(): { listo: boolean; error: string | null } {
  const [, forzar] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const avisa = () => forzar()
    suscriptores.add(avisa)
    if (!listo) cargarCatalogo().catch(() => undefined)
    return () => {
      suscriptores.delete(avisa)
    }
  }, [])
  return { listo, error: errorCarga }
}

// ---- Lectura (sobre los datos cargados) ----

export function categoriasCatalogo(): CategoriaCatalogo[] {
  return datos
}

export function etiquetaCategoria(clave: string | null | undefined): string {
  if (!clave) return ''
  return datos.find((c) => c.clave === clave)?.etiqueta ?? clave
}

// Grupos con opciones activas. Un grupo sin opciones no se muestra todavía. Si el grupo del que depende uno no se ofrece
// (quitado o sin opciones), ese grupo funciona como independiente.
export function gruposDeCategoria(clave: string): GrupoCatalogo[] {
  const categoria = datos.find((c) => c.clave === clave)
  const grupos = (categoria?.grupos ?? [])
    .filter((g) => g.activo)
    .map((g) => ({
      ...g,
      dependeDeGrupoId: g.dependeDeGrupoId ?? null,
      opciones: g.opciones.filter((o) => o.activa).map((o) => ({ ...o, padres: o.padres ?? [] })),
    }))
    .filter((g) => g.opciones.length > 0)
  return grupos.map((g) => (grupos.some((p) => p.id === g.dependeDeGrupoId) ? g : { ...g, dependeDeGrupoId: null }))
}

// Opciones de un grupo que se pueden elegir según lo ya elegido (`elegidas`, valores de cualquier grupo). Si el grupo
// depende de otro, solo salen las que aplican a la opción elegida allí. `sinPadre` dice qué pasa mientras no se elija nada
// en aquel: 'ninguna' (el formulario pide primero la fase; solo quedan las que aplican a todas) o 'todas' (un filtro
// muestra todo). Es la misma regla que valida el servidor.
export function opcionesDisponibles(
  grupo: GrupoCatalogo,
  grupos: GrupoCatalogo[],
  elegidas: string[],
  sinPadre: 'ninguna' | 'todas',
): OpcionCatalogo[] {
  const padre = grupo.dependeDeGrupoId === null ? undefined : grupos.find((g) => g.id === grupo.dependeDeGrupoId)
  if (!padre) return grupo.opciones
  const delPadre = padre.opciones.map((o) => o.valor).filter((v) => elegidas.includes(v))
  if (delPadre.length === 0 && sinPadre === 'todas') return grupo.opciones
  return grupo.opciones.filter((o) => o.padres.length === 0 || o.padres.some((p) => delPadre.includes(p)))
}

// Subcategoría sin las opciones que ya no corresponden, por ejemplo la capacidad al cambiar la fase. Devuelve el texto
// en el orden de los grupos, o null si no queda ninguna.
export function normalizarSubcategoria(categoria: string, subcategoria: string | null): string | null {
  const valores = (subcategoria ?? '').split(',').filter((v) => v !== '')
  const grupos = gruposDeCategoria(categoria)
  const conservadas: string[] = []
  for (const g of grupos) {
    const valor = valores.find((v) => g.opciones.some((o) => o.valor === v))
    if (valor && opcionesDisponibles(g, grupos, conservadas, 'ninguna').some((o) => o.valor === valor)) {
      conservadas.push(valor)
    }
  }
  return conservadas.length > 0 ? conservadas.join(',') : null
}

// Selección de un filtro sin las opciones que ya no se ofrecen: al quitar la fase monofásica, se quitan las capacidades
// que solo eran de ella.
export function podarSeleccion(seleccion: string[]): string[] {
  let actual = seleccion
  for (const c of datos) {
    const grupos = gruposDeCategoria(c.clave)
    for (const g of grupos) {
      if (g.dependeDeGrupoId === null) continue
      const vigentes = new Set(opcionesDisponibles(g, grupos, actual, 'todas').map((o) => o.valor))
      const propios = new Set(g.opciones.map((o) => o.valor))
      actual = actual.filter((v) => !propios.has(v) || vigentes.has(v))
    }
  }
  return actual
}

// A qué grupo pertenece cada opción activa, como texto (el id del grupo).
export function mapaGrupos(): Record<string, string> {
  const mapa: Record<string, string> = {}
  for (const c of datos) {
    for (const g of gruposDeCategoria(c.clave)) {
      for (const o of g.opciones) mapa[o.valor] = String(g.id)
    }
  }
  return mapa
}

// Nombre de una subcategoría. Acepta varias opciones separadas por coma: "12m,madera" -> "12 m · Madera".
export function etiquetaSubcategoria(valor: string | null): string {
  if (!valor) return ''
  const todas = datos.flatMap((c) => c.grupos.flatMap((g) => g.opciones))
  return valor
    .split(',')
    .map((v) => v.trim())
    .filter((v) => v !== '')
    .map((v) => todas.find((o) => o.valor === v)?.etiqueta ?? v)
    .join(' · ')
}

// Categoría a la que pertenece una opción (para las etiquetas de los filtros).
export function categoriaDeSubcategoria(valor: string): string | undefined {
  return datos.find((c) => c.grupos.some((g) => g.opciones.some((o) => o.valor === valor)))?.clave
}

// Tipos de material que se pueden pedir: una combinación de opciones (una por grupo obligatorio).
// Las categorías sin grupos aparecen como un solo tipo.
export interface TipoMaterial {
  categoria: Categoria
  subcategoria: string | null
}

export function tiposMaterial(): TipoMaterial[] {
  return datos
    .filter((c) => c.activa)
    .flatMap((c): TipoMaterial[] => {
      const grupos = gruposDeCategoria(c.clave)
      if (grupos.length === 0) return [{ categoria: c.clave, subcategoria: null }]
      // Un grupo que depende de otro solo suma las opciones que aplican a lo ya elegido; si ninguna aplica, no suma nada.
      const combinaciones = grupos.reduce<string[][]>(
        (acc, g) =>
          acc.flatMap((combo) => {
            const opciones = opcionesDisponibles(g, grupos, combo, 'ninguna')
            return opciones.length === 0 ? [combo] : opciones.map((o) => [...combo, o.valor])
          }),
        [[]],
      )
      return combinaciones.map((combo) => ({ categoria: c.clave, subcategoria: combo.join(',') }))
    })
}

// ---- Administración (solo administradores) ----

export async function obtenerCatalogoAdmin(): Promise<CategoriaCatalogo[]> {
  const respuesta = await fetch('/catalogo/administracion', { headers: cabeceras() })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudo cargar el catálogo.')
  return (await respuesta.json()) as CategoriaCatalogo[]
}

async function enviar(url: string, metodo: 'POST' | 'DELETE', cuerpo?: unknown): Promise<unknown> {
  const respuesta = await fetch(url, {
    method: metodo,
    headers: cabeceras(cuerpo === undefined ? {} : { 'Content-Type': 'application/json' }),
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  })
  if (!respuesta.ok) return leerError(respuesta, 'No se pudo guardar el cambio.')
  // Tras cada cambio, los usuarios ven el catálogo nuevo.
  await cargarCatalogo().catch(() => undefined)
  return respuesta.json().catch(() => null)
}

// La clave de la categoría, la del grupo y el valor de la opción los genera el servidor a partir del nombre.
export interface NuevaCategoriaCatalogo {
  etiqueta: string
  prefijo: string
  digitos: number
  inicio: number
}

export function crearCategoriaCatalogo(datos: NuevaCategoriaCatalogo) {
  return enviar('/catalogo/categorias', 'POST', datos)
}

// `dependeDeGrupoId`: otro grupo activo de la categoría; las opciones de este se ofrecerán según lo elegido en aquel.
export function crearGrupoCatalogo(categoria: string, datos: { etiqueta: string; dependeDeGrupoId?: number }) {
  return enviar(`/catalogo/categorias/${encodeURIComponent(categoria)}/grupos`, 'POST', datos)
}

// `padres`: en un grupo que depende de otro, valores de las opciones de aquel a las que aplica (al menos una).
export function crearOpcionCatalogo(grupoId: number, datos: { etiqueta: string; padres?: string[] }) {
  return enviar(`/catalogo/grupos/${grupoId}/opciones`, 'POST', datos)
}

export function quitarCategoriaCatalogo(clave: string) {
  return enviar(`/catalogo/categorias/${encodeURIComponent(clave)}`, 'DELETE')
}

export function quitarGrupoCatalogo(id: number) {
  return enviar(`/catalogo/grupos/${id}`, 'DELETE')
}

export function quitarOpcionCatalogo(id: number) {
  return enviar(`/catalogo/opciones/${id}`, 'DELETE')
}
