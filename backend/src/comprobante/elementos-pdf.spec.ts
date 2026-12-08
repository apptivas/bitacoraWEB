import PDFDocument from 'pdfkit';
import type { ElementoMapa, TramoRed } from '../mapa/imagen-area.service.js';
import { dibujarElementos, dibujarRedes, medidasDelIcono, seSolapan, ubicarEtiqueta, type Rect } from './elementos-pdf.js';

const MARCO: Rect = { x: 50, y: 100, ancho: 400, alto: 250 };
const LIMITES = { minLon: -90.31, maxLon: -90.30, minLat: -0.75, maxLat: -0.74 };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

function elemento(codigo: string, lon: number, lat: number, categoria: ElementoMapa['categoria'] = 'poste', datos: Buffer = PNG): ElementoMapa {
  return { codigo, categoria, lon, lat, icono: { tipo: 'imagen', datos, ancho: 9, alto: 9 } };
}

describe('seSolapan', () => {
  it('detecta rectángulos que se cruzan y no los que solo se tocan o están separados', () => {
    const a: Rect = { x: 0, y: 0, ancho: 10, alto: 10 };
    expect(seSolapan(a, { x: 5, y: 5, ancho: 10, alto: 10 })).toBe(true);
    expect(seSolapan(a, { x: 10, y: 0, ancho: 10, alto: 10 })).toBe(false);
    expect(seSolapan(a, { x: 30, y: 30, ancho: 5, alto: 5 })).toBe(false);
  });
});

describe('ubicarEtiqueta', () => {
  const centro = { x: 200, y: 200 };

  it('prefiere la derecha del icono', () => {
    const lugar = ubicarEtiqueta(centro, 4, 30, 7, [], MARCO);
    expect(lugar).toMatchObject({ ancho: 30, alto: 7 });
    expect(lugar!.x).toBeGreaterThan(centro.x);
  });

  it('si la derecha está ocupada, usa la izquierda; luego arriba; luego abajo', () => {
    const derecha = ubicarEtiqueta(centro, 4, 30, 7, [], MARCO)!;
    const ocupadoDerecha = [derecha];
    const izquierda = ubicarEtiqueta(centro, 4, 30, 7, ocupadoDerecha, MARCO)!;
    expect(izquierda.x + izquierda.ancho).toBeLessThan(centro.x);

    const arriba = ubicarEtiqueta(centro, 4, 30, 7, [derecha, izquierda], MARCO)!;
    expect(arriba.y + arriba.alto).toBeLessThan(centro.y);

    const abajo = ubicarEtiqueta(centro, 4, 30, 7, [derecha, izquierda, arriba], MARCO)!;
    expect(abajo.y).toBeGreaterThan(centro.y);

    // Con las cuatro posiciones ocupadas, no hay lugar: la etiqueta se omite.
    expect(ubicarEtiqueta(centro, 4, 30, 7, [derecha, izquierda, arriba, abajo], MARCO)).toBeNull();
  });

  it('no deja la etiqueta fuera del mapa: pegada al borde derecho se va a la izquierda', () => {
    const lugar = ubicarEtiqueta({ x: MARCO.x + MARCO.ancho - 3, y: 200 }, 4, 30, 7, [], MARCO)!;
    expect(lugar.x + lugar.ancho).toBeLessThanOrEqual(MARCO.x + MARCO.ancho);
    expect(lugar.x).toBeLessThan(MARCO.x + MARCO.ancho - 3);
  });
});

describe('medidasDelIcono', () => {
  it('amplía los iconos muy pequeños y limita los muy grandes', () => {
    expect(medidasDelIcono({ tipo: 'imagen', datos: PNG, ancho: 4, alto: 4 })).toEqual({ ancho: 7, alto: 7 });
    expect(medidasDelIcono({ tipo: 'imagen', datos: PNG, ancho: 60, alto: 60 })).toEqual({ ancho: 13, alto: 13 });
    // Conserva la proporción.
    const ancho = medidasDelIcono({ tipo: 'imagen', datos: PNG, ancho: 10, alto: 5 });
    expect(ancho.alto).toBeLessThan(ancho.ancho);
  });

  it('un punto de color mide según su radio, con un mínimo y un máximo', () => {
    expect(medidasDelIcono({ tipo: 'punto', color: [1, 2, 3], radio: 1 }).ancho).toBe(4);
    expect(medidasDelIcono({ tipo: 'punto', color: [1, 2, 3], radio: 20 }).ancho).toBe(8);
  });
});

