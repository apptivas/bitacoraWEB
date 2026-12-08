import { colorDeTramo, colorRgb, datosDeImagen, iconoDeElemento, ImagenAreaService, limitesDeLaZona } from './imagen-area.service.js';
import type { MapaService } from './mapa.service.js';

const AREA: [number, number][] = [
  [-0.74, -90.31],
  [-0.742, -90.31],
  [-0.742, -90.308],
];

describe('limitesDeLaZona', () => {
  it('rodea al polígono y respeta la proporción de la imagen', () => {
    const l = limitesDeLaZona(AREA);
    for (const [lat, lon] of AREA) {
      expect(lat).toBeGreaterThan(l.minLat);
      expect(lat).toBeLessThan(l.maxLat);
      expect(lon).toBeGreaterThan(l.minLon);
      expect(lon).toBeLessThan(l.maxLon);
    }
    expect((l.maxLon - l.minLon) / (l.maxLat - l.minLat)).toBeCloseTo(1.6, 5);
  });

  it('una zona muy pequeña se amplía hasta un mínimo para que se vea el entorno', () => {
    const l = limitesDeLaZona([
      [-0.74, -90.31],
      [-0.74001, -90.31],
      [-0.74001, -90.30999],
    ]);
    expect(l.maxLat - l.minLat).toBeGreaterThanOrEqual(0.0012 - 1e-9);
  });
});

describe('ImagenAreaService', () => {
  let service: ImagenAreaService;
  const mapa = {
    simbologia: jest.fn(),
    listarPersonal: jest.fn(),
    elementos: jest.fn(),
  };
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

  beforeEach(() => {
    // Sin elementos en la zona: estas pruebas son de la imagen. Los elementos tienen sus propias pruebas más abajo.
    mapa.simbologia.mockResolvedValue({});
    mapa.listarPersonal.mockResolvedValue([]);
    mapa.elementos.mockResolvedValue({ type: 'FeatureCollection', features: [], limitado: false });
    service = new ImagenAreaService(mapa as unknown as MapaService);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('pide al servicio de Geomática la imagen de la zona con las capas de la red', async () => {
    const fetchSimulado = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(png, { status: 200, headers: { 'content-type': 'image/png' } }),
    );
    const resultado = await service.generar(AREA);

    expect(resultado?.imagen.subarray(0, 4).toString('hex')).toBe('89504e47');
    expect(resultado?.ancho).toBe(1600);
    // Por POST, con los parámetros en el cuerpo.
    expect(String(fetchSimulado.mock.calls[0][0])).toContain('/MapServer/export');
    expect(fetchSimulado.mock.calls[0][1]?.method).toBe('POST');
    const direccion = decodeURIComponent(String(fetchSimulado.mock.calls[0][1]?.body).replace(/\+/g, ' '));
    // Solo las manzanas: las redes, los postes y los transformadores se dibujan aparte, en el reporte.
    expect(direccion).toContain('layers=show:18&');
    expect(direccion).toContain('f=image');
    expect(direccion).not.toContain('layerDefs');
  });

  it('guarda la imagen: el mismo polígono no se pide dos veces', async () => {
    const fetchSimulado = jest.spyOn(global, 'fetch').mockImplementation(
      async () => new Response(png, { status: 200, headers: { 'content-type': 'image/png' } }),
    );
    await service.generar(AREA);
    await service.generar(AREA);
    expect(fetchSimulado).toHaveBeenCalledTimes(1);
  });

  it('devuelve null si el servicio no responde bien o la respuesta no es una imagen', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetchSimulado = jest.spyOn(global, 'fetch').mockResolvedValueOnce(new Response('error', { status: 500 }));
    expect(await service.generar(AREA)).toBeNull();
    fetchSimulado.mockResolvedValueOnce(new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));
    expect(await service.generar(AREA)).toBeNull();
    fetchSimulado.mockRejectedValueOnce(new Error('sin red'));
    expect(await service.generar(AREA)).toBeNull();
  });

  it('sin al menos 3 puntos no hay área que mostrar', async () => {
    const fetchSimulado = jest.spyOn(global, 'fetch');
    expect(await service.generar([[-0.74, -90.31], [-0.75, -90.31]])).toBeNull();
    expect(fetchSimulado).not.toHaveBeenCalled();
  });
});

