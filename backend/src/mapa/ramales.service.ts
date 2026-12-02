import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { Area, envolventeGis, URL_SERVICIO_GIS } from './mapa-gis';
import { Punto, ramalesALasCasas, TramoRed } from './ramales';

// Capas de tramos de baja tensión (aérea y subterránea) de las que se ocultan los ramales a las casas.
export const CAPAS_BAJA_TENSION = [6, 7];
// Capas de los apoyos de la red: postes y transformadores.
const CAPAS_APOYOS = [11, 5];
const CACHE_MAXIMA = 100;

// Ids de los ramales a las casas, por capa: { 6: [..], 7: [..] }.
export type RamalesOcultos = Record<number, number[]>;

interface RespuestaGis {
  error?: unknown;
  features?: {
    attributes: Record<string, unknown>;
    geometry?: { x?: number; y?: number; paths?: number[][][] } | null;
  }[];
}

@Injectable()
export class RamalesService {
  // Zonas ya calculadas: el mapa vuelve a pedir la misma zona al mover un poco la vista.
  private readonly cache = new Map<string, RamalesOcultos>();

  // Ramales a las casas dentro del área. Se consultan al servicio de Geomática todos los tramos de baja tensión
  // (de cualquier uso, porque sirven para saber si un extremo continúa) y los postes y transformadores.
  async ocultos(area: Area): Promise<RamalesOcultos> {
    const clave = [area.minLon, area.minLat, area.maxLon, area.maxLat].map((v) => v.toFixed(5)).join(',');
    const guardado = this.cache.get(clave);
    if (guardado) return guardado;

    const [porCapa, apoyos] = await Promise.all([
      Promise.all(CAPAS_BAJA_TENSION.map((capa) => this.tramos(capa, area))),
      Promise.all(CAPAS_APOYOS.map((capa) => this.puntos(capa, area))),
    ]);
    const ramales = ramalesALasCasas(porCapa.flat(), apoyos.flat());

    const resultado: RamalesOcultos = Object.fromEntries(CAPAS_BAJA_TENSION.map((capa) => [capa, [] as number[]]));
    for (const ramal of ramales) resultado[ramal.capa].push(ramal.id);

    if (this.cache.size >= CACHE_MAXIMA) this.cache.delete(this.cache.keys().next().value as string);
    this.cache.set(clave, resultado);
    return resultado;
  }

  private async consultar(capa: number, area: Area, campos: string): Promise<RespuestaGis> {
    const parametros = new URLSearchParams({
      where: '1=1',
      geometry: envolventeGis(area),
      geometryType: 'esriGeometryEnvelope',
      inSR: '32717',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: campos,
      returnGeometry: 'true',
      outSR: '4326',
      f: 'json',
    });
    try {
      const respuesta = await fetch(`${URL_SERVICIO_GIS}/${capa}/query?${parametros.toString()}`, {
        signal: AbortSignal.timeout(20000),
      });
      if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
      const datos = (await respuesta.json()) as RespuestaGis;
      if (datos.error) throw new Error('El servicio devolvió un error');
      return datos;
    } catch (error) {
      console.error(`No se pudo consultar la capa ${capa} para los ramales:`, error);
      throw new ServiceUnavailableException('El servicio de mapas de Geomática no respondió.');
    }
  }

  private async tramos(capa: number, area: Area): Promise<TramoRed[]> {
    const datos = await this.consultar(capa, area, 'OBJECTID,LONGITUDSISTEMA');
    const tramos: TramoRed[] = [];
    for (const f of datos.features ?? []) {
      const caminos = f.geometry?.paths;
      const id = Number(f.attributes.OBJECTID);
      if (!caminos || caminos.length === 0 || !Number.isInteger(id)) continue;
      const primero = caminos[0][0];
      const ultimoCamino = caminos[caminos.length - 1];
      const ultimo = ultimoCamino[ultimoCamino.length - 1];
      if (!primero || !ultimo) continue;
      const largo = Number(f.attributes.LONGITUDSISTEMA);
      tramos.push({
        capa,
        id,
        inicio: [primero[0], primero[1]],
        fin: [ultimo[0], ultimo[1]],
        // Si el tramo no trae su largo, se usa la distancia entre sus extremos.
        largo: Number.isFinite(largo) ? largo : Math.hypot(ultimo[0] - primero[0], ultimo[1] - primero[1]) * 111320,
      });
    }
    return tramos;
  }

  private async puntos(capa: number, area: Area): Promise<Punto[]> {
    const datos = await this.consultar(capa, area, 'OBJECTID');
    return (datos.features ?? []).flatMap((f) =>
      typeof f.geometry?.x === 'number' && typeof f.geometry?.y === 'number' ? [[f.geometry.x, f.geometry.y] as Punto] : [],
    );
  }
}
