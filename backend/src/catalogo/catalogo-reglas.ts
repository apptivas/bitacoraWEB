import { BadRequestException } from '@nestjs/common';

// Reglas del catálogo que no dependen de la base de datos. Trabajan sobre el catálogo ya cargado.

export interface OpcionVigente {
  valor: string;
  etiqueta: string;
  // Valores de las opciones del grupo del que depende el suyo a las que aplica. Vacío o ausente: aplica a todas.
  padres?: string[];
}

// Grupo con sus opciones activas. Un grupo sin opciones activas no es obligatorio.
export interface GrupoVigente {
  clave: string;
  etiqueta: string;
  opciones: OpcionVigente[];
  // Clave del grupo del que depende: sus opciones se ofrecen según lo elegido allí (Capacidad según Fases).
  dependeDe?: string;
}

// Opciones de un grupo dependiente que corresponden a lo elegido en el grupo del que depende. Sin nada elegido allí solo
// quedan las que aplican a todas.
export function opcionesQueAplican(grupo: GrupoVigente, elegidoDelPadre: string | undefined): OpcionVigente[] {
  return grupo.opciones.filter(
    (o) => !o.padres || o.padres.length === 0 || (elegidoDelPadre !== undefined && o.padres.includes(elegidoDelPadre)),
  );
}

// Un valor de opción por grupo, separados por coma: "12m,madera".
export function listarValores(valor: string | null | undefined): string[] {
  return (valor ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter((v) => v !== '');
}

// Valida la subcategoría de un elemento. Cada grupo con opciones es obligatorio:
// una opción por grupo, todas de la categoría. Un grupo que depende de otro solo admite (y solo exige) las opciones que
// aplican a lo elegido en aquel; si ninguna aplica, no es obligatorio. Devuelve el texto normalizado (orden de los grupos).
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

  // Una dependencia solo cuenta si el grupo del que depende también se ofrece.
  const claves = new Set(conOpciones.map((g) => g.clave));
  const padreDe = (g: GrupoVigente): GrupoVigente | undefined =>
    g.dependeDe !== undefined && claves.has(g.dependeDe) ? conOpciones.find((p) => p.clave === g.dependeDe) : undefined;

  const elegidoPorGrupo = new Map<string, string>();
  for (const opcion of elegidas) {
    const grupo = grupoDe.get(opcion);
    if (!grupo) {
      throw new BadRequestException(`"${opcion}" no corresponde a esta categoría o ya no está disponible.`);
    }
    if (elegidoPorGrupo.has(grupo)) {
      throw new BadRequestException('Solo se puede elegir una opción por grupo.');
    }
    elegidoPorGrupo.set(grupo, opcion);
  }
  const usados = new Set(elegidoPorGrupo.keys());

  for (const g of conOpciones) {
    const padre = padreDe(g);
    const elegido = elegidoPorGrupo.get(g.clave);
    const delPadre = padre ? elegidoPorGrupo.get(padre.clave) : undefined;
    // Si falta el grupo del que depende, se pedirá primero ese.
    if (!padre || elegido === undefined || delPadre === undefined) continue;
    if (!opcionesQueAplican(g, delPadre).some((o) => o.valor === elegido)) {
      const etiquetaDe = (grupo: GrupoVigente, valor: string) => grupo.opciones.find((o) => o.valor === valor)?.etiqueta ?? valor;
      throw new BadRequestException(
        `${g.etiqueta} "${etiquetaDe(g, elegido)}" no está disponible para ${padre.etiqueta} "${etiquetaDe(padre, delPadre)}".`,
      );
    }
  }

  const faltan = conOpciones.filter((g) => {
    if (usados.has(g.clave)) return false;
    const padre = padreDe(g);
    if (!padre) return true;
    const delPadre = elegidoPorGrupo.get(padre.clave);
    // Sin lo elegido en el grupo del que depende todavía no se sabe qué opciones le tocan: se pide primero aquel.
    // Y si a esa opción no le corresponde ninguna, el grupo no es obligatorio.
    return delPadre !== undefined && opcionesQueAplican(g, delPadre).length > 0;
  });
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
