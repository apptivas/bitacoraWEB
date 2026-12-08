import { esriAGeoJson, envolventeGis, validarArea, CAPAS_GIS } from './mapa-gis.js';
import { resumenPoligono, validarPoligono } from './poligono.js';

describe('mapa de Geomática', () => {
  it('convierte el área de la pantalla a la envolvente UTM del servicio', () => {
    const env = envolventeGis({ minLon: -90.318, minLat: -0.74, maxLon: -90.31, maxLat: -0.73 });
    const [xmin, ymin, xmax, ymax] = env.split(',').map(Number);
    // Puerto Ayora está en el rango de x e y que usa el servicio (metros en UTM 17 sur).
    expect(xmin).toBeLessThan(xmax);
    expect(ymin).toBeLessThan(ymax);
    expect(xmin).toBeGreaterThan(-600000);
    expect(xmax).toBeLessThan(-500000);
    expect(ymin).toBeGreaterThan(9900000);
  });

  it('traduce puntos, líneas y polígonos de ArcGIS a GeoJSON', () => {
    const geo = esriAGeoJson({
      features: [
        { attributes: { OBJECTID: 7 }, geometry: { x: -90.31, y: -0.74 } },
        { attributes: { OBJECTID: 8 }, geometry: { paths: [[[-90.3, -0.7], [-90.31, -0.71]]] } },
        { attributes: { OBJECTID: 9 }, geometry: { rings: [[[-90.3, -0.7], [-90.31, -0.7], [-90.31, -0.71], [-90.3, -0.7]]] } },
        { attributes: { OBJECTID: 10 }, geometry: null },
      ],
      exceededTransferLimit: true,
    });
    expect(geo.features.map((f) => (f.geometry ? f.geometry.type : null))).toEqual([
      'Point',
      'MultiLineString',
      'Polygon',
      null,
    ]);
    expect(geo.features[0].properties.id).toBe(7);
    expect(geo.limitado).toBe(true);
  });

  it('rechaza áreas fuera de la provincia y áreas demasiado grandes', () => {
    expect(validarArea({ minLon: -90.3, minLat: -0.7, maxLon: -90.29, maxLat: -0.69 })).toBeNull();
    expect(validarArea({ minLon: -95, minLat: -0.7, maxLon: -90.29, maxLat: -0.69 })).toContain('fuera');
    expect(validarArea({ minLon: -90.6, minLat: -0.7, maxLon: -90.2, maxLat: -0.69 })).toContain('Acerca');
    expect(validarArea({ minLon: NaN, minLat: 0, maxLon: 0, maxLat: 0 })).toContain('no es válida');
  });

  it('tiene las 11 capas que usa el sistema, sin las siete que se quitaron, con su geometría', () => {
    expect(CAPAS_GIS).toHaveLength(11);
    // Las capas que se quitaron del sistema no están en la lista.
    for (const id of [0, 1, 2, 3, 4, 12, 14]) expect(CAPAS_GIS.some((c) => c.id === id)).toBe(false);
    expect(CAPAS_GIS.find((c) => c.id === 11)?.nombre).toBe('Poste');
    expect(CAPAS_GIS.find((c) => c.id === 16)?.geometria).toBe('poligono');
  });
});

describe('polígono de una solicitud', () => {
  it('acepta al menos tres puntos dentro de Galápagos', () => {
    expect(validarPoligono([[-0.74, -90.31], [-0.75, -90.31], [-0.75, -90.32]])).toHaveLength(3);
    expect(validarPoligono(undefined)).toBeNull();
    expect(validarPoligono([])).toBeNull();
  });

  it('rechaza menos de tres puntos, puntos fuera de Galápagos y formatos incorrectos', () => {
    expect(() => validarPoligono([[-0.74, -90.31], [-0.75, -90.31]])).toThrow('entre 3 y 200');
    expect(() => validarPoligono([[-0.74, -90.31], [-0.75, -90.31], [-5, -90.31]])).toThrow('provincia');
    expect(() => validarPoligono([[-0.74], [-0.75, -90.31], [-0.75, -90.32]])).toThrow('[latitud, longitud]');
    expect(() => validarPoligono('texto')).toThrow('lista');
  });

  it('resume el polígono para correos y tablas', () => {
    expect(resumenPoligono(null)).toBe('Sin área marcada');
    expect(resumenPoligono([[-0.74, -90.31], [-0.75, -90.31], [-0.75, -90.32]])).toBe('3 puntos marcados');
  });
});
