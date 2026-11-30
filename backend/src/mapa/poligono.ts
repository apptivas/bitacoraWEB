import { BadRequestException } from '@nestjs/common';
import { LIMITES_GALAPAGOS } from './mapa-gis';

// Vértice de un polígono: [latitud, longitud] en grados.
export type Vertice = [number, number];

export const VERTICES_MINIMOS = 3;
export const VERTICES_MAXIMOS = 200;

// Valida el polígono que llega en una solicitud. Ausente o vacío significa "no marcado" (null).
export function validarPoligono(valor: unknown): Vertice[] | null {
  if (valor === undefined || valor === null) return null;
  if (!Array.isArray(valor)) {
    throw new BadRequestException('El polígono debe ser una lista de puntos [latitud, longitud].');
  }
  if (valor.length === 0) return null;
  if (valor.length < VERTICES_MINIMOS || valor.length > VERTICES_MAXIMOS) {
    throw new BadRequestException(
      `Marca entre ${VERTICES_MINIMOS} y ${VERTICES_MAXIMOS} puntos para formar el área.`,
    );
  }
  return valor.map((punto: unknown) => {
    if (!Array.isArray(punto) || punto.length !== 2 || punto.some((n) => typeof n !== 'number' || !Number.isFinite(n))) {
      throw new BadRequestException('Cada punto debe ser [latitud, longitud] con números.');
    }
    const [lat, lon] = punto as [number, number];
    if (
      lat < LIMITES_GALAPAGOS.minLat ||
      lat > LIMITES_GALAPAGOS.maxLat ||
      lon < LIMITES_GALAPAGOS.minLon ||
      lon > LIMITES_GALAPAGOS.maxLon
    ) {
      throw new BadRequestException('Los puntos deben estar dentro de la provincia de Galápagos.');
    }
    return [lat, lon] as Vertice;
  });
}

// Texto corto para correos y tablas: "5 puntos marcados".
export function resumenPoligono(poligono: Vertice[] | null): string {
  if (!poligono) return 'Por marcar en el mapa';
  return `${poligono.length} puntos marcados`;
}
