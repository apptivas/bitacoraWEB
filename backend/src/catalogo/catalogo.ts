import { BadRequestException } from '@nestjs/common';

// Catálogo de materiales: categorías y la clasificación para el filtro.
export const CATEGORIAS_ELEMENTO = [
  'poste',
  'pozo',
  'transformador',
  'gabinete',
  'otro',
] as const;

export type CategoriaElemento = (typeof CATEGORIAS_ELEMENTO)[number];

// Nombres visibles de cada categoría (se usan en los correos).
export const ETIQUETA_CATEGORIA: Readonly<Record<string, string>> = {
  poste: 'Postes',
  pozo: 'Pozos',
  transformador: 'Transformadores',
  gabinete: 'Gabinetes',
  otro: 'Otros',
};

export interface OpcionCatalogo {
  valor: string;
  etiqueta: string;
}

export interface GrupoCatalogo {
  id: string;
  etiqueta: string;
  opciones: OpcionCatalogo[];
}

// Clasificación por categoría. Un grupo sin opciones (Capacidad, gabinetes) no se muestra todavía.
export const GRUPOS_POR_CATEGORIA: Readonly<Record<string, readonly GrupoCatalogo[]>> = {
  poste: [
    {
      id: 'altura',
      etiqueta: 'Altura',
      opciones: [
        { valor: '12m', etiqueta: '12 m' },
        { valor: '9m', etiqueta: '9 m' },
      ],
    },
    {
      id: 'material',
      etiqueta: 'Material',
      opciones: [
        { valor: 'hormigon', etiqueta: 'Hormigón' },
        { valor: 'fibra_vidrio', etiqueta: 'Fibra de vidrio' },
        { valor: 'madera', etiqueta: 'Madera' },
        { valor: 'metalico', etiqueta: 'Metálico' },
      ],
    },
  ],
  transformador: [
    {
      id: 'fases',
      etiqueta: 'Fases',
      opciones: [
        { valor: 'monofasico', etiqueta: 'Monofásico' },
        { valor: 'trifasico', etiqueta: 'Trifásico' },
      ],
    },
    { id: 'capacidad', etiqueta: 'Capacidad', opciones: [] },
  ],
  pozo: [
    {
      id: 'tapa',
      etiqueta: 'Tapa',
      opciones: [
        { valor: 'tapa_metal', etiqueta: 'Tapa de metal' },
        { valor: 'tapa_hormigon', etiqueta: 'Tapa de hormigón' },
      ],
    },
  ],
  gabinete: [],
  otro: [],
};

// Todas las opciones del catálogo, y a qué grupo pertenece cada una.
export const TODAS_LAS_SUBCATEGORIAS: readonly string[] = Object.values(GRUPOS_POR_CATEGORIA)
  .flatMap((grupos) => grupos)
  .flatMap((g) => g.opciones.map((o) => o.valor));

export const GRUPO_DE_VALOR: Readonly<Record<string, string>> = Object.fromEntries(
  Object.values(GRUPOS_POR_CATEGORIA).flatMap((grupos) =>
    grupos.flatMap((g) => g.opciones.map((o) => [o.valor, g.id] as const)),
  ),
);

// Nombre de una opción. Acepta varias opciones separadas por coma: "12m,madera" -> "12 m · Madera".
export function etiquetaSubcategoria(valor: string | null): string {
  if (!valor) return '';
  const todas = Object.values(GRUPOS_POR_CATEGORIA).flatMap((grupos) =>
    grupos.flatMap((g) => g.opciones),
  );
  return valor
    .split(',')
    .map((v) => v.trim())
    .filter((v) => v !== '')
    .map((v) => todas.find((o) => o.valor === v)?.etiqueta ?? v)
    .join(' · ');
}

// Valida la subcategoría de un elemento. Es obligatoria en cada grupo que tenga opciones:
// una opción por grupo, todas de la categoría. Devuelve el texto normalizado (por ejemplo "12m,madera").
export function validarSubcategoria(categoria: string, valor: unknown): string | null {
  const grupos = (GRUPOS_POR_CATEGORIA[categoria] ?? []).filter((g) => g.opciones.length > 0);
  const opciones =
    valor === undefined || valor === null || valor === ''
      ? []
      : typeof valor === 'string'
        ? valor.split(',').map((v) => v.trim()).filter((v) => v !== '')
        : (() => {
            throw new BadRequestException('La subcategoría debe ser texto.');
          })();

  if (grupos.length === 0) {
    if (opciones.length > 0) {
      throw new BadRequestException(`${categoria} no tiene subcategorías.`);
    }
    return null;
  }

  const usados = new Set<string>();
  for (const opcion of opciones) {
    const grupo = GRUPO_DE_VALOR[opcion];
    if (!grupos.some((g) => g.id === grupo)) {
      throw new BadRequestException(`"${opcion}" no corresponde a ${categoria}.`);
    }
    if (usados.has(grupo)) {
      throw new BadRequestException('Solo se puede elegir una opción por grupo.');
    }
    usados.add(grupo);
  }

  const faltan = grupos.filter((g) => !usados.has(g.id));
  if (faltan.length > 0) {
    throw new BadRequestException(
      `Debe elegir: ${faltan.map((g) => g.etiqueta).join(', ')}.`,
    );
  }

  // Orden fijo: el de los grupos de la categoría.
  return grupos.flatMap((g) => opciones.filter((o) => GRUPO_DE_VALOR[o] === g.id)).join(',');
}
