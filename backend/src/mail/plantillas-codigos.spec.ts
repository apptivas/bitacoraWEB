import { correoCodigosAsignados } from './plantillas-codigos.js';

describe('correoCodigosAsignados', () => {
  it('muestra la subcategoría con la etiqueta que resuelve el catálogo', () => {
    const correo = correoCodigosAsignados({
      detalles: 'Reemplazo',
      grupos: [
        {
          categoria: 'poste',
          nombreCategoria: 'Postes',
          subcategoriaEtiqueta: '12 m · Madera',
          unidades: [{ numero: 'SOL-0001', codigo: '143533' }],
        },
      ],
    });
    expect(correo.mensaje).toContain('Elemento: Postes (12 m · Madera)');
    expect(correo.mensaje).not.toContain('12m,madera');
  });

  it('lista el número compartido y la lista de códigos', () => {
    const correo = correoCodigosAsignados({
      detalles: 'Reemplazo',
      grupos: [
        {
          categoria: 'transformador',
          nombreCategoria: 'Transformadores',
          subcategoriaEtiqueta: 'Trifásico',
          unidades: [
            { numero: 'SOL-0005', codigo: 'EEPG2062' },
            { numero: 'SOL-0005', codigo: 'EEPG2063' },
          ],
        },
      ],
    });
    expect(correo.mensaje).toContain('Número de solicitud: SOL-0005');
    expect(correo.mensaje).toContain('Cantidad: 2');
    expect(correo.mensaje).toContain('1. EEPG2062');
    expect(correo.mensaje).toContain('2. EEPG2063');
  });

  it('una categoría nueva no muestra la sección de especificaciones vacía', () => {
    const correo = correoCodigosAsignados({
      detalles: 'Nueva',
      grupos: [
        {
          categoria: 'caja_revision',
          nombreCategoria: 'Cajas de revisión',
          subcategoriaEtiqueta: null,
          unidades: [{ numero: 'SOL-0009', codigo: 'EEPG5001' }],
        },
      ],
    });
    expect(correo.mensaje).toContain('Elemento: Cajas de revisión');
    expect(correo.mensaje).not.toContain('Recuerda que');
  });

  it('las especificaciones de marcado van al final, después de todos los códigos, y sin repetirse por categoría', () => {
    const correo = correoCodigosAsignados({
      detalles: 'Obra nueva',
      grupos: [
        { categoria: 'poste', nombreCategoria: 'Postes', subcategoriaEtiqueta: '12 m', unidades: [{ numero: 'SOL-0011', codigo: '143533' }] },
        { categoria: 'poste', nombreCategoria: 'Postes', subcategoriaEtiqueta: '9 m', unidades: [{ numero: 'SOL-0011', codigo: '143534' }] },
        { categoria: 'pozo', nombreCategoria: 'Pozos', subcategoriaEtiqueta: null, unidades: [{ numero: 'SOL-0011', codigo: 'EEPG0101' }] },
      ],
    });
    const mensaje = correo.mensaje;
    const ultimoCodigo = mensaje.lastIndexOf('EEPG0101');
    const recuerda = mensaje.indexOf('Recuerda que:');
    expect(recuerda).toBeGreaterThan(ultimoCodigo);
    // Los postes tienen un solo bloque de especificaciones aunque haya dos tipos de poste.
    expect(mensaje.match(/Placa metálica de aluminio/g)).toHaveLength(1);
    expect(mensaje).toContain('Marcado en el exterior de la tapa');
    expect(mensaje.indexOf('Elemento: Pozos')).toBeLessThan(recuerda);
  });

  it('incluye el nombre del proyecto y del solicitante, y se omiten en las solicitudes anteriores que no los tienen', () => {
    const grupos = [
      { categoria: 'pozo', nombreCategoria: 'Pozos', subcategoriaEtiqueta: null, unidades: [{ numero: 'SOL-0013', codigo: 'EEPG0301' }] },
    ];
    const con = correoCodigosAsignados({ detalles: 'Nuevo', grupos, proyecto: 'Alimentador Sur', nombreSolicitante: 'María Loor' });
    expect(con.mensaje).toContain('Proyecto: Alimentador Sur');
    expect(con.mensaje).toContain('Solicitante: María Loor');
    // Aparecen antes del motivo.
    expect(con.mensaje.indexOf('Proyecto:')).toBeLessThan(con.mensaje.indexOf('Detalles:'));
    const sin = correoCodigosAsignados({ detalles: 'Nuevo', grupos });
    expect(sin.mensaje).not.toContain('Proyecto:');
    expect(sin.mensaje).not.toContain('Solicitante:');
  });

  it('avisa del reporte PDF adjunto solo cuando va adjunto', () => {
    const grupos = [
      { categoria: 'pozo', nombreCategoria: 'Pozos', subcategoriaEtiqueta: null, unidades: [{ numero: 'SOL-0012', codigo: 'EEPG0201' }] },
    ];
    expect(correoCodigosAsignados({ detalles: 'Nuevo', grupos, reporteAdjunto: true }).mensaje).toContain('Adjuntamos el reporte de tu solicitud');
    expect(correoCodigosAsignados({ detalles: 'Nuevo', grupos }).mensaje).not.toContain('Adjuntamos el reporte');
  });

  it('con varios tipos de elemento lista cada uno con sus códigos y su número compartido', () => {
    const correo = correoCodigosAsignados({
      detalles: 'Obra nueva',
      grupos: [
        {
          categoria: 'poste',
          nombreCategoria: 'Postes',
          subcategoriaEtiqueta: '12 m · Madera',
          unidades: [{ numero: 'SOL-0010', codigo: '143533' }],
        },
        {
          categoria: 'pozo',
          nombreCategoria: 'Pozos',
          subcategoriaEtiqueta: null,
          unidades: [
            { numero: 'SOL-0010', codigo: 'EEPG0101' },
            { numero: 'SOL-0010', codigo: 'EEPG0102' },
          ],
        },
      ],
    });
    expect(correo.mensaje).toContain('Número de solicitud: SOL-0010');
    expect(correo.mensaje).toContain('Elemento: Postes (12 m · Madera)');
    expect(correo.mensaje).toContain('Elemento: Pozos');
    expect(correo.mensaje).toContain('143533');
    expect(correo.mensaje).toContain('EEPG0102');
  });
});
