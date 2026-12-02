// Ramales a las casas: los tramos cortos de baja tensión que salen de un poste y terminan en el aire, en una casa.
// El servicio de Geomática los marca como "Distribución", igual que la red principal, así que no hay un dato que los
// distinga: se reconocen por su geometría.

// [longitud, latitud]
export type Punto = [number, number];

export interface TramoRed {
  capa: number;
  id: number;
  // Largo del tramo en metros.
  largo: number;
  inicio: Punto;
  fin: Punto;
}

export interface OpcionesRamales {
  // Distancia en metros hasta la que dos puntos se consideran el mismo.
  tolerancia?: number;
  // Un tramo más largo que esto es parte de la red principal, aunque termine suelto.
  largoMaximo?: number;
}

export const TOLERANCIA_M = 1.5;
export const LARGO_MAXIMO_RAMAL_M = 60;

const METROS_POR_GRADO = 111320;

export function distanciaEnMetros(a: Punto, b: Punto): number {
  // Un grado de longitud mide menos que uno de latitud lejos del ecuador.
  const factor = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  return Math.hypot((a[0] - b[0]) * METROS_POR_GRADO * factor, (a[1] - b[1]) * METROS_POR_GRADO);
}

// Devuelve los tramos que son ramales a las casas. Un tramo lo es si:
//  - un extremo está en un apoyo (poste o transformador) y el otro no,
//  - el extremo libre no toca el extremo de ningún otro tramo (es un final sin continuación), y
//  - mide a lo sumo `largoMaximo` metros.
// `tramos` debe incluir todos los tramos de la zona (de cualquier capa y uso), porque sirven para saber si un extremo continúa.
export function ramalesALasCasas(tramos: TramoRed[], apoyos: Punto[], opciones: OpcionesRamales = {}): TramoRed[] {
  const tolerancia = opciones.tolerancia ?? TOLERANCIA_M;
  const largoMaximo = opciones.largoMaximo ?? LARGO_MAXIMO_RAMAL_M;
  const enApoyo = (p: Punto) => apoyos.some((a) => distanciaEnMetros(p, a) <= tolerancia);
  const tocaOtroTramo = (p: Punto, i: number) =>
    tramos.some(
      (t, j) => j !== i && (distanciaEnMetros(p, t.inicio) <= tolerancia || distanciaEnMetros(p, t.fin) <= tolerancia),
    );

  return tramos.filter((tramo, i) => {
    if (tramo.largo > largoMaximo) return false;
    const inicioEnApoyo = enApoyo(tramo.inicio);
    const finEnApoyo = enApoyo(tramo.fin);
    // Entre dos apoyos es red principal; sin ningún apoyo no hay de dónde se sale.
    if (inicioEnApoyo === finEnApoyo) return false;
    const extremoLibre = inicioEnApoyo ? tramo.fin : tramo.inicio;
    return !tocaOtroTramo(extremoLibre, i);
  });
}