describe('iconos de los elementos', () => {
  const png64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  const sim = {
    porValor: {
      '6': { tipo: 'imagen' as const, src: `data:image/png;base64,${png64}`, ancho: 9, alto: 9 },
      '8': { tipo: 'punto' as const, color: 'rgba(200,10,20,1)', radio: 4 },
    },
    porDefecto: { tipo: 'punto' as const, color: 'rgba(1,2,3,1)', radio: 3 },
  };

  it('datosDeImagen acepta PNG y JPEG en data URL, y rechaza GIF y lo que no es una imagen', () => {
    expect(datosDeImagen(`data:image/png;base64,${png64}`)?.subarray(0, 4).toString('hex')).toBe('89504e47');
    expect(datosDeImagen('data:image/jpeg;base64,/9j/4AAQ')).not.toBeNull();
    expect(datosDeImagen('data:image/gif;base64,R0lGODlh')).toBeNull();
    expect(datosDeImagen('no es una imagen')).toBeNull();
  });

  it('colorRgb entiende rgb y rgba, y usa un gris si no entiende el color', () => {
    expect(colorRgb('rgba(12,34,56,0.5)')).toEqual([12, 34, 56]);
    expect(colorRgb('rgb(1, 2, 3)')).toEqual([1, 2, 3]);
    expect(colorRgb('rojo')).toEqual([90, 98, 110]);
  });

  it('usa el icono del servicio para el tipo del elemento', () => {
    const icono = iconoDeElemento(11, '6', sim, []);
    expect(icono).toMatchObject({ tipo: 'imagen', ancho: 9, alto: 9 });
    expect(icono.tipo === 'imagen' && icono.datos.subarray(0, 4).toString('hex')).toBe('89504e47');
  });

  it('un tipo que es un punto de color se dibuja como punto, y un tipo sin símbolo usa el general de la capa', () => {
    expect(iconoDeElemento(11, '8', sim, [])).toEqual({ tipo: 'punto', color: [200, 10, 20], radio: 4 });
    expect(iconoDeElemento(11, '99', sim, [])).toEqual({ tipo: 'punto', color: [1, 2, 3], radio: 3 });
    expect(iconoDeElemento(11, null, sim, [])).toEqual({ tipo: 'punto', color: [1, 2, 3], radio: 3 });
  });

  it('sin simbología de la capa, un punto gris', () => {
    expect(iconoDeElemento(11, '6', undefined, [])).toEqual({ tipo: 'punto', color: [90, 98, 110], radio: 3 });
  });

  it('el icono propio del administrador va antes que el del servicio, y el de un tipo antes que el general de la capa', () => {
    const jpeg = 'data:image/jpeg;base64,/9j/4AAQ';
    const propios = [
      { capa: 11, valor: '*', imagen: `data:image/png;base64,${png64}`, ancho: 20, alto: 20 },
      { capa: 11, valor: '6', imagen: jpeg, ancho: 12, alto: 14 },
      { capa: 5, valor: '6', imagen: jpeg, ancho: 30, alto: 30 },
    ];
    // Del tipo 6 de los postes.
    expect(iconoDeElemento(11, '6', sim, propios)).toMatchObject({ tipo: 'imagen', ancho: 12, alto: 14 });
    // Otro tipo de poste: el icono general de la capa.
    expect(iconoDeElemento(11, '99', sim, propios)).toMatchObject({ tipo: 'imagen', ancho: 20, alto: 20 });
    // Un icono propio de otra capa no se usa.
    expect(iconoDeElemento(11, '8', sim, [propios[2]])).toEqual({ tipo: 'punto', color: [200, 10, 20], radio: 4 });
  });

  it('un icono propio en GIF no se puede dibujar en el PDF: se usa el del servicio', () => {
    const propios = [{ capa: 11, valor: '6', imagen: 'data:image/gif;base64,R0lGODlh', ancho: 12, alto: 12 }];
    expect(iconoDeElemento(11, '6', sim, propios)).toMatchObject({ tipo: 'imagen', ancho: 9, alto: 9 });
  });
});

