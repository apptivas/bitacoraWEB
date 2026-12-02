import { generarComprobante } from './comprobante-pdf';

describe('generarComprobante', () => {
  it('genera un PDF válido con todas las unidades', async () => {
    const pdf = await generarComprobante({
      numero: 'SOL-0005',
      fecha: new Date('2026-11-27T10:00:00Z'),
      solicitante: 'tecnico@elecgalapagos.com.ec',
      detalles: 'Reemplazo',
      poligono: null,
      elementos: [
        {
          categoria: 'Transformadores',
          subcategoria: 'Trifásico',
          cantidad: 2,
          codigos: ['EEPG2062', 'EEPG2063'],
          especificaciones: 'Sticker rojo reflectivo adhesivo.',
        },
      ],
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
      detalles: 'Nuevo',
      poligono: [
        [-0.74, -90.31],
        [-0.741, -90.31],
        [-0.741, -90.312],
      ],
      elementos: [{ categoria: 'Gabinetes', subcategoria: null, cantidad: 1, codigos: ['EEPG0001'], especificaciones: '' }],
    });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('con varios tipos de elemento genera un PDF más largo que con uno solo', async () => {
    const base = {
      numero: 'SOL-0007',
      fecha: new Date(),
      solicitante: 'tecnico@elecgalapagos.com.ec',
      detalles: 'Obra nueva',
      poligono: null,
    };
    const uno = await generarComprobante({
      ...base,
      elementos: [{ categoria: 'Postes', subcategoria: '12 m', cantidad: 1, codigos: ['143533'], especificaciones: 'Placa.' }],
    });
    const dos = await generarComprobante({
      ...base,
      elementos: [
        { categoria: 'Postes', subcategoria: '12 m', cantidad: 1, codigos: ['143533'], especificaciones: 'Placa.' },
        { categoria: 'Pozos', subcategoria: null, cantidad: 2, codigos: ['EEPG0101', 'EEPG0102'], especificaciones: 'Tapa.' },
      ],
    });
    expect(dos.subarray(0, 5).toString()).toBe('%PDF-');
    expect(dos.length).toBeGreaterThan(uno.length);
  });
});
