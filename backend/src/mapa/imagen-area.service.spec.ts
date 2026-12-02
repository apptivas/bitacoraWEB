import { ImagenAreaService, limitesDeLaZona } from './imagen-area.service';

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
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

  beforeEach(() => {
    service = new ImagenAreaService();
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
    expect(direccion).toContain('layers=show:18,6,7,8,9,11,5');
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