describe('dibujarElementos', () => {
  const nuevoDocumento = () => new PDFDocument({ size: 'A4', margin: 50 });

  it('dibuja el icono y el código de cada elemento que está dentro del mapa', () => {
    const resultado = dibujarElementos(
      nuevoDocumento(),
      [elemento('113152', -90.305, -0.745), elemento('1195', -90.307, -0.742, 'transformador')],
      MARCO,
      LIMITES,
    );
    expect(resultado).toEqual({ iconos: 2, etiquetas: 2 });
  });

  it('no dibuja los elementos que quedan fuera de los límites de la imagen', () => {
    const resultado = dibujarElementos(
      nuevoDocumento(),
      [elemento('DENTRO', -90.305, -0.745), elemento('FUERA', -90.2, -0.745), elemento('FUERA2', -90.305, -0.9)],
      MARCO,
      LIMITES,
    );
    expect(resultado.iconos).toBe(1);
  });

  it('con una imagen dañada o un punto de color no falla', () => {
    const roto = elemento('ROTO', -90.305, -0.745, 'poste', Buffer.from('no es una imagen'));
    const punto: ElementoMapa = { codigo: 'PUNTO', categoria: 'poste', lon: -90.306, lat: -0.746, icono: { tipo: 'punto', color: [200, 10, 20], radio: 4 } };
    expect(() => dibujarElementos(nuevoDocumento(), [roto, punto], MARCO, LIMITES)).not.toThrow();
    expect(dibujarElementos(nuevoDocumento(), [roto, punto], MARCO, LIMITES).iconos).toBe(2);
  });

  it('los códigos no se enciman: con elementos en el mismo lugar se omiten las etiquetas que no caben', () => {
    const iguales = Array.from({ length: 12 }, (_, i) => elemento(`POSTE-${i}`, -90.305, -0.745));
    const resultado = dibujarElementos(nuevoDocumento(), iguales, MARCO, LIMITES);
    expect(resultado.iconos).toBe(12);
    // Todos los iconos se dibujan, pero no caben los 12 códigos en el mismo punto.
    expect(resultado.etiquetas).toBeLessThan(12);
    expect(resultado.etiquetas).toBeGreaterThan(0);
  });

  it('deja libres las zonas reservadas (por ejemplo, los números de los vértices)', () => {
    const e = elemento('113152', -90.305, -0.745);
    const libre = dibujarElementos(nuevoDocumento(), [e], MARCO, LIMITES);
    expect(libre.etiquetas).toBe(1);
    // Si todo alrededor del icono está reservado, el código se omite.
    const reservado: Rect[] = [{ x: MARCO.x, y: MARCO.y, ancho: MARCO.ancho, alto: MARCO.alto }];
    const bloqueado = dibujarElementos(nuevoDocumento(), [e], MARCO, LIMITES, reservado);
    expect(bloqueado.etiquetas).toBe(0);
    expect(bloqueado.iconos).toBe(1);
  });

  it('sin elementos no dibuja nada', () => {
    expect(dibujarElementos(nuevoDocumento(), [], MARCO, LIMITES)).toEqual({ iconos: 0, etiquetas: 0 });
  });
});

describe('dibujarRedes', () => {
  const nuevoDocumento = () => new PDFDocument({ size: 'A4', margin: 50 });
  const tramo = (
    tension: TramoRed['tension'],
    subterranea: boolean,
    lineas: [number, number][][],
    color: [number, number, number] = [0, 128, 0],
  ): TramoRed => ({ tension, subterranea, color, lineas });
  const linea: [number, number][] = [[-90.309, -0.742], [-90.305, -0.746]];

  it('dibuja cada línea de cada tramo', () => {
    const redes = [tramo('baja', false, [linea]), tramo('media', true, [linea, linea]), tramo('baja', true, [linea])];
    expect(dibujarRedes(nuevoDocumento(), redes, MARCO, LIMITES)).toBe(4);
  });

  it('omite las líneas de un solo punto y no falla sin redes', () => {
    expect(dibujarRedes(nuevoDocumento(), [tramo('baja', false, [[[-90.305, -0.745]]])], MARCO, LIMITES)).toBe(0);
    expect(dibujarRedes(nuevoDocumento(), [], MARCO, LIMITES)).toBe(0);
  });

  it('una línea que sale de los límites de la imagen no falla (se recorta al mapa)', () => {
    const larga: [number, number][] = [[-90.5, -0.5], [-90.1, -0.9]];
    expect(() => dibujarRedes(nuevoDocumento(), [tramo('media', false, [larga])], MARCO, LIMITES)).not.toThrow();
  });

  it('las redes se pueden dibujar junto con los elementos en un mismo documento', () => {
    const documento = nuevoDocumento();
    dibujarRedes(documento, [tramo('media', false, [linea])], MARCO, LIMITES);
    expect(dibujarElementos(documento, [elemento('113152', -90.307, -0.744)], MARCO, LIMITES)).toEqual({ iconos: 1, etiquetas: 1 });
  });
});
