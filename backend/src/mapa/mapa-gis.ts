import proj4 from 'proj4';

// Servicio de Geomática (ArcGIS, "RED PROVINCIAL 2026"). Capas verificadas en su metadatos.
export const URL_SERVICIO_GIS =
  process.env.URL_SERVICIO_GIS ??
  'https://gis.elecgalapagos.com.ec/server/rest/services/WEBMAP/PORTAL/FeatureServer';

// Sistema de coordenadas del servicio: UTM zona 17 sur (EPSG:32717, en metros).
export const SISTEMA_GIS = '+proj=utm +zone=17 +south +datum=WGS84 +units=m +no_defs';

export type TipoGeometriaGis = 'punto' | 'linea' | 'poligono';

export interface CapaGis {
  id: number;
  nombre: string;
  geometria: TipoGeometriaGis;
}

// Las 19 capas del servicio, con su tipo de geometría.
export const CAPAS_GIS: readonly CapaGis[] = [
  { id: 0, nombre: 'Punto de Carga', geometria: 'punto' },
  { id: 1, nombre: 'Luminaria', geometria: 'punto' },
  { id: 2, nombre: 'Seccionador Cuchilla', geometria: 'punto' },
  { id: 3, nombre: 'Seccionador Fusible', geometria: 'punto' },
  { id: 4, nombre: 'Puesto Protección Dinámico', geometria: 'punto' },
  { id: 5, nombre: 'Puesto Transformación Distribución', geometria: 'punto' },
  { id: 6, nombre: 'Tramo BT Aéreo', geometria: 'linea' },
  { id: 7, nombre: 'Tramo BT Subterráneo', geometria: 'linea' },
  { id: 8, nombre: 'Tramo MT Aéreo', geometria: 'linea' },
  { id: 9, nombre: 'Tramo MT Subterráneo', geometria: 'linea' },
  { id: 11, nombre: 'Poste', geometria: 'punto' },
  { id: 12, nombre: 'Puntos Misceláneos', geometria: 'punto' },
  { id: 13, nombre: 'Subestación', geometria: 'punto' },
  { id: 14, nombre: 'Estructura a Nivel', geometria: 'punto' },
  { id: 15, nombre: 'Estructura Subterránea', geometria: 'punto' },
  { id: 16, nombre: 'Predios', geometria: 'poligono' },
  { id: 17, nombre: 'Calles', geometria: 'linea' },
  { id: 18, nombre: 'Manzanas', geometria: 'poligono' },
];

// Redes eléctricas: baja y media tensión, aéreas y subterráneas. Se colorean por alimentador.
export const CAPAS_DE_REDES: readonly number[] = [6, 7, 8, 9];

// Área de la provincia de Galápagos, en grados. Las consultas fuera de ella se rechazan.
export const LIMITES_GALAPAGOS = { minLon: -92.5, maxLon: -88.5, minLat: -2.0, maxLat: 2.0 };

// Mapa de Geomática (la misma simbología que el visor), que dibuja los símbolos a buena resolución.
export const URL_MAPA_GIS = URL_SERVICIO_GIS.replace('/FeatureServer', '/MapServer');

// Tamaño máximo del área que se consulta a la vez (grados). Más grande no se consulta.
export const AREA_MAXIMA_GRADOS = 0.2;
// Las imágenes del mapa pueden cubrir más área (el servicio las genera sin límite de elementos).
export const AREA_MAXIMA_IMAGEN_GRADOS = 1.0;

export interface Area {
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
}

// Convierte el área de la pantalla (latitud y longitud) a la envolvente en UTM que pide el servicio.
export function envolventeGis(area: Area): string {
  const [x1, y1] = proj4('EPSG:4326', SISTEMA_GIS, [area.minLon, area.minLat]);
  const [x2, y2] = proj4('EPSG:4326', SISTEMA_GIS, [area.maxLon, area.maxLat]);
  return [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)].join(',');
}

// Respuesta de ArcGIS (JSON) a GeoJSON. Las coordenadas llegan ya en latitud y longitud (outSR=4326).
export interface FeatureGis {
  attributes: Record<string, unknown>;
  geometry?: { x?: number; y?: number; paths?: number[][][]; rings?: number[][][] } | null;
}

export interface RespuestaGis {
  features?: FeatureGis[];
  exceededTransferLimit?: boolean;
  error?: unknown;
}

export interface GeoJsonRespuesta {
  type: 'FeatureCollection';
  features: {
    type: 'Feature';
    properties: { id: number | null; valor: string | null; nombre: string | null };
    geometry: { type: 'Point' | 'MultiLineString' | 'Polygon'; coordinates: unknown } | null;
  }[];
  limitado: boolean;
}

export function esriAGeoJson(
  respuesta: RespuestaGis,
  campo: string | null = null,
  campoNombre: string | null = null,
): GeoJsonRespuesta {
  const features = (respuesta.features ?? []).map((f) => {
    const id = typeof f.attributes.OBJECTID === 'number' ? f.attributes.OBJECTID : null;
    // Valor que decide el símbolo del elemento (subtipo, alimentador...).
    const bruto = campo ? f.attributes[campo] : null;
    const valor = typeof bruto === 'string' || typeof bruto === 'number' ? String(bruto) : null;
    const g = f.geometry;
    let geometry: GeoJsonRespuesta['features'][number]['geometry'] = null;
    if (g && typeof g.x === 'number' && typeof g.y === 'number') {
      geometry = { type: 'Point', coordinates: [g.x, g.y] };
    } else if (g?.paths?.length) {
      geometry = { type: 'MultiLineString', coordinates: g.paths };
    } else if (g?.rings?.length) {
      geometry = { type: 'Polygon', coordinates: g.rings };
    }
    // Nombre de la calle, para etiquetarla (solo en la capa de Calles).
    const nombreBruto = campoNombre ? f.attributes[campoNombre] : null;
    const nombre = typeof nombreBruto === 'string' && nombreBruto.trim() !== '' ? nombreBruto.trim() : null;
    return { type: 'Feature' as const, properties: { id, valor, nombre }, geometry };
  });
  return { type: 'FeatureCollection', features, limitado: respuesta.exceededTransferLimit === true };
}

// Valida que el área esté dentro de la provincia y no sea demasiado grande.
export function validarArea(area: Area, maximo: number = AREA_MAXIMA_GRADOS): string | null {
  const valores = Object.values(area);
  if (valores.some((v) => !Number.isFinite(v))) return 'El área del mapa no es válida.';
  if (
    area.minLon < LIMITES_GALAPAGOS.minLon ||
    area.maxLon > LIMITES_GALAPAGOS.maxLon ||
    area.minLat < LIMITES_GALAPAGOS.minLat ||
    area.maxLat > LIMITES_GALAPAGOS.maxLat
  ) {
    return 'El área está fuera de la provincia de Galápagos.';
  }
  if (area.maxLon - area.minLon > maximo || area.maxLat - area.minLat > maximo) {
    return 'Acerca el mapa para ver los elementos.';
  }
  return null;
}
