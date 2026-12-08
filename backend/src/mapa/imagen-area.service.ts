import { Injectable } from '@nestjs/common';
import { URL_MAPA_GIS } from './mapa-gis.js';
import { MapaService } from './mapa.service.js';
import { Vertice } from './poligono.js';
import { VALOR_SIN_ALIMENTADOR, type Simbolo } from './simbologia-gis.js';

// Límites de la imagen, en grados. Sirven para ubicar el polígono sobre la imagen.
export interface LimitesImagen {
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
}

// Cómo se dibuja un elemento sobre la imagen del reporte: con su icono (PNG o JPEG) o, si no hay uno que se pueda usar,
// con un punto de color.
export type IconoElemento =
  | { tipo: 'imagen'; datos: Buffer; ancho: number; alto: number }
  | { tipo: 'punto'; color: [number, number, number]; radio: number };

// Poste o transformador de la zona, con su código, su ubicación y su icono, para dibujarlo en el reporte.
export interface ElementoMapa {
  codigo: string;
  categoria: 'poste' | 'transformador';
  lon: number;
  lat: number;
  icono: IconoElemento;
}

// Tramo de una red eléctrica de la zona, con el color de su alimentador, para dibujarlo en el reporte.
export interface TramoRed {
  tension: 'baja' | 'media';
  subterranea: boolean;
  color: [number, number, number];
  // Líneas del tramo, cada una con sus puntos [longitud, latitud].
  lineas: [number, number][][];
}

// Imagen del mapa de una zona de trabajo, con los límites que cubre.
export interface ImagenArea {
  imagen: Buffer;
  limites: LimitesImagen;
  // Medidas de la imagen en píxeles.
  ancho: number;
  alto: number;
  // Postes y transformadores de la zona, para dibujarlos encima con su icono y su código. Los dibuja el reporte y no el
  // servicio, cuyos iconos salen como letras sueltas.
  elementos?: ElementoMapa[];
  // Redes de baja y media tensión (aéreas y subterráneas) de la zona, para dibujarlas debajo de los elementos. Las dibuja
  // el reporte para que salgan completas, con el color de cada alimentador y en gris las que no tienen alimentador.
  redes?: TramoRed[];
}

// Imagen de 1600 x 1000 píxeles a 192 dpi: los símbolos se leen aunque el PDF se amplíe.
const ANCHO = 1600;
const ALTO = 1000;
const DPI = 192;
// Capa del servicio de Geomática que se dibuja en la imagen: las manzanas. Las redes (capas 6 a 9) y los elementos
// (postes, capa 11, y transformadores, capa 5) se dibujan encima en el reporte (ver redesDeLaZona y elementosDeLaZona):
// el servicio no pinta los tramos sin alimentador y dibuja los símbolos de los elementos como letras sueltas.
const CAPAS_IMAGEN = [18];
// Redes de baja y media tensión, aéreas y subterráneas.
const CAPAS_REDES: { id: number; tension: TramoRed['tension']; subterranea: boolean }[] = [
  { id: 6, tension: 'baja', subterranea: false },
  { id: 7, tension: 'baja', subterranea: true },
  { id: 8, tension: 'media', subterranea: false },
  { id: 9, tension: 'media', subterranea: true },
];
// Máximo de tramos que se dibujan, para que una zona muy grande no vuelva pesado el reporte.
const TRAMOS_MAXIMOS = 4000;
// Color de los tramos sin alimentador (o con uno sin color), el mismo gris del mapa.
const COLOR_SIN_ALIMENTADOR: [number, number, number] = [123, 135, 148];
// Capas de los elementos que se dibujan encima, con el tipo de cada una. Los transformadores van primero: si hay muchos
// elementos, estos son los que se conservan.
const CAPAS_ELEMENTOS: { id: number; categoria: ElementoMapa['categoria'] }[] = [
  { id: 5, categoria: 'transformador' },
  { id: 11, categoria: 'poste' },
];
// Máximo de elementos que se dibujan: una zona muy grande llenaría la imagen de iconos que no se pueden leer.
const ELEMENTOS_MAXIMOS = 400;
// Como en el mapa, en baja tensión (capas 6 y 7) no se dibujan las acometidas (subtipos 7, 8 y 9) ni las bajantes a
// luminarias (subtipos 4, 5 y 6), que el servicio distingue por el campo SUBTIPO.
const SIN_ACOMETIDAS_NI_BAJANTES = 'SUBTIPO IS NULL OR SUBTIPO NOT IN (4, 5, 6, 7, 8, 9)';
// El polígono ocupa cerca de dos tercios de la imagen. Una zona muy pequeña se amplía hasta este mínimo (unos 130 m).
const MARGEN = 1.6;
const AMPLITUD_MINIMA_GRADOS = 0.0012;
const CACHE_MAXIMA = 50;
// Color del punto cuando un elemento no tiene un icono que se pueda dibujar.
const COLOR_PUNTO_POR_DEFECTO: [number, number, number] = [90, 98, 110];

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

