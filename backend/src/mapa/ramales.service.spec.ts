import { RamalesService } from './ramales.service';

const AREA = { minLon: -90.315, minLat: -0.743, maxLon: -90.311, maxLat: -0.74 };
const M = 1 / 111320;
const POSTE_A = { x: -90.314, y: -0.742 };
const POSTE_B = { x: -90.314 + 30 * M, y: -0.742 };

const tramoGis = (id: number, desde: { x: number; y: number }, hasta: { x: number; y: number }, largo: number) => ({
  attributes: { OBJECTID: id, LONGITUDSISTEMA: largo },
  geometry: { paths: [[[desde.x, desde.y], [hasta.x, hasta.y]]] },
});
const puntoGis = (id: number, p: { x: number; y: number }) => ({ attributes: { OBJECTID: id }, geometry: p });
const respuesta = (features: unknown[]) => new Response(JSON.stringify({ features }), { status: 200 });

describe('RamalesService', () => {
  let service: RamalesService;
  // Datos por capa: 6 y 7 son tramos; 11 y 5, postes y transformadores.
  let porCapa: Record<number, unknown[]>;

  beforeEach(() => {
    porCapa = {
      6: [
        tramoGis(1, POSTE_A, POSTE_B, 30),
        tramoGis(2, POSTE_A, { x: POSTE_A.x - 8 * M, y: POSTE_A.y + 6 * M }, 10),
      ],
      7: [],
      11: [puntoGis(1, POSTE_A), puntoGis(2, POSTE_B)],
      5: [],
    };
    service = new RamalesService();
    jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
      const capa = Number(/FeatureServer\/(\d+)\/query/.exec(String(url))?.[1]);
      return respuesta(porCapa[capa] ?? []);
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('devuelve los ids de los ramales por capa, sin tocar la red principal', async () => {
    expect(await service.ocultos(AREA)).toEqual({ 6: [2], 7: [] });
  });

  it('la misma zona no se vuelve a pedir al servicio', async () => {
    const fetchSimulado = jest.spyOn(global, 'fetch');
    await service.ocultos(AREA);
    const llamadas = fetchSimulado.mock.calls.length;
    await service.ocultos(AREA);
    expect(fetchSimulado.mock.calls.length).toBe(llamadas);
  });

  it('si el servicio de Geomática falla, avisa con un error de servicio no disponible', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response('error', { status: 500 }));
    await expect(service.ocultos(AREA)).rejects.toThrow('El servicio de mapas de Geomática no respondió.');
  });

  it('ignora los tramos sin geometría', async () => {
    porCapa[6] = [{ attributes: { OBJECTID: 9, LONGITUDSISTEMA: 5 }, geometry: null }];
    expect(await service.ocultos(AREA)).toEqual({ 6: [], 7: [] });
  });
});
