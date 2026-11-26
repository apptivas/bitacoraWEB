import { BadRequestException } from '@nestjs/common';
import { Brackets, ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import {
  CATEGORIAS_ELEMENTO,
  CategoriaElemento,
  TODAS_LAS_SUBCATEGORIAS,
} from '../elementos/elemento.entity';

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

// Mismo criterio que la consulta de inventario: cumple si su categoría o su subcategoría está elegida (unión).
export function aplicarFiltroCategorias<T extends ObjectLiteral>(
  consulta: SelectQueryBuilder<T>,
  alias: string,
  categorias: string[],
  subcategorias: string[],
): SelectQueryBuilder<T> {
  if (categorias.length === 0 && subcategorias.length === 0) return consulta;
  return consulta.andWhere(
    new Brackets((grupo) => {
      if (categorias.length > 0) {
        grupo.orWhere(`${alias}.categoria IN (:...categorias)`, { categorias });
      }
      if (subcategorias.length > 0) {
        grupo.orWhere(`${alias}.subcategoria IN (:...subcategorias)`, { subcategorias });
      }
    }),
  );
}
