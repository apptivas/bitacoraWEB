import { BadRequestException } from '@nestjs/common';
import { CATALOGO_INICIAL } from './catalogo-inicial.js';
import {
  claveDesdeNombre,
  claveLibre,
  normalizarNombre,
  coincideSubcategoria,
  formatearCodigo,
  GrupoVigente,
  limiteCodigo,
  opcionesQueAplican,
  PATRON_CLAVE,
  PATRON_PREFIJO,
  validarSubcategoriaEn,
} from './catalogo-reglas.js';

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

// Transformadores: la capacidad depende de las fases. 15 kVA existe en ambas; 5 kVA solo en monofásico y 30 kVA solo en
// trifásico.
const transformadores: GrupoVigente[] = [
  {
    clave: 'fases',
    etiqueta: 'Fases',
    opciones: [
      { valor: 'monofasico', etiqueta: 'Monofásico' },
      { valor: 'trifasico', etiqueta: 'Trifásico' },
    ],
  },
  {
    clave: 'capacidad',
    etiqueta: 'Capacidad',
    dependeDe: 'fases',
    opciones: [
      { valor: '5_kva', etiqueta: '5 kVA', padres: ['monofasico'] },
      { valor: '15_kva', etiqueta: '15 kVA', padres: ['monofasico', 'trifasico'] },
      { valor: '30_kva', etiqueta: '30 kVA', padres: ['trifasico'] },
    ],
  },
];