describe('ImagenAreaService: postes y transformadores de la zona', () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const simbolo = { tipo: 'imagen' as const, src: `data:image/png;base64,${png.toString('base64')}`, ancho: 8, alto: 8 };
  const mapa = { simbologia: jest.fn(), listarPersonal: jest.fn(), elementos: jest.fn() };
  let service: ImagenAreaService;

  const punto = (codigo: string | null, valor: string | null, lon: number, lat: number) => ({
    type: 'Feature',
    properties: { id: 1, valor, nombre: codigo },
    geometry: { type: 'Point', coordinates: [lon, lat] },
  });
  const coleccion = (features: unknown[]) => ({ type: 'FeatureCollection', features, limitado: false });

  beforeEach(() => {
    jest.spyOn(global, 'fetch').mockImplementation(
      async () => new Response(png, { status: 200, headers: { 'content-type': 'image/png' } }),
    );
    mapa.simbologia.mockResolvedValue({ 11: { porValor: { '6': simbolo }, porDefecto: simbolo }, 5: { porValor: {}, porDefecto: simbolo } });
    mapa.listarPersonal.mockResolvedValue([]);
    mapa.elementos.mockImplementation(async (id: number) =>
      id === 5
        ? coleccion([punto('1195', null, -90.3095, -0.7405)])
        : coleccion([punto('113152', '6', -90.3099, -0.7401), punto('113153', '6', -90.3098, -0.7402)]),
    );
    service = new ImagenAreaService(mapa as unknown as MapaService);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('consulta los transformadores y los postes de la zona de la imagen y los entrega con su icono y su código', async () => {
    const resultado = await service.generar(AREA);

    // Las capas 5 y 11 se consultan con los límites de la imagen (las redes tienen sus propias pruebas).
    const delElemento = mapa.elementos.mock.calls.filter(([id]) => id === 5 || id === 11);
    expect(delElemento).toHaveLength(2);
    expect(delElemento.every(([, area]) => JSON.stringify(area) === JSON.stringify(resultado?.limites))).toBe(true);
    expect(resultado?.elementos?.map((e) => [e.codigo, e.categoria])).toEqual([
      ['1195', 'transformador'],
      ['113152', 'poste'],
      ['113153', 'poste'],
    ]);
    expect(resultado?.elementos?.[1]).toMatchObject({ lon: -90.3099, lat: -0.7401, icono: { tipo: 'imagen', ancho: 8 } });
  });

  it('no incluye los elementos sin código o sin ubicación', async () => {
    mapa.elementos.mockImplementation(async (id: number) =>
      id === 5
        ? coleccion([])
        : coleccion([punto('113152', '6', -90.31, -0.74), punto(null, '6', -90.31, -0.74), punto('  ', '6', -90.31, -0.74), { type: 'Feature', properties: { id: 2, valor: '6', nombre: '113999' }, geometry: null }]),
    );
    const resultado = await service.generar(AREA);
    expect(resultado?.elementos?.map((e) => e.codigo)).toEqual(['113152']);
  });

  it('si no se pueden consultar los elementos, la imagen sale igual, sin ellos', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    mapa.elementos.mockRejectedValue(new Error('Geomática no respondió'));
    const resultado = await service.generar(AREA);
    expect(resultado?.imagen.subarray(0, 4).toString('hex')).toBe('89504e47');
    expect(resultado?.elementos).toEqual([]);
  });

  it('dibuja como máximo 400 elementos, empezando por los transformadores', async () => {
    mapa.elementos.mockImplementation(async (id: number) =>
      id === 5
        ? coleccion([punto('T1', null, -90.31, -0.74)])
        : coleccion(Array.from({ length: 600 }, (_, i) => punto(`P${i}`, '6', -90.31, -0.74))),
    );
    const resultado = await service.generar(AREA);
    expect(resultado?.elementos).toHaveLength(400);
    expect(resultado?.elementos?.[0].codigo).toBe('T1');
  });
});

