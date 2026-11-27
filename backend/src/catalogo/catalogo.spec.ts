import { readFileSync } from 'fs';
import { join } from 'path';
import { etiquetaSubcategoria, GRUPOS_POR_CATEGORIA, validarSubcategoria } from './catalogo';

describe('validarSubcategoria', () => {
  it('acepta una opción por cada grupo del poste, en orden fijo', () => {
    expect(validarSubcategoria('poste', '12m,madera')).toBe('12m,madera');
    expect(validarSubcategoria('poste', 'madera,12m')).toBe('12m,madera');
  });

  it('exige altura y material en el poste', () => {
    expect(() => validarSubcategoria('poste', undefined)).toThrow('Debe elegir: Altura, Material.');
    expect(() => validarSubcategoria('poste', '')).toThrow('Debe elegir');
    expect(() => validarSubcategoria('poste', '12m')).toThrow('Material');
    expect(() => validarSubcategoria('poste', 'hormigon')).toThrow('Altura');
  });

  it('rechaza dos opciones del mismo grupo y opciones de otra categoría', () => {
    expect(() => validarSubcategoria('poste', '12m,9m,madera')).toThrow('Solo se puede elegir una opción por grupo');
    expect(() => validarSubcategoria('poste', 'monofasico')).toThrow('no corresponde a poste');
  });

  it('exige fases en transformadores y tapa en pozos', () => {
    expect(validarSubcategoria('transformador', 'trifasico')).toBe('trifasico');
    expect(() => validarSubcategoria('transformador', undefined)).toThrow('Fases');
    expect(validarSubcategoria('pozo', 'tapa_metal')).toBe('tapa_metal');
    expect(() => validarSubcategoria('pozo', undefined)).toThrow('Tapa');
  });

  it('gabinete y otro no tienen subcategorías', () => {
    expect(validarSubcategoria('gabinete', undefined)).toBeNull();
    expect(validarSubcategoria('gabinete', '')).toBeNull();
    expect(() => validarSubcategoria('gabinete', 'madera')).toThrow('no tiene subcategorías');
  });

  it('rechaza valores que no son texto', () => {
    expect(() => validarSubcategoria('poste', 12)).toThrow('debe ser texto');
  });
});

describe('etiquetaSubcategoria', () => {
  it('muestra las etiquetas legibles, también combinadas', () => {
    expect(etiquetaSubcategoria('12m,madera')).toBe('12 m · Madera');
    expect(etiquetaSubcategoria('tapa_hormigon')).toBe('Tapa de hormigón');
    expect(etiquetaSubcategoria(null)).toBe('');
  });
});

// El frontend tiene su propia copia del catálogo (FRONTEND/src/api/catalogo.ts). Deben coincidir.
describe('catálogo del backend y del frontend', () => {
  it('tienen las mismas opciones, con el mismo grupo y etiqueta', () => {
    const ruta = join(__dirname, '..', '..', '..', 'FRONTEND', 'src', 'api', 'catalogo.ts');
    const fuente = readFileSync(ruta, 'utf8');
    const delFrontend = [...fuente.matchAll(/valor: '([^']+)', etiqueta: '([^']+)', grupo: '([^']+)'/g)]
      .map((m) => `${m[1]}|${m[2]}|${m[3]}`)
      .sort();
    const delBackend = Object.values(GRUPOS_POR_CATEGORIA)
      .flatMap((grupos) => grupos.flatMap((g) => g.opciones.map((o) => `${o.valor}|${o.etiqueta}|${g.id}`)))
      .sort();
    expect(delFrontend).toEqual(delBackend);
    expect(delBackend.length).toBeGreaterThan(0);
  });
});
