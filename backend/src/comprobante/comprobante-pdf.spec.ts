import { generarComprobante } from './comprobante-pdf';

describe('generarComprobante', () => {
  it('genera un PDF válido con todas las unidades', async () => {
    const pdf = await generarComprobante({
      numero: 'SOL-0005',
      fecha: new Date('2026-11-27T10:00:00Z'),
      solicitante: 'tecnico@elecgalapagos.com.ec',
      categoria: 'Transformadores',
      subcategoria: 'Trifásico',
      cantidad: 2,
      detalles: 'Reemplazo',
      isla: 'Isabela',
      destino: 'Puerto Villamil',
      poligono: null,
      codigos: ['EEPG2062', 'EEPG2063'],
      especificaciones: 'Sticker rojo reflectivo adhesivo.',
    });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.subarray(-10).toString()).toContain('%%EOF');
    expect(pdf.length).toBeGreaterThan(500);
  });

  it('funciona sin subcategoría ni especificaciones', async () => {
    const pdf = await generarComprobante({
      numero: 'SOL-0006',
      fecha: new Date(),
      solicitante: 'tecnico@elecgalapagos.com.ec',
      categoria: 'Gabinetes',
      subcategoria: null,
      cantidad: 1,
      detalles: 'Nuevo',
      isla: 'Santa Cruz',
      destino: 'Barrio Albatros',
      poligono: [
        [-0.74, -90.31],
        [-0.741, -90.31],
        [-0.741, -90.312],
      ],
      codigos: ['EEPG0001'],
      especificaciones: '',
    });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
