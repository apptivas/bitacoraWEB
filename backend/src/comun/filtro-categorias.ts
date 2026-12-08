import { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import { coincideSubcategoria } from '../catalogo/catalogo-reglas.js';

// Convierte "poste,pozo" en ["poste", "pozo"]. Acepta también el parámetro repetido.
export function listaDeQuery(valor: unknown): string[] {
  const partes = Array.isArray(valor) ? valor : [valor];
  return partes
    .filter((p): p is string => typeof p === 'string')
    .flatMap((p) => p.split(','))
    .map((p) => p.trim())
    .filter((p) => p !== '');
}

// Filtra por categoría en la base: cualquiera de las categorías elegidas (O).
export function aplicarFiltroCategorias<T extends ObjectLiteral>(
  consulta: SelectQueryBuilder<T>,
  alias: string,
  categorias: string[],
): SelectQueryBuilder<T> {
  if (categorias.length === 0) return consulta;
  return consulta.andWhere(`${alias}.categoria IN (:...categorias)`, { categorias });
}

// Filtra por subcategoría en memoria, con las reglas de grupo (O dentro de un grupo, Y entre grupos).
export function filtrarPorSubcategoria<T extends { subcategoria: string | null }>(
  items: T[],
  seleccion: string[],
  grupoDe: Readonly<Record<string, string>>,
): T[] {
  return items.filter((item) => coincideSubcategoria(item.subcategoria, seleccion, grupoDe));
}