// Color CSS "rgba(r,g,b,a)" a [r, g, b]. Si no se entiende, el color por defecto.
export function colorRgb(css: string): [number, number, number] {
  const numeros = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(css);
  if (!numeros) return COLOR_PUNTO_POR_DEFECTO;
  return [Number(numeros[1]), Number(numeros[2]), Number(numeros[3])];
}

// Imagen en data URL a bytes. El PDF solo admite PNG y JPEG: con otro formato (por ejemplo GIF) devuelve null.
export function datosDeImagen(dataUrl: string): Buffer | null {
  const partes = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  return partes ? Buffer.from(partes[2], 'base64') : null;
}

// Color de un tramo de red: el de su alimentador en la leyenda; si no tiene alimentador, o es uno sin color, el gris de
// "Sin alimentador" (el mismo del mapa).
export function colorDeTramo(
  alimentador: string | null,
  simbologia: { porValor: Record<string, Simbolo> } | undefined,
): [number, number, number] {
  const delAlimentador = alimentador !== null ? simbologia?.porValor[alimentador] : undefined;
  if (delAlimentador?.tipo === 'linea') return colorRgb(delAlimentador.color);
  const sinAlimentador = simbologia?.porValor[VALOR_SIN_ALIMENTADOR];
  return sinAlimentador?.tipo === 'linea' ? colorRgb(sinAlimentador.color) : COLOR_SIN_ALIMENTADOR;
}

// Icono de un elemento: el propio que asignó el administrador (el del tipo, o el general de la capa); si no, el del
// servicio de Geomática para su tipo; y si tampoco hay, el general de la capa. Lo que no se pueda dibujar es un punto.
export function iconoDeElemento(
  capa: number,
  valor: string | null,
  simbologia: { porValor: Record<string, Simbolo>; porDefecto: Simbolo } | undefined,
  propios: { capa: number; valor: string; imagen: string; ancho: number; alto: number }[],
): IconoElemento {
  const propio =
    propios.find((p) => p.capa === capa && valor !== null && p.valor === valor) ?? propios.find((p) => p.capa === capa && p.valor === '*');
  const datosPropios = propio ? datosDeImagen(propio.imagen) : null;
  if (propio && datosPropios) return { tipo: 'imagen', datos: datosPropios, ancho: propio.ancho, alto: propio.alto };

  const simbolo = (valor !== null ? simbologia?.porValor[valor] : undefined) ?? simbologia?.porDefecto;
  if (simbolo?.tipo === 'imagen') {
    const datos = datosDeImagen(simbolo.src);
    if (datos) return { tipo: 'imagen', datos, ancho: simbolo.ancho, alto: simbolo.alto };
  }
  if (simbolo?.tipo === 'punto') return { tipo: 'punto', color: colorRgb(simbolo.color), radio: simbolo.radio };
  return { tipo: 'punto', color: COLOR_PUNTO_POR_DEFECTO, radio: 3 };
}

@Injectable()
export class ImagenAreaService {
  // Imágenes ya pedidas, por polígono: el reporte se genera al registrar la solicitud y en cada descarga.
  private readonly cache = new Map<string, ImagenArea>();

  constructor(private readonly mapa: MapaService) {}

