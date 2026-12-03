import { BadRequestException } from '@nestjs/common';
import { CATALOGO_INICIAL } from './catalogo-inicial';
import {
  claveDesdeNombre,
  claveLibre,
  normalizarNombre,
  coincideSubcategoria,
  formatearCodigo,
  GrupoVigente,
  limiteCodigo,
  PATRON_CLAVE,
  PATRON_PREFIJO,
  validarSubcategoriaEn,
} from './catalogo-reglas';

// Grupos del poste, como los devuelve el catálogo activo.
const grupos: GrupoVigente[] = [
  {
    clave: 'altura',
    etiqueta: 'Altura',
    opciones: [
      { valor: '12m', etiqueta: '12 m' },
      { valor: '9m', etiqueta: '9 m' },
    ],
  },
  {
    clave: 'material',
    etiqueta: 'Material',
    opciones: [
      { valor: 'hormigon', etiqueta: 'Hormigón' },
      { valor: 'madera', etiqueta: 'Madera' },
    ],
  },
];

const grupoDe = { '12m': 'altura', '9m': 'altura', hormigon: 'material', madera: 'material' };

describe('validarSubcategoriaEn', () => {
  it('acepta una opción por grupo y la devuelve en orden de grupos', () => {
    expect(validarSubcategoriaEn(grupos, '12m,madera')).toBe('12m,madera');
    expect(validarSubcategoriaEn(grupos, 'madera,12m')).toBe('12m,madera');
  });

  it('exige una opción de cada grupo con opciones', () => {
    expect(() => validarSubcategoriaEn(grupos, undefined)).toThrow(BadRequestException);
    expect(() => validarSubcategoriaEn(grupos, '12m')).toThrow('Debe elegir: Material');
    expect(() => validarSubcategoriaEn(grupos, 'hormigon')).toThrow('Debe elegir: Altura');
  });

  it('rechaza dos opciones del mismo grupo y opciones que no son de la categoría', () => {
    expect(() => validarSubcategoriaEn(grupos, '12m,9m,madera')).toThrow('Solo se puede elegir una opción por grupo');
    expect(() => validarSubcategoriaEn(grupos, 'monofasico')).toThrow('no corresponde');
  });

  it('un grupo sin opciones no es obligatorio ni se acepta', () => {
    const conCapacidad: GrupoVigente[] = [
      { clave: 'fases', etiqueta: 'Fases', opciones: [{ valor: 'trifasico', etiqueta: 'Trifásico' }] },
      { clave: 'capacidad', etiqueta: 'Capacidad', opciones: [] },
    ];
    expect(validarSubcategoriaEn(conCapacidad, 'trifasico')).toBe('trifasico');
    expect(() => validarSubcategoriaEn(conCapacidad, '')).toThrow('Debe elegir: Fases');
  });

  it('una categoría sin grupos no admite subcategoría', () => {
    expect(validarSubcategoriaEn([], undefined)).toBeNull();
    expect(validarSubcategoriaEn([], '')).toBeNull();
    expect(() => validarSubcategoriaEn([], 'madera')).toThrow('no tiene subcategorías');
  });

  it('rechaza valores que no son texto', () => {
    expect(() => validarSubcategoriaEn(grupos, 12)).toThrow('debe ser texto');
  });
});

describe('coincideSubcategoria', () => {
  it('sin selección, todo coincide', () => {
    expect(coincideSubcategoria('12m,madera', [], grupoDe)).toBe(true);
  });

  it('dentro de un mismo grupo se combina con O', () => {
    expect(coincideSubcategoria('12m,madera', ['madera', 'hormigon'], grupoDe)).toBe(true);
    expect(coincideSubcategoria('12m,hormigon', ['madera', '9m'], grupoDe)).toBe(false);
  });

  it('entre grupos distintos se combina con Y', () => {
    expect(coincideSubcategoria('12m,madera', ['12m', 'madera'], grupoDe)).toBe(true);
    expect(coincideSubcategoria('9m,madera', ['12m', 'madera'], grupoDe)).toBe(false);
  });
});

