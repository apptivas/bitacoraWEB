import { BadRequestException } from '@nestjs/common';

// Reglas del catálogo que no dependen de la base de datos. Trabajan sobre el catálogo ya cargado.

export interface OpcionVigente {
  valor: string;
  etiqueta: string;
}

// Grupo con sus opciones activas. Un grupo sin opciones activas no es obligatorio.
export interface GrupoVigente {
  clave: string;
  etiqueta: string;
  opciones: OpcionVigente[];
}

// Un valor de opción por grupo, separados por coma: "12m,madera".
export function listarValores(valor: string | null | undefined): string[] {
  return (valor ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter((v) => v !== '');
}

// Valida la subcategoría de un elemento. Cada grupo con opciones es obligatorio:
// una opción por grupo, todas de la categoría. Devuelve el texto normalizado (orden de los grupos).
export function validarSubcategoriaEn(grupos: GrupoVigente[], valor: unknown): string | null {
  const conOpciones = grupos.filter((g) => g.opciones.length > 0);
  if (valor !== undefined && valor !== null && valor !== '' && typeof valor !== 'string') {
    throw new BadRequestException('La subcategoría debe ser texto.');
  }
  const elegidas = listarValores(valor as string | null | undefined);

  if (conOpciones.length === 0) {
    if (elegidas.length > 0) {
      throw new BadRequestException('Esta categoría no tiene subcategorías.');
    }
    return null;
  }

  const grupoDe = new Map<string, string>();
  for (const g of conOpciones) for (const o of g.opciones) grupoDe.set(o.valor, g.clave);

  const usados = new Set<string>();
  for (const opcion of elegidas) {
    const grupo = grupoDe.get(opcion);
    if (!grupo) {
      throw new BadRequestException(`"${opcion}" no corresponde a esta categoría o ya no está disponible.`);
    }
    if (usados.has(grupo)) {
      throw new BadRequestException('Solo se puede elegir una opción por grupo.');
    }
    usados.add(grupo);
  }

  const faltan = conOpciones.filter((g) => !usados.has(g.clave));
  if (faltan.length > 0) {
    throw new BadRequestException(`Debe elegir: ${faltan.map((g) => g.etiqueta).join(', ')}.`);
  }

  return conOpciones
    .flatMap((g) => elegidas.filter((o) => grupoDe.get(o) === g.clave))
    .join(',');
}

// Filtro del historial y del catálogo. Dentro de un mismo grupo (Material) las opciones se combinan
// con O; entre grupos distintos (Altura y Material) con Y. Sin selección, todo coincide.
export function coincideSubcategoria(
  subcategoria: string | null,
  seleccion: string[],
  grupoDe: Readonly<Record<string, string>>,
): boolean {
  if (seleccion.length === 0) return true;
  const valores = listarValores(subcategoria);

  const porGrupo = new Map<string, string[]>();
  for (const s of seleccion) {
    const grupo = grupoDe[s];
    if (!grupo) continue;
    porGrupo.set(grupo, [...(porGrupo.get(grupo) ?? []), s]);
  }
  for (const opciones of porGrupo.values()) {
    if (!valores.some((v) => opciones.includes(v))) return false;
  }
  return true;
}

// Numeración de una categoría: prefijo, cantidad de dígitos y primer número disponible.
export interface Numeracion {
  prefijo: string;
  digitos: number;
  inicio: number;
}

export function formatearCodigo(numeracion: Numeracion, numero: number): string {
  return `${numeracion.prefijo}${String(numero).padStart(numeracion.digitos, '0')}`;
}

export function limiteCodigo(numeracion: Numeracion): number {
  return 10 ** numeracion.digitos - 1;
}

export const PATRON_CLAVE = /^[a-z0-9_]{1,40}$/;
export const PATRON_PREFIJO = /^[A-Z]{0,6}$/;

// Nombre sin tildes ni mayúsculas ni espacios de más, para comparar nombres ("Tapa de Metal" y "tapa  de metal" son el
// mismo).
export function normalizarNombre(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// Clave (o valor) que el sistema genera a partir del nombre cuando el administrador no escribe una: sin tildes, en
// minúsculas, con guion bajo en vez de espacios y símbolos, y de hasta 40 caracteres. "Tapa de metal" -> "tapa_de_metal".
export function claveDesdeNombre(nombre: string): string {
  const base = normalizarNombre(nombre)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40)
    .replace(/_+$/, '');
  return base === '' ? 'elemento' : base;
}

// Si la clave ya existe, agrega _2, _3... hasta encontrar una libre, sin pasar de 40 caracteres.
export function claveLibre(base: string, existe: (clave: string) => boolean): string {
  if (!existe(base)) return base;
  for (let n = 2; ; n++) {
    const sufijo = `_${n}`;
    const candidata = `${base.slice(0, 40 - sufijo.length).replace(/_+$/, '')}${sufijo}`;
    if (!existe(candidata)) return candidata;
  }
}
