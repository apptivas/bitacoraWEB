// Tamaño de los iconos de los pozos en el mapa: un poco más chicos que los de los postes.
//
// Los postes miden lo que mide su icono propio (el que el administrador asigna en Cambiar simbología) o, si no tienen,
// los 8 puntos del servicio de Geomática. Los pozos miden el 49 % del lado mayor de los postes (el 70 % que tenían, un
// 30 % más chicos), y nunca menos de 8 puntos para que se distingan.
export const LADO_POSTE_DEL_SERVICIO = 8
export const PROPORCION_POZO_SOBRE_POSTE = 0.49
export const LADO_MINIMO_POZO = 8

// Lados mayores de los iconos propios de los postes, en puntos. Devuelve el lado del icono de los pozos, en puntos.
export function ladoDeIconoDePozo(ladosDeIconosDePostes: number[]): number {
  const poste = ladosDeIconosDePostes.length > 0 ? Math.max(...ladosDeIconosDePostes) : LADO_POSTE_DEL_SERVICIO
  return Math.max(LADO_MINIMO_POZO, poste * PROPORCION_POZO_SOBRE_POSTE)
}
