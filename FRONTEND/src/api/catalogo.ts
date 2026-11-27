export const CATEGORIAS = [
  'poste',
  'pozo',
  'transformador',
  'gabinete',
  'otro',
] as const

export type Categoria = (typeof CATEGORIAS)[number]

// Nombres visibles de cada categoría.
export const ETIQUETAS_CATEGORIA: Record<Categoria, string> = {
  poste: 'Postes',
  pozo: 'Pozos',
  transformador: 'Transformadores',
  gabinete: 'Gabinetes',
  otro: 'Otros',
}

export interface Subcategoria {
  valor: string
  etiqueta: string
  // Grupo al que pertenece la opción, por ejemplo "material" o "altura".
  grupo: string
}

export interface GrupoSubcategoria {
  id: string
  etiqueta: string
  opciones: Subcategoria[]
}

// Clasificación del catálogo. Un grupo sin opciones (Capacidad, gabinetes) no se muestra todavía.
export const GRUPOS_POR_CATEGORIA: Partial<Record<Categoria, GrupoSubcategoria[]>> = {
  poste: [
    {
      id: 'altura',
      etiqueta: 'Altura',
      opciones: [
        { valor: '12m', etiqueta: '12 m', grupo: 'altura' },
        { valor: '9m', etiqueta: '9 m', grupo: 'altura' },
      ],
    },
    {
      id: 'material',
      etiqueta: 'Material',
      opciones: [
        { valor: 'hormigon', etiqueta: 'Hormigón', grupo: 'material' },
        { valor: 'fibra_vidrio', etiqueta: 'Fibra de vidrio', grupo: 'material' },
        { valor: 'madera', etiqueta: 'Madera', grupo: 'material' },
        { valor: 'metalico', etiqueta: 'Metálico', grupo: 'material' },
      ],
    },
  ],
  transformador: [
    {
      id: 'fases',
      etiqueta: 'Fases',
      opciones: [
        { valor: 'monofasico', etiqueta: 'Monofásico', grupo: 'fases' },
        { valor: 'trifasico', etiqueta: 'Trifásico', grupo: 'fases' },
      ],
    },
    { id: 'capacidad', etiqueta: 'Capacidad', opciones: [] },
  ],
  pozo: [
    {
      id: 'tapa',
      etiqueta: 'Tapa',
      opciones: [
        { valor: 'tapa_metal', etiqueta: 'Tapa de metal', grupo: 'tapa' },
        { valor: 'tapa_hormigon', etiqueta: 'Tapa de hormigón', grupo: 'tapa' },
      ],
    },
  ],
}

// Todas las opciones de cada categoría, en una lista plana.
export const SUBCATEGORIAS: Partial<Record<Categoria, Subcategoria[]>> = Object.fromEntries(
  Object.entries(GRUPOS_POR_CATEGORIA).map(([categoria, grupos]) => [
    categoria,
    (grupos ?? []).flatMap((g) => g.opciones),
  ]),
)

// Para cada opción, el id de su grupo.
export const GRUPO_DE_VALOR: Record<string, string> = Object.fromEntries(
  Object.values(SUBCATEGORIAS).flatMap((lista) => (lista ?? []).map((s) => [s.valor, s.grupo])),
)

// Nombre de una opción. Acepta varias opciones separadas por coma (una por grupo).
export function etiquetaSubcategoria(valor: string | null): string {
  if (!valor) return ''
  return valor
    .split(',')
    .map((v) => {
      for (const lista of Object.values(SUBCATEGORIAS)) {
        const encontrada = lista?.find((s) => s.valor === v.trim())
        if (encontrada) return encontrada.etiqueta
      }
      return v.trim()
    })
    .join(' · ')
}

// Categoría a la que pertenece una opción.
export function categoriaDeSubcategoria(valor: string): Categoria | undefined {
  return CATEGORIAS.find((c) => SUBCATEGORIAS[c]?.some((s) => s.valor === valor))
}
