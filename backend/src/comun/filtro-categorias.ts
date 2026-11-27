import { BadRequestException } from '@nestjs/common';
import { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import {
  CATEGORIAS_ELEMENTO,
  CategoriaElemento,
  GRUPO_DE_VALOR,
  TODAS_LAS_SUBCATEGORIAS,
} from '../catalogo/catalogo';

// Convierte "poste,pozo" en ["poste", "pozo"]. Acepta también el parámetro repetido.
export function listaDeQuery(valor: unknown): string[] {
  const partes = Array.isArray(valor) ? valor : [valor];
  return partes
    .filter((p): p is string => typeof p === 'string')
    .flatMap((p) => p.split(','))
    .map((p) => p.trim())
    .filter((p) => p !== '');
}

// Valida categorías y subcategorías de una consulta. Lanza 400 si alguna no existe.
export function validarFiltroCategorias(categorias: string[], subcategorias: string[]): void {
  if (categorias.some((c) => !CATEGORIAS_ELEMENTO.includes(c as CategoriaElemento))) {
    throw new BadRequestException('Categoría no válida.');
  }
  if (subcategorias.some((s) => !TODAS_LAS_SUBCATEGORIAS.includes(s))) {
    throw new BadRequestException('Subcategoría no válida.');
  }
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

// Filtra por subcategoría. Dentro de un mismo grupo (por ejemplo, Material) se combinan con O;
// entre grupos distintos (Altura y Material) se combinan con Y.
export function coincideSubcategoria(subcategoria: string | null, seleccion: string[]): boolean {
  if (seleccion.length === 0) return true;
  const valores = (subcategoria ?? '').split(',').map((v) => v.trim()).filter((v) => v !== '');

  const porGrupo = new Map<string, string[]>();
  for (const s of seleccion) {
    const grupo = GRUPO_DE_VALOR[s];
    if (!grupo) continue;
    porGrupo.set(grupo, [...(porGrupo.get(grupo) ?? []), s]);
  }
  for (const opciones of porGrupo.values()) {
    if (!valores.some((v) => opciones.includes(v))) return false;
  }
  return true;
}

export function filtrarPorSubcategoria<T extends { subcategoria: string | null }>(
  items: T[],
  seleccion: string[],
): T[] {
  return items.filter((item) => coincideSubcategoria(item.subcategoria, seleccion));
}
