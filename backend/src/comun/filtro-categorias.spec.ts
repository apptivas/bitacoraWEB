import { validarSubcategoria } from '../catalogo/catalogo';
import { coincideSubcategoria } from './filtro-categorias';

describe('filtro de subcategorías del catálogo', () => {
  it('sin selección, todo coincide', () => {
    expect(coincideSubcategoria('12m,madera', [])).toBe(true);
  });

  it('dentro de un mismo grupo se combina con O', () => {
    expect(coincideSubcategoria('12m,madera', ['madera', 'metalico'])).toBe(true);
    expect(coincideSubcategoria('12m,hormigon', ['madera', 'metalico'])).toBe(false);
  });

  it('entre grupos distintos se combina con Y', () => {
    expect(coincideSubcategoria('12m,madera', ['12m', 'madera'])).toBe(true);
    expect(coincideSubcategoria('9m,madera', ['12m', 'madera'])).toBe(false);
  });

  it('valida que la opción corresponda a la categoría y solo haya una por grupo', () => {
    expect(validarSubcategoria('poste', '12m,madera')).toBe('12m,madera');
    expect(() => validarSubcategoria('poste', '')).toThrow('Debe elegir');
    expect(() => validarSubcategoria('poste', 'monofasico')).toThrow();
    expect(() => validarSubcategoria('poste', '12m,9m')).toThrow();
    expect(() => validarSubcategoria('gabinete', 'madera')).toThrow();
  });
});
