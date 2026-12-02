import { distanciaEnMetros, LARGO_MAXIMO_RAMAL_M, Punto, ramalesALasCasas, TramoRed } from './ramales';

// Un metro cerca del ecuador, en grados.
const M = 1 / 111320;
const ORIGEN: Punto = [-90.31, -0.74];
const en = (dxMetros: number, dyMetros: number): Punto => [ORIGEN[0] + dxMetros * M, ORIGEN[1] + dyMetros * M];
const tramo = (id: number, inicio: Punto, fin: Punto, capa = 6): TramoRed => ({
  capa,
  id,
  inicio,
  fin,
  largo: distanciaEnMetros(inicio, fin),
});

describe('distanciaEnMetros', () => {
  it('mide en metros', () => {
    expect(distanciaEnMetros(en(0, 0), en(30, 40))).toBeCloseTo(50, 0);
  });
});

describe('ramalesALasCasas', () => {
  // Dos postes a 30 m, con la red principal entre ellos y un ramal que sale del primero hacia una casa.
  const posteA = en(0, 0);
  const posteB = en(30, 0);
  const red = tramo(1, posteA, posteB);
  const ramal = tramo(2, posteA, en(-8, 6));

  it('reconoce un tramo que sale de un poste y termina en el aire', () => {
    expect(ramalesALasCasas([red, ramal], [posteA, posteB]).map((t) => t.id)).toEqual([2]);
  });

  it('no toca la red principal, que une un poste con otro', () => {
    expect(ramalesALasCasas([red], [posteA, posteB])).toEqual([]);
  });

  it('un tramo que sale de un transformador también es un ramal', () => {
    const transformador = en(60, 0);
    expect(ramalesALasCasas([tramo(3, transformador, en(70, 5))], [transformador]).map((t) => t.id)).toEqual([3]);
  });

  it('no oculta un tramo cuyo extremo libre continúa en otro tramo', () => {
    // El tramo 4 sale del poste A y termina donde empieza el tramo 5: es parte de la red.
    const medio = en(-20, 0);
    const siguiente = tramo(5, medio, en(-40, 0));
    expect(ramalesALasCasas([tramo(4, posteA, medio), siguiente], [posteA])).toEqual([]);
  });

  it('no oculta un tramo largo, aunque termine suelto', () => {
    const largo = tramo(6, posteA, en(-(LARGO_MAXIMO_RAMAL_M + 20), 0));
    expect(largo.largo).toBeGreaterThan(LARGO_MAXIMO_RAMAL_M);
    expect(ramalesALasCasas([largo], [posteA])).toEqual([]);
  });

  it('un tramo que no parte de ningún apoyo no se considera ramal', () => {
    expect(ramalesALasCasas([tramo(7, en(100, 100), en(110, 100))], [posteA, posteB])).toEqual([]);
  });

  it('un extremo a más de la tolerancia del poste ya no cuenta como unido a él', () => {
    // 3 m de distancia: más que la tolerancia de 1,5 m.
    expect(ramalesALasCasas([tramo(8, en(3, 0), en(10, 0))], [posteA])).toEqual([]);
    // 1 m: dentro de la tolerancia.
    expect(ramalesALasCasas([tramo(9, en(1, 0), en(10, 0))], [posteA]).map((t) => t.id)).toEqual([9]);
  });

  it('distingue los tramos de capas distintas con el mismo número', () => {
    const subterraneo = tramo(2, posteB, en(38, 4), 7);
    const resultado = ramalesALasCasas([red, ramal, subterraneo], [posteA, posteB]);
    expect(resultado.map((t) => `${t.capa}:${t.id}`).sort()).toEqual(['6:2', '7:2']);
  });
});
