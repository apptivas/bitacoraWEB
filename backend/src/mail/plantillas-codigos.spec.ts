import { correoCodigosAsignados } from './plantillas-codigos';

describe('correoCodigosAsignados', () => {
  it('muestra la subcategoría con su etiqueta, no con el valor interno', () => {
    const correo = correoCodigosAsignados({
      categoria: 'poste',
      subcategoria: '12m,madera',
      detalles: 'Reemplazo',
      unidades: [{ numero: 'SOL-0001', codigo: '143533' }],
    });
    expect(correo.mensaje).toContain('Elemento: Poste (12 m · Madera)');
    expect(correo.mensaje).not.toContain('12m,madera');
  });

  it('muestra un solo número de solicitud y la lista de códigos', () => {
    const correo = correoCodigosAsignados({
      categoria: 'transformador',
      subcategoria: 'trifasico',
      detalles: 'Reemplazo',
      unidades: [
        { numero: 'SOL-0005', codigo: 'EEPG2062' },
        { numero: 'SOL-0005', codigo: 'EEPG2063' },
      ],
    });
    expect(correo.mensaje).toContain('Número de solicitud: SOL-0005');
    expect(correo.mensaje).toContain('Cantidad: 2');
    expect(correo.mensaje).toContain('1. EEPG2062');
    expect(correo.mensaje).toContain('2. EEPG2063');
  });
});