describe('grupos que dependen de otro (capacidad según fases)', () => {
  it('acepta una capacidad que corresponde a la fase elegida', () => {
    expect(validarSubcategoriaEn(transformadores, 'monofasico,5_kva')).toBe('monofasico,5_kva');
    expect(validarSubcategoriaEn(transformadores, 'trifasico,30_kva')).toBe('trifasico,30_kva');
    // Una capacidad que existe en ambas fases sirve para las dos.
    expect(validarSubcategoriaEn(transformadores, 'monofasico,15_kva')).toBe('monofasico,15_kva');
    expect(validarSubcategoriaEn(transformadores, 'trifasico,15_kva')).toBe('trifasico,15_kva');
    // El orden en que llegan no importa.
    expect(validarSubcategoriaEn(transformadores, '30_kva,trifasico')).toBe('trifasico,30_kva');
  });

  it('rechaza una capacidad que no existe para la fase elegida, y dice cuál', () => {
    expect(() => validarSubcategoriaEn(transformadores, 'monofasico,30_kva')).toThrow(
      'Capacidad "30 kVA" no está disponible para Fases "Monofásico".',
    );
    expect(() => validarSubcategoriaEn(transformadores, 'trifasico,5_kva')).toThrow(
      'Capacidad "5 kVA" no está disponible para Fases "Trifásico".',
    );
  });

  it('la capacidad sigue siendo obligatoria', () => {
    expect(() => validarSubcategoriaEn(transformadores, 'monofasico')).toThrow('Debe elegir: Capacidad');
    expect(() => validarSubcategoriaEn(transformadores, 'trifasico')).toThrow('Debe elegir: Capacidad');
  });

  it('sin la fase se pide primero la fase, no la capacidad', () => {
    expect(() => validarSubcategoriaEn(transformadores, undefined)).toThrow('Debe elegir: Fases.');
    expect(() => validarSubcategoriaEn(transformadores, '')).toThrow('Debe elegir: Fases.');
    // Una capacidad suelta tampoco basta: falta la fase.
    expect(() => validarSubcategoriaEn(transformadores, '15_kva')).toThrow('Debe elegir: Fases.');
  });

  it('una fase sin capacidades no obliga a elegir capacidad', () => {
    const conBifasico: GrupoVigente[] = [
      {
        ...transformadores[0],
        opciones: [...transformadores[0].opciones, { valor: 'bifasico', etiqueta: 'Bifásico' }],
      },
      transformadores[1],
    ];
    expect(validarSubcategoriaEn(conBifasico, 'bifasico')).toBe('bifasico');
    expect(() => validarSubcategoriaEn(conBifasico, 'bifasico,15_kva')).toThrow('no está disponible para Fases "Bifásico"');
  });

  it('una opción sin padres aplica a todas las fases', () => {
    const grupo: GrupoVigente[] = [
      transformadores[0],
      { ...transformadores[1], opciones: [{ valor: 'comun', etiqueta: 'Común' }, ...transformadores[1].opciones] },
    ];
    expect(validarSubcategoriaEn(grupo, 'monofasico,comun')).toBe('monofasico,comun');
    expect(validarSubcategoriaEn(grupo, 'trifasico,comun')).toBe('trifasico,comun');
  });

  it('si el grupo del que depende no se ofrece, el grupo funciona como independiente', () => {
    const sinFases: GrupoVigente[] = [{ ...transformadores[1] }];
    expect(validarSubcategoriaEn(sinFases, '30_kva')).toBe('30_kva');
    expect(() => validarSubcategoriaEn(sinFases, undefined)).toThrow('Debe elegir: Capacidad');
  });

  it('un grupo que no depende de otro no cambia', () => {
    expect(validarSubcategoriaEn(grupos, '12m,madera')).toBe('12m,madera');
  });

  it('opcionesQueAplican filtra por lo elegido en el grupo del que depende', () => {
    const capacidad = transformadores[1];
    expect(opcionesQueAplican(capacidad, 'monofasico').map((o) => o.valor)).toEqual(['5_kva', '15_kva']);
    expect(opcionesQueAplican(capacidad, 'trifasico').map((o) => o.valor)).toEqual(['15_kva', '30_kva']);
    expect(opcionesQueAplican(capacidad, undefined)).toEqual([]);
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

  it('las capacidades del transformador son las de cada tipo, con las compartidas en ambos', () => {
    const transformador = CATALOGO_INICIAL.find((c) => c.clave === 'transformador');
    const capacidad = transformador?.grupos.find((g) => g.clave === 'capacidad');
    expect(capacidad?.dependeDe).toBe('fases');
    const de = (fase: string) =>
      capacidad?.opciones.filter((o) => o.padres?.includes(fase)).map((o) => o.etiqueta);
    expect(de('monofasico')).toEqual(['5 kVA', '10 kVA', '15 kVA', '25 kVA', '37.5 kVA', '50 kVA', '75 kVA', '100 kVA']);
    expect(de('trifasico')).toEqual([
      '15 kVA', '30 kVA', '45 kVA', '75 kVA', '112.5 kVA', '150 kVA', '225 kVA', '300 kVA', '500 kVA', '750 kVA',
      '1000 kVA', '1500 kVA', '2000 kVA', '2500 kVA',
    ]);
    // Cada capacidad se escribe una sola vez (los valores son únicos en todo el catálogo).
    expect(capacidad?.opciones).toHaveLength(20);
    expect(new Set(capacidad?.opciones.map((o) => o.valor)).size).toBe(20);
    // Y el valor es el que el sistema genera desde el nombre.
    for (const o of capacidad?.opciones ?? []) expect(o.valor).toBe(claveDesdeNombre(o.etiqueta));
    // Todas aplican al menos a una fase que existe.
    const fases = transformador?.grupos.find((g) => g.clave === 'fases')?.opciones.map((o) => o.valor) ?? [];
    for (const o of capacidad?.opciones ?? []) expect(o.padres?.every((p) => fases.includes(p))).toBe(true);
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

describe('Tipos de transformador del catálogo inicial', () => {
  const tipos = CATALOGO_INICIAL.find((c) => c.clave === 'transformador')?.grupos.find((g) => g.clave === 'tipos');

  it('es un grupo independiente llamado Tipos, con los 12 tipos', () => {
    expect(tipos?.etiqueta).toBe('Tipos');
    expect(tipos?.dependeDe).toBeUndefined();
    expect(tipos?.opciones).toHaveLength(12);
  });

  it('cada valor es el que el sistema genera desde el nombre, cabe en 40 caracteres y no se repite en el catálogo', () => {
    for (const o of tipos?.opciones ?? []) {
      expect(o.valor).toBe(claveDesdeNombre(o.etiqueta));
      expect(o.valor.length).toBeLessThanOrEqual(40);
    }
    const valores = CATALOGO_INICIAL.flatMap((c) => c.grupos.flatMap((g) => g.opciones.map((o) => o.valor)));
    expect(new Set(valores).size).toBe(valores.length);
  });
});
