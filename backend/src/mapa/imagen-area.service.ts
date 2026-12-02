import { Injectable } from '@nestjs/common';
import { URL_MAPA_GIS } from './mapa-gis';
import { Vertice } from './poligono';
import { RamalesService } from './ramales.service';

// Límites de la imagen, en grados. Sirven para ubicar el polígono sobre la imagen.
export interface LimitesImagen {
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
}

// Imagen del mapa de una zona de trabajo, con los límites que cubre.
export interface ImagenArea {
  imagen: Buffer;
  limites: LimitesImagen;
  // Medidas de la imagen en píxeles.
  ancho: number;
  alto: number;
}

// Imagen de 1600 x 1000 píxeles a 192 dpi: los símbolos se leen aunque el PDF se amplíe.
const ANCHO = 1600;
const ALTO = 1000;
const DPI = 192;
// Capas del servicio de Geomática que se dibujan: manzanas, redes (BT y MT, aéreas y subterráneas), postes y transformadores.
const CAPAS_IMAGEN = [18, 6, 7, 8, 9, 11, 5];
// Como en el mapa, en baja tensión (capas 6 y 7) no se dibujan las acometidas (subtipos 7, 8 y 9) ni las bajantes a
// luminarias (subtipos 4, 5 y 6), que el servicio distingue por el campo SUBTIPO.
const SIN_ACOMETIDAS_NI_BAJANTES = 'SUBTIPO IS NULL OR SUBTIPO NOT IN (4, 5, 6, 7, 8, 9)';
// El polígono ocupa cerca de dos tercios de la imagen. Una zona muy pequeña se amplía hasta este mínimo (unos 130 m).
const MARGEN = 1.6;
const AMPLITUD_MINIMA_GRADOS = 0.0012;
const CACHE_MAXIMA = 50;

// Zona que se muestra: rodea al polígono con un margen y respeta la proporción de la imagen.
export function limitesDeLaZona(poligono: Vertice[]): LimitesImagen {
  const lats = poligono.map(([lat]) => lat);
  const lons = poligono.map(([, lon]) => lon);
  const centroLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const centroLon = (Math.min(...lons) + Math.max(...lons)) / 2;
  let amplitudLon = Math.max((Math.max(...lons) - Math.min(...lons)) * MARGEN, AMPLITUD_MINIMA_GRADOS);
  let amplitudLat = Math.max((Math.max(...lats) - Math.min(...lats)) * MARGEN, AMPLITUD_MINIMA_GRADOS);
  // Cerca del ecuador un grado de latitud y uno de longitud miden casi lo mismo, así que la proporción en grados es la de la imagen.
  const proporcion = ANCHO / ALTO;
  if (amplitudLon / amplitudLat < proporcion) amplitudLon = amplitudLat * proporcion;
  else amplitudLat = amplitudLon / proporcion;
  return {
    minLon: centroLon - amplitudLon / 2,
    maxLon: centroLon + amplitudLon / 2,
    minLat: centroLat - amplitudLat / 2,
    maxLat: centroLat + amplitudLat / 2,
  };
}

@Injectable()
export class ImagenAreaService {
  // Imágenes ya pedidas, por polígono: el reporte se genera al registrar la solicitud y en cada descarga.
  private readonly cache = new Map<string, ImagenArea>();

  constructor(private readonly ramales: RamalesService) {}

  // Imagen del mapa de la zona del polígono. Si el servicio de Geomática no responde devuelve null,
  // y el reporte se genera igual, sin imagen.
  async generar(poligono: Vertice[]): Promise<ImagenArea | null> {
    if (poligono.length < 3) return null;
    const clave = JSON.stringify(poligono);
    const guardada = this.cache.get(clave);
    if (guardada) return guardada;

    const limites = limitesDeLaZona(poligono);
    // Como en el mapa, no se dibujan los ramales a las casas. Si no se pueden calcular, se dibuja la red completa.
    const ocultos = await this.ramales.ocultos(limites).catch((error: unknown) => {
      console.error('No se pudieron calcular los ramales a las casas para el reporte:', error);
      return {} as Record<number, number[]>;
    });
    const filtroDe = (capa: number) =>
      (ocultos[capa] ?? []).length > 0
        ? `(${SIN_ACOMETIDAS_NI_BAJANTES}) AND OBJECTID NOT IN (${ocultos[capa].join(',')})`
        : SIN_ACOMETIDAS_NI_BAJANTES;
    const parametros = new URLSearchParams({
      bbox: `${limites.minLon},${limites.minLat},${limites.maxLon},${limites.maxLat}`,
      bboxSR: '4326',
      imageSR: '4326',
      size: `${ANCHO},${ALTO}`,
      dpi: String(DPI),
      format: 'png32',
      transparent: 'false',
      layers: `show:${CAPAS_IMAGEN.join(',')}`,
      layerDefs: JSON.stringify({ 6: filtroDe(6), 7: filtroDe(7) }),
      f: 'image',
    });
    try {
      // Por POST: la lista de ramales a ocultar puede ser larga para una dirección.
      const respuesta = await fetch(`${URL_MAPA_GIS}/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: parametros.toString(),
        signal: AbortSignal.timeout(20000),
      });
      if (!respuesta.ok || !(respuesta.headers.get('content-type') ?? '').startsWith('image/')) {
        throw new Error(`HTTP ${respuesta.status}`);
      }
      const resultado: ImagenArea = {
        imagen: Buffer.from(await respuesta.arrayBuffer()),
        limites,
        ancho: ANCHO,
        alto: ALTO,
      };
      if (this.cache.size >= CACHE_MAXIMA) this.cache.delete(this.cache.keys().next().value as string);
      this.cache.set(clave, resultado);
      return resultado;
    } catch (error) {
      console.error('No se pudo obtener la imagen del área para el reporte:', error);
      return null;
    }
  }
}
