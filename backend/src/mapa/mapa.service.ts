import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import {
  Area,
  CAPAS_GIS,
  CapaGis,
  envolventeGis,
  esriAGeoJson,
  GeoJsonRespuesta,
  RespuestaGis,
  URL_SERVICIO_GIS,
  validarArea,
} from './mapa-gis';

@Injectable()
export class MapaService {
  listarCapas(): readonly CapaGis[] {
    return CAPAS_GIS;
  }

  // Elementos de una capa dentro del área visible. El servicio exige un área de búsqueda,
  // así que nunca se pide la capa completa.
  async elementos(id: number, area: Area): Promise<GeoJsonRespuesta & { capa: string }> {
    const capa = CAPAS_GIS.find((c) => c.id === id);
    if (!capa) throw new NotFoundException('La capa no existe.');
    const problema = validarArea(area);
    if (problema) throw new BadRequestException(problema);

    const parametros = new URLSearchParams({
      where: '1=1',
      geometry: envolventeGis(area),
      geometryType: 'esriGeometryEnvelope',
      inSR: '32717',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: 'OBJECTID',
      returnGeometry: 'true',
      outSR: '4326',
      f: 'json',
    });

    let respuesta: RespuestaGis;
    try {
      const r = await fetch(`${URL_SERVICIO_GIS}/${id}/query?${parametros.toString()}`, {
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      respuesta = (await r.json()) as RespuestaGis;
    } catch {
      throw new ServiceUnavailableException('El servicio de mapas de Geomática no respondió.');
    }
    if (respuesta.error) {
      throw new ServiceUnavailableException('El servicio de mapas de Geomática no pudo consultar esta capa.');
    }
    return { ...esriAGeoJson(respuesta), capa: capa.nombre };
  }
}