describe('códigos', () => {
  it('formatea con el prefijo y los dígitos de la categoría', () => {
    expect(formatearCodigo({ prefijo: '', digitos: 6, inicio: 1 }, 143533)).toBe('143533');
    expect(formatearCodigo({ prefijo: 'EEPG', digitos: 4, inicio: 1 }, 2062)).toBe('EEPG2062');
    expect(formatearCodigo({ prefijo: 'EEPG', digitos: 4, inicio: 1 }, 7)).toBe('EEPG0007');
  });

  it('el límite depende de los dígitos', () => {
    expect(limiteCodigo({ prefijo: '', digitos: 6, inicio: 1 })).toBe(999999);
    expect(limiteCodigo({ prefijo: 'EEPG', digitos: 4, inicio: 1 })).toBe(9999);
  });

  it('las claves y los prefijos validan su formato', () => {
    expect(PATRON_CLAVE.test('caja_revision')).toBe(true);
    expect(PATRON_CLAVE.test('Caja Revision')).toBe(false);
    expect(PATRON_PREFIJO.test('EEPG')).toBe(true);
    expect(PATRON_PREFIJO.test('eepg')).toBe(false);
  });
});

describe('catálogo inicial', () => {
  it('conserva la clasificación con la que arrancó el sistema y la numeración del Excel', () => {
    const poste = CATALOGO_INICIAL.find((c) => c.clave === 'poste');
    expect(poste?.inicio).toBe(143533);
    expect(poste?.grupos.map((g) => g.clave)).toEqual(['altura', 'material']);
    expect(CATALOGO_INICIAL.find((c) => c.clave === 'transformador')?.inicio).toBe(2062);
    expect(CATALOGO_INICIAL.find((c) => c.clave === 'pozo')?.inicio).toBe(551);
    expect(CATALOGO_INICIAL.find((c) => c.clave === 'gabinete')?.inicio).toBe(1);
  });
});

describe('claves generadas desde el nombre', () => {
  it('quita tildes, pasa a minúsculas y cambia espacios y símbolos por guion bajo', () => {
    expect(claveDesdeNombre('Tapa de metal')).toBe('tapa_de_metal');
    expect(claveDesdeNombre('Cajas de Revisión')).toBe('cajas_de_revision');
    expect(claveDesdeNombre('Pequeña  /  Niño')).toBe('pequena_nino');
    expect(claveDesdeNombre('12 m')).toBe('12_m');
    expect(claveDesdeNombre('Transformador (3F) - Trifásico')).toBe('transformador_3f_trifasico');
  });

  it('no deja guiones bajos al inicio ni al final', () => {
    expect(claveDesdeNombre('  ¡Hola!  ')).toBe('hola');
    expect(claveDesdeNombre('__x__')).toBe('x');
  });

  it('un nombre sin letras ni números da "elemento"', () => {
    expect(claveDesdeNombre('¿¿??')).toBe('elemento');
    expect(claveDesdeNombre('   ')).toBe('elemento');
  });

  it('nunca pasa de 40 caracteres ni termina en guion bajo', () => {
    const larga = claveDesdeNombre('palabra '.repeat(20));
    expect(larga.length).toBeLessThanOrEqual(40);
    expect(larga.endsWith('_')).toBe(false);
    expect(larga).toMatch(/^[a-z0-9_]{1,40}$/);
  });

  it('el resultado siempre cumple el formato de las claves', () => {
    for (const nombre of ['Ñandú', 'ÁÉÍÓÚ', 'a/b\\c', '日本語', '🙂 ok', 'x'.repeat(100)]) {
      expect(claveDesdeNombre(nombre)).toMatch(PATRON_CLAVE);
    }
  });
});

describe('claveLibre', () => {
  it('devuelve la misma clave si está libre', () => {
    expect(claveLibre('rojo', () => false)).toBe('rojo');
  });

  it('agrega _2, _3... hasta encontrar una libre', () => {
    const usadas = new Set(['rojo', 'rojo_2', 'rojo_3']);
    expect(claveLibre('rojo', (c) => usadas.has(c))).toBe('rojo_4');
  });

  it('con una clave de 40 caracteres el número cabe sin pasar del máximo', () => {
    const base = 'a'.repeat(40);
    const nueva = claveLibre(base, (c) => c === base);
    expect(nueva.length).toBeLessThanOrEqual(40);
    expect(nueva.endsWith('_2')).toBe(true);
    expect(nueva).toMatch(PATRON_CLAVE);
  });
});

describe('normalizarNombre', () => {
  it('compara nombres sin importar tildes, mayúsculas ni espacios de más', () => {
    expect(normalizarNombre('  Tapa   de METÁLICA ')).toBe('tapa de metalica');
    expect(normalizarNombre('Pozos de Inspección')).toBe(normalizarNombre('pozos de inspeccion'));
  });
});
