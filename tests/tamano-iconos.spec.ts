import { expect, test } from '@playwright/test';
import {
  ladoDeIconoDePozo,
  LADO_MINIMO_POZO,
  LADO_POSTE_DEL_SERVICIO,
  PROPORCION_POZO_SOBRE_POSTE,
} from '../FRONTEND/src/api/tamanoIconos';

// El icono de los pozos mide el 70 % del de los postes (un poco más chico), y nunca menos de 8 puntos.
test('con iconos propios en los postes, el pozo mide el 70 % del lado mayor', () => {
  // Un icono propio de 28 px mide 21 puntos (1 píxel = 0,75 puntos).
  expect(ladoDeIconoDePozo([21])).toBeCloseTo(14.7, 5);
  expect(ladoDeIconoDePozo([21])).toBeLessThan(21);
});

test('con varios iconos propios de postes se sigue el más grande', () => {
  expect(ladoDeIconoDePozo([12, 30, 21])).toBeCloseTo(30 * PROPORCION_POZO_SOBRE_POSTE, 5);
});

test('sin iconos propios, se parte de los 8 puntos que trae el servicio para los postes, con un mínimo de 8', () => {
  expect(LADO_POSTE_DEL_SERVICIO).toBe(8);
  expect(ladoDeIconoDePozo([])).toBe(LADO_MINIMO_POZO);
});

test('un icono de poste muy pequeño no baja el pozo de 8 puntos', () => {
  expect(ladoDeIconoDePozo([6])).toBe(LADO_MINIMO_POZO);
});

test('el pozo nunca es más grande que el poste cuando este mide más del mínimo', () => {
  for (const poste of [12, 16, 21, 30, 48]) {
    expect(ladoDeIconoDePozo([poste])).toBeLessThan(poste);
  }
});
