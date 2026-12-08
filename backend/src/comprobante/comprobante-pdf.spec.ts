import { formatearFechaDelReporte, generarComprobante } from './comprobante-pdf.js';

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

  it('con el proyecto y el nombre del solicitante genera un PDF válido, más largo que sin ellos', async () => {
    const base = {
      numero: 'SOL-0014',
      fecha: new Date(),
      solicitante: 'tecnico@elecgalapagos.com.ec',
      detalles: 'Obra nueva',
      poligono: null,
      elementos: [{ categoria: 'Postes', subcategoria: null, cantidad: 1, codigos: ['143533'], especificaciones: '' }],
    };
    const sin = await generarComprobante(base);
    const con = await generarComprobante({ ...base, proyecto: 'Alimentador Sur etapa 2', nombreSolicitante: 'María Fernanda Loor' });
    expect(con.subarray(0, 5).toString()).toBe('%PDF-');
    expect(con.length).toBeGreaterThan(sin.length);
  });

  it('con la imagen del área genera un PDF válido, más grande que sin imagen', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
    const poligono: [number, number][] = [
      [-0.74, -90.31],
      [-0.741, -90.31],
      [-0.741, -90.312],
    ];
    const base = {
      numero: 'SOL-0008',
      fecha: new Date(),
      solicitante: 'tecnico@elecgalapagos.com.ec',
      detalles: 'Obra nueva',
      poligono,
      elementos: [{ categoria: 'Postes', subcategoria: null, cantidad: 1, codigos: ['143533'], especificaciones: 'Placa.' }],
    };
    const sin = await generarComprobante(base);
    const con = await generarComprobante({
      ...base,
      imagenArea: { imagen: png, ancho: 1600, alto: 1000, limites: { minLon: -90.314, maxLon: -90.306, minLat: -0.7425, maxLat: -0.7375 } },
    });
    expect(con.subarray(0, 5).toString()).toBe('%PDF-');
    expect(con.subarray(-10).toString()).toContain('%%EOF');
    expect(con.length).toBeGreaterThan(sin.length);
  });

  it('la fecha del reporte lleva solo el día, sin la hora de la solicitud', () => {
    // A mediodía en Ecuador: el día es el mismo en cualquier zona horaria cercana.
    const texto = formatearFechaDelReporte(new Date('2026-12-02T17:45:00Z'));
    expect(texto).toBe('2 de diciembre de 2026');
    expect(texto).not.toMatch(/:/);
    // Ni "a. m." / "p. m." ni horas sueltas.
    expect(texto).not.toMatch(/\b[ap]\. ?m\./i);
    expect(texto).not.toMatch(/\d{1,2}:\d{2}/);
  });

  it('con los postes y transformadores de la zona genera un PDF válido, más grande que sin ellos', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
    const poligono: [number, number][] = [
      [-0.74, -90.31],
      [-0.741, -90.31],
      [-0.741, -90.312],
    ];
    const limites = { minLon: -90.314, maxLon: -90.306, minLat: -0.7425, maxLat: -0.7375 };
    const base = {
      numero: 'SOL-0009',
      fecha: new Date(),
      solicitante: 'tecnico@elecgalapagos.com.ec',
      detalles: 'Obra nueva',
      poligono,
      elementos: [{ categoria: 'Postes', subcategoria: null, cantidad: 1, codigos: ['143533'], especificaciones: '' }],
    };
    const sin = await generarComprobante({ ...base, imagenArea: { imagen: png, ancho: 1600, alto: 1000, limites, elementos: [] } });
    const con = await generarComprobante({
      ...base,
      imagenArea: {
        imagen: png,
        ancho: 1600,
        alto: 1000,
        limites,
        elementos: [
          { codigo: '113152', categoria: 'poste', lon: -90.311, lat: -0.74, icono: { tipo: 'imagen', datos: png, ancho: 9, alto: 9 } },
          { codigo: '1195', categoria: 'transformador', lon: -90.309, lat: -0.741, icono: { tipo: 'punto', color: [200, 10, 20], radio: 4 } },
        ],
      },
    });
    expect(con.subarray(0, 5).toString()).toBe('%PDF-');
    expect(con.subarray(-10).toString()).toContain('%%EOF');
    expect(con.length).toBeGreaterThan(sin.length);
  });

  it('con las redes de baja y media tensión de la zona genera un PDF válido, más grande que sin ellas', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
    const poligono: [number, number][] = [
      [-0.74, -90.31],
      [-0.741, -90.31],
      [-0.741, -90.312],
    ];
    const limites = { minLon: -90.314, maxLon: -90.306, minLat: -0.7425, maxLat: -0.7375 };
    const base = {
      numero: 'SOL-0010',
      fecha: new Date(),
      solicitante: 'tecnico@elecgalapagos.com.ec',
      detalles: 'Obra nueva',
      poligono,
      elementos: [{ categoria: 'Postes', subcategoria: null, cantidad: 1, codigos: ['143533'], especificaciones: '' }],
    };
    const sin = await generarComprobante({ ...base, imagenArea: { imagen: png, ancho: 1600, alto: 1000, limites, redes: [] } });
    const con = await generarComprobante({
      ...base,
      imagenArea: {
        imagen: png,
        ancho: 1600,
        alto: 1000,
        limites,
        redes: [
          { tension: 'baja', subterranea: false, color: [0, 128, 0], lineas: [[[-90.313, -0.74], [-90.309, -0.742]]] },
          { tension: 'media', subterranea: true, color: [200, 10, 20], lineas: [[[-90.312, -0.738], [-90.308, -0.741]]] },
        ],
      },
    });
    expect(con.subarray(0, 5).toString()).toBe('%PDF-');
    expect(con.subarray(-10).toString()).toContain('%%EOF');
    expect(con.length).toBeGreaterThan(sin.length);
  });
});