describe('ImagenAreaService: redes de baja y media tensión de la zona', () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const mapa = { simbologia: jest.fn(), listarPersonal: jest.fn(), elementos: jest.fn() };
  let service: ImagenAreaService;

  const linea = (alimentador: string | null, puntos: [number, number][][]) => ({
    type: 'Feature',
    properties: { id: 1, valor: alimentador, nombre: null },
    geometry: { type: 'MultiLineString', coordinates: puntos },
  });
  const coleccion = (features: unknown[]) => ({ type: 'FeatureCollection', features, limitado: false });
  const trazo: [number, number][][] = [[[-90.31, -0.74], [-90.309, -0.741]]];
  const simbologiaRedes = {
    porValor: {
      '19A': { tipo: 'linea' as const, color: 'rgba(0,128,0,1)', grosor: 1 },
      __sin_alimentador__: { tipo: 'linea' as const, color: 'rgba(123,135,148,1)', grosor: 2 },
    },
    porDefecto: { tipo: 'linea' as const, color: 'rgba(0,0,0,1)', grosor: 1 },
  };

  beforeEach(() => {
    jest.spyOn(global, 'fetch').mockImplementation(
      async () => new Response(png, { status: 200, headers: { 'content-type': 'image/png' } }),
    );
    mapa.simbologia.mockResolvedValue({ 6: simbologiaRedes, 7: simbologiaRedes, 8: simbologiaRedes, 9: simbologiaRedes });
    mapa.listarPersonal.mockResolvedValue([]);
    mapa.elementos.mockImplementation(async (id: number) => {
      if (id === 6) return coleccion([linea('19A', trazo), linea(null, trazo)]);
      if (id === 7) return coleccion([linea('19A', trazo)]);
      if (id === 8) return coleccion([linea('19ZZ', trazo)]);
      if (id === 9) return coleccion([linea('19A', trazo)]);
      return coleccion([]);
    });
    service = new ImagenAreaService(mapa as unknown as MapaService);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('pide las cuatro redes, y en baja tensión deja fuera las acometidas y las bajantes', async () => {
    await service.generar(AREA);
    const filtro = 'SUBTIPO IS NULL OR SUBTIPO NOT IN (4, 5, 6, 7, 8, 9)';
    const llamada = (id: number) => mapa.elementos.mock.calls.find(([capa]) => capa === id)!;
    expect(llamada(6)[2]).toBe(filtro);
    expect(llamada(7)[2]).toBe(filtro);
    // La media tensión se pide completa.
    expect(llamada(8)[2]).toBeUndefined();
    expect(llamada(9)[2]).toBeUndefined();
  });

  it('entrega cada tramo con su tensión, si es subterráneo y el color de su alimentador', async () => {
    const resultado = await service.generar(AREA);
    const redes = resultado?.redes ?? [];
    expect(redes).toHaveLength(5);
    // Capa 6: baja tensión aérea.
    expect(redes[0]).toMatchObject({ tension: 'baja', subterranea: false, color: [0, 128, 0] });
    // Sin alimentador: el gris de "Sin alimentador".
    expect(redes[1]).toMatchObject({ tension: 'baja', subterranea: false, color: [123, 135, 148] });
    // Capa 7: baja tensión subterránea. Capa 9: media tensión subterránea.
    expect(redes[2]).toMatchObject({ tension: 'baja', subterranea: true });
    expect(redes[4]).toMatchObject({ tension: 'media', subterranea: true });
    // Un alimentador que no está en la leyenda también va en gris.
    expect(redes[3]).toMatchObject({ tension: 'media', subterranea: false, color: [123, 135, 148] });
    expect(redes[0].lineas).toEqual(trazo);
  });

  it('descarta las líneas de un solo punto y las geometrías que no son líneas', async () => {
    mapa.elementos.mockImplementation(async (id: number) =>
      id === 6
        ? coleccion([
            linea('19A', [[[-90.31, -0.74]]]),
            { type: 'Feature', properties: { id: 2, valor: '19A', nombre: null }, geometry: { type: 'Point', coordinates: [-90.31, -0.74] } },
            { type: 'Feature', properties: { id: 3, valor: '19A', nombre: null }, geometry: null },
            linea('19A', [[[-90.31, -0.74]], [[-90.31, -0.74], [-90.309, -0.74]]]),
          ])
        : coleccion([]),
    );
    const resultado = await service.generar(AREA);
    expect(resultado?.redes).toHaveLength(1);
    // De las dos líneas del último tramo solo queda la que tiene dos puntos.
    expect(resultado?.redes?.[0].lineas).toEqual([[[-90.31, -0.74], [-90.309, -0.74]]]);
  });

  it('dibuja como máximo 4000 tramos', async () => {
    mapa.elementos.mockImplementation(async (id: number) =>
      id === 6 ? coleccion(Array.from({ length: 5000 }, () => linea('19A', trazo))) : coleccion([]),
    );
    const resultado = await service.generar(AREA);
    expect(resultado?.redes).toHaveLength(4000);
  });

  it('si no se pueden consultar las redes, la imagen sale igual, sin ellas', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    mapa.elementos.mockRejectedValue(new Error('Geomática no respondió'));
    const resultado = await service.generar(AREA);
    expect(resultado?.imagen.subarray(0, 4).toString('hex')).toBe('89504e47');
    expect(resultado?.redes).toEqual([]);
    expect(resultado?.elementos).toEqual([]);
  });
});

describe('colorDeTramo', () => {
  const simbologia = {
    porValor: {
      '19A': { tipo: 'linea' as const, color: 'rgba(10,20,30,1)', grosor: 1 },
      __sin_alimentador__: { tipo: 'linea' as const, color: 'rgba(100,110,120,1)', grosor: 2 },
      '19P': { tipo: 'punto' as const, color: 'rgba(1,1,1,1)', radio: 3 },
    },
  };

  it('usa el color del alimentador', () => {
    expect(colorDeTramo('19A', simbologia)).toEqual([10, 20, 30]);
  });

  it('sin alimentador o con uno desconocido usa el color de "Sin alimentador"', () => {
    expect(colorDeTramo(null, simbologia)).toEqual([100, 110, 120]);
    expect(colorDeTramo('19ZZ', simbologia)).toEqual([100, 110, 120]);
    // Un símbolo que no es una línea tampoco sirve.
    expect(colorDeTramo('19P', simbologia)).toEqual([100, 110, 120]);
  });

  it('sin símbolos usa el gris por defecto', () => {
    expect(colorDeTramo('19A', undefined)).toEqual([123, 135, 148]);
    expect(colorDeTramo(null, { porValor: {} })).toEqual([123, 135, 148]);
  });
});
