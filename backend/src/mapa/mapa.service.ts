import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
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
import { MetadatosCapaGis, SimbologiaCapa, simbologiaDeCapa } from './simbologia-gis';

@Injectable()
export class MapaService {
  // La simbología casi no cambia: se pide al servicio una sola vez y se guarda.
  private simbologiaCache: Promise<Record<number, SimbologiaCapa>> | null = null;

  listarCapas(): readonly CapaGis[] {
    return CAPAS_GIS;
  }

  // Símbolos de todas las capas, tal como los dibuja el visor de Geomática.
  simbologia(): Promise<Record<number, SimbologiaCapa>> {
    if (!this.simbologiaCache) {
      this.simbologiaCache = this.cargarSimbologia().catch((error: unknown) => {
        // Si falla, no se guarda el error: la próxima consulta lo vuelve a intentar.
        this.simbologiaCache = null;
        throw error;
      });
    }
    return this.simbologiaCache;
  }

  private async cargarSimbologia(): Promise<Record<number, SimbologiaCapa>> {
    const resultado: Record<number, SimbologiaCapa> = {};
    await Promise.all(
      CAPAS_GIS.map(async (capa) => {
        const metadatos = await this.consultarGis<MetadatosCapaGis>(`${URL_SERVICIO_GIS}/${capa.id}?f=json`);
        resultado[capa.id] = simbologiaDeCapa(metadatos);
      }),
    );
    return resultado;
  }

  // Elementos de una capa dentro del área visible. El servicio exige un área de búsqueda,
  // así que nunca se pide la capa completa.
  async elementos(id: number, area: Area): Promise<GeoJsonRespuesta & { capa: string }> {
    const capa = CAPAS_GIS.find((c) => c.id === id);
    if (!capa) throw new NotFoundException('La capa no existe.');
    const problema = validarArea(area);
    if (problema) throw new BadRequestException(problema);

    // El campo de simbología (subtipo, alimentador...) también se pide para elegir el icono.
    const campo = (await this.simbologia())[id]?.campo ?? null;
    const parametros = new URLSearchParams({
      where: '1=1',
      geometry: envolventeGis(area),
      geometryType: 'esriGeometryEnvelope',
      inSR: '32717',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: ['OBJECTID', campo].filter((c): c is string => !!c).join(','),
      returnGeometry: 'true',
      outSR: '4326',
      f: 'json',
    });

    const respuesta = await this.consultarGis<RespuestaGis>(
      `${URL_SERVICIO_GIS}/${id}/query?${parametros.toString()}`,
    );
    if (respuesta.error) {
      throw new ServiceUnavailableException('El servicio de mapas de Geomática no pudo consultar esta capa.');
    }
    return { ...esriAGeoJson(respuesta, campo), capa: capa.nombre };
  }

  private async consultarGis<T>(url: string): Promise<T> {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as T;
    } catch {
      throw new ServiceUnavailableException('El servicio de mapas de Geomática no respondió.');
    }
  }
}