  // Redes de baja y media tensión de la zona, sin acometidas ni bajantes, con el color de cada alimentador. Si no se
  // pueden consultar, el reporte sale sin ellas.
  private async redesDeLaZona(limites: LimitesImagen): Promise<TramoRed[]> {
    try {
      const simbologia = await this.mapa.simbologia();
      const tramos: TramoRed[] = [];
      // Las cuatro capas se consultan a la vez. En baja tensión se dejan fuera las acometidas y las bajantes, igual que
      // en el mapa.
      const respuestas = await Promise.all(
        CAPAS_REDES.map(({ id, tension }) =>
          this.mapa.elementos(id, limites, tension === 'baja' ? SIN_ACOMETIDAS_NI_BAJANTES : undefined),
        ),
      );
      for (const [indice, { id, tension, subterranea }] of CAPAS_REDES.entries()) {
        const respuesta = respuestas[indice];
        for (const f of respuesta.features) {
          if (f.geometry?.type !== 'MultiLineString') continue;
          const lineas = (f.geometry.coordinates as number[][][])
            .map((linea) => linea.map(([lon, lat]): [number, number] => [lon, lat]))
            .filter((linea) => linea.length >= 2);
          if (lineas.length === 0) continue;
          tramos.push({ tension, subterranea, color: colorDeTramo(f.properties.valor, simbologia[id]), lineas });
          if (tramos.length >= TRAMOS_MAXIMOS) return tramos;
        }
      }
      return tramos;
    } catch (error) {
      console.error('No se pudieron consultar las redes de la zona para el reporte:', error);
      return [];
    }
  }

  // Postes y transformadores de la zona, con su icono. Si no se pueden consultar, el reporte sale sin ellos.
  private async elementosDeLaZona(limites: LimitesImagen): Promise<ElementoMapa[]> {
    try {
      const [simbologia, propios] = await Promise.all([this.mapa.simbologia(), this.mapa.listarPersonal()]);
      const elementos: ElementoMapa[] = [];
      // Las dos capas se consultan a la vez; el orden (transformadores primero) se conserva al recorrerlas.
      const respuestas = await Promise.all(CAPAS_ELEMENTOS.map(({ id }) => this.mapa.elementos(id, limites)));
      for (const [indice, { id, categoria }] of CAPAS_ELEMENTOS.entries()) {
        const respuesta = respuestas[indice];
        for (const f of respuesta.features) {
          const codigo = f.properties.nombre?.trim();
          const coordenadas = f.geometry?.type === 'Point' ? (f.geometry.coordinates as [number, number]) : null;
          if (!codigo || !coordenadas) continue;
          elementos.push({
            codigo,
            categoria,
            lon: coordenadas[0],
            lat: coordenadas[1],
            icono: iconoDeElemento(id, f.properties.valor, simbologia[id], propios),
          });
          if (elementos.length >= ELEMENTOS_MAXIMOS) return elementos;
        }
      }
      return elementos;
    } catch (error) {
      console.error('No se pudieron consultar los postes y transformadores de la zona para el reporte:', error);
      return [];
    }
  }

  // Imagen del mapa de la zona del polígono. Si el servicio de Geomática no responde devuelve null,
  // y el reporte se genera igual, sin imagen.
  async generar(poligono: Vertice[]): Promise<ImagenArea | null> {
    if (poligono.length < 3) return null;
    const clave = JSON.stringify(poligono);
    const guardada = this.cache.get(clave);
    if (guardada) return guardada;

    const limites = limitesDeLaZona(poligono);
    const parametros = new URLSearchParams({
      bbox: `${limites.minLon},${limites.minLat},${limites.maxLon},${limites.maxLat}`,
      bboxSR: '4326',
      imageSR: '4326',
      size: `${ANCHO},${ALTO}`,
      dpi: String(DPI),
      format: 'png32',
      transparent: 'false',
      layers: `show:${CAPAS_IMAGEN.join(',')}`,
      f: 'image',
    });
    try {
      // Por POST. El fondo, los elementos y las redes se piden a la vez.
      const [respuesta, elementos, redes] = await Promise.all([
        fetch(`${URL_MAPA_GIS}/export`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: parametros.toString(),
          signal: AbortSignal.timeout(20000),
        }),
        this.elementosDeLaZona(limites),
        this.redesDeLaZona(limites),
      ]);
      if (!respuesta.ok || !(respuesta.headers.get('content-type') ?? '').startsWith('image/')) {
        throw new Error(`HTTP ${respuesta.status}`);
      }
      const resultado: ImagenArea = {
        imagen: Buffer.from(await respuesta.arrayBuffer()),
        limites,
        ancho: ANCHO,
        alto: ALTO,
        elementos,
        redes,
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
