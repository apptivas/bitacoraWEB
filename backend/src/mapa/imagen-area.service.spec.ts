import { colorRgb, datosDeImagen, iconoDeElemento, ImagenAreaService, limitesDeLaZona } from './imagen-area.service';
import type { MapaService } from './mapa.service';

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
    // Solo manzanas y redes: los postes y transformadores se dibujan aparte, con sus iconos y códigos.
    expect(direccion).toContain('layers=show:18,6,7,8,9&');
    expect(direccion).toContain('f=image');
    // Sin acometidas ni bajantes en las redes de baja tensión.
    expect(direccion).toContain('"6":"SUBTIPO IS NULL OR SUBTIPO NOT IN (4, 5, 6, 7, 8, 9)"');
    expect(direccion).toContain('"7":"SUBTIPO IS NULL OR SUBTIPO NOT IN (4, 5, 6, 7, 8, 9)"');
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

    expect(mapa.elementos).toHaveBeenCalledTimes(2);
    // Se consultan con los límites de la imagen.
    expect(mapa.elementos.mock.calls[0][1]).toEqual(resultado?.limites);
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
