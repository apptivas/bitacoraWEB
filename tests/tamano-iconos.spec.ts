import { expect, test } from '@playwright/test';
import {
  ladoDeIconoDePozo,
  LADO_MINIMO_POZO,
  LADO_POSTE_DEL_SERVICIO,
  PROPORCION_POZO_SOBRE_POSTE,
} from '../FRONTEND/src/api/tamanoIconos';

// El icono de los pozos mide el 49 % del de los postes (un 30 % más chico que el 70 % de antes), y nunca menos de 8 puntos.
test('con iconos propios en los postes, el pozo mide el 49 % del lado mayor', () => {
  // Un icono propio de 28 px mide 21 puntos (1 píxel = 0,75 puntos).
  expect(ladoDeIconoDePozo([21])).toBeCloseTo(10.29, 5);
  expect(ladoDeIconoDePozo([21])).toBeLessThan(21);
});

test('con varios iconos propios de postes se sigue el más grande', () => {
  expect(ladoDeIconoDePozo([12, 30, 21])).toBeCloseTo(30 * PROPORCION_POZO_SOBRE_POSTE, 5);
});

test('sin iconos propios, se parte de los 8 puntos que trae el servicio para los postes, con un mínimo de 8', () => {
  expect(LADO_POSTE_DEL_SERVICIO).toBe(8);
  expect(ladoDeIconoDePozo([])).toBe(LADO_MINIMO_POZO);
});

test('un icono de poste pequeño no baja el pozo de 8 puntos', () => {
  expect(ladoDeIconoDePozo([6])).toBe(LADO_MINIMO_POZO);
  expect(ladoDeIconoDePozo([16])).toBe(LADO_MINIMO_POZO);
});

test('el pozo es un 30 % más chico que con el 70 % anterior', () => {
  expect(PROPORCION_POZO_SOBRE_POSTE).toBeCloseTo(0.7 * 0.7, 10);
  expect(ladoDeIconoDePozo([30])).toBeCloseTo(30 * 0.7 * 0.7, 5);
});

test('el pozo nunca es más grande que el poste cuando este mide más del mínimo', () => {
  for (const poste of [12, 16, 21, 30, 48]) {
    expect(ladoDeIconoDePozo([poste])).toBeLessThan(poste);
  }
});
