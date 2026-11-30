import { correoCodigosAsignados } from './plantillas-codigos';

describe('correoCodigosAsignados', () => {
  it('muestra la subcategoría con la etiqueta que resuelve el catálogo', () => {
    const correo = correoCodigosAsignados({
      categoria: 'poste',
      nombreCategoria: 'Postes',
      subcategoriaEtiqueta: '12 m · Madera',
      detalles: 'Reemplazo',
      unidades: [{ numero: 'SOL-0001', codigo: '143533' }],
    });
    expect(correo.mensaje).toContain('Elemento: Postes (12 m · Madera)');
    expect(correo.mensaje).not.toContain('12m,madera');
  });

  it('lista el número compartido y la lista de códigos', () => {
    const correo = correoCodigosAsignados({
      categoria: 'transformador',
      nombreCategoria: 'Transformadores',
      subcategoriaEtiqueta: 'Trifásico',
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

  it('una categoría nueva no muestra la sección de especificaciones vacía', () => {
    const correo = correoCodigosAsignados({
      categoria: 'caja_revision',
      nombreCategoria: 'Cajas de revisión',
      subcategoriaEtiqueta: null,
      detalles: 'Nueva',
      unidades: [{ numero: 'SOL-0009', codigo: 'EEPG5001' }],
    });
    expect(correo.mensaje).toContain('Elemento: Cajas de revisión');
    expect(correo.mensaje).not.toContain('Recuerda que');
  });
});
