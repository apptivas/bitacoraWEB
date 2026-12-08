import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  Area,
  CAPAS_DE_REDES,
  CAPAS_GIS,
  AREA_MAXIMA_IMAGEN_GRADOS,
  CapaGis,
  envolventeGis,
  esriAGeoJson,
  GeoJsonRespuesta,
  RespuestaGis,
  URL_MAPA_GIS,
  URL_SERVICIO_GIS,
  validarArea,
} from './mapa-gis.js';
import { condicionDeTipos, MetadatosCapaGis, SimbologiaCapa, simbologiaDeCapa } from './simbologia-gis.js';
import { SimbologiaPersonalEntity } from './simbologia-personal.entity.js';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

// Capa de Calles y su campo con el nombre.
// Campo con la etiqueta de cada capa: código del poste (CODIGOELEMENTO), número del transformador (TRAFO) y nombre de calle.
const CAMPO_ETIQUETA: Record<number, string> = { 11: 'CODIGOELEMENTO', 5: 'TRAFO', 17: 'NOMBREDECALLE' };

@Injectable()
export class MapaService {
  // Simbología ya leída de cada capa. Solo se guardan las capas que respondieron.
  private simbologiaCache = new Map<number, SimbologiaCapa>();

  constructor(
    @InjectRepository(SimbologiaPersonalEntity)
    private readonly personal: Repository<SimbologiaPersonalEntity>,
  ) {}

  // Iconos propios de los administradores.
  listarPersonal(): Promise<SimbologiaPersonalEntity[]> {
    return this.personal.find({ order: { capa: 'ASC', valor: 'ASC' } });
  }

  async guardarPersonal(datos: Record<string, unknown>): Promise<SimbologiaPersonalEntity> {
    const capa = Number(datos.capa);
    if (!CAPAS_GIS.some((c) => c.id === capa)) throw new BadRequestException('La capa no existe.');
    const valor = typeof datos.valor === 'string' ? datos.valor.trim() : '';
    if (!/^[\w.*-]{1,60}$/.test(valor)) {
      throw new BadRequestException('El tipo de elemento no es válido.');
    }
    const imagen = typeof datos.imagen === 'string' ? datos.imagen : '';
    if (!/^data:image\/(png|jpeg|gif);base64,[A-Za-z0-9+/=]+$/.test(imagen) || imagen.length > 200000) {
      throw new BadRequestException('La imagen debe ser PNG, JPEG o GIF y pesar menos de 150 KB.');
    }
    const tamano = (medida: unknown) => (Number.isInteger(medida) ? (medida as number) : 16);
    const ancho = tamano(datos.ancho);
    const alto = tamano(datos.alto);
    if (ancho < 4 || ancho > 96 || alto < 4 || alto > 96) {
      throw new BadRequestException('El tamaño del icono debe estar entre 4 y 96 píxeles.');
    }
    return this.personal.save(this.personal.create({ capa, valor, imagen, ancho, alto }));
  }

  async quitarPersonal(capa: number, valor: string): Promise<void> {
    await this.personal.delete({ capa, valor });
  }

  listarCapas(): readonly CapaGis[] {
    return CAPAS_GIS;
  }

  // Símbolos de todas las capas, tal como los dibuja el visor de Geomática.
  // Si una capa no responde, se usa su símbolo general y las demás siguen funcionando.
  async simbologia(): Promise<Record<number, SimbologiaCapa>> {
    await Promise.all(
      CAPAS_GIS.filter((capa) => !this.simbologiaCache.has(capa.id)).map(async (capa) => {
        try {
          const metadatos = await this.consultarGis<MetadatosCapaGis>(`${URL_SERVICIO_GIS}/${capa.id}?f=json`);
          this.simbologiaCache.set(capa.id, simbologiaDeCapa(metadatos, CAPAS_DE_REDES.includes(capa.id)));
        } catch {
          // Esta capa se mostrará sin su simbología exacta, y se volverá a intentar en la próxima consulta.
        }
      }),
    );
    const resultado: Record<number, SimbologiaCapa> = {};
    for (const [id, sim] of this.simbologiaCache) resultado[id] = sim;
    return resultado;
  }

  // Elementos de una capa dentro del área visible. El servicio exige un área de búsqueda,
  // así que nunca se pide la capa completa.
  // donde: filtro opcional del servicio (solo lo usa el sistema por dentro, por ejemplo el reporte para dejar fuera las
  // acometidas); por defecto se piden todos los elementos del área.
  async elementos(id: number, area: Area, donde = '1=1'): Promise<GeoJsonRespuesta & { capa: string }> {
    const capa = CAPAS_GIS.find((c) => c.id === id);
    if (!capa) throw new NotFoundException('La capa no existe.');
    const problema = validarArea(area);
    if (problema) throw new BadRequestException(problema);

    // El campo de simbología (subtipo, alimentador...) también se pide para elegir el icono.
    // Si la simbología no está disponible, los elementos igual se muestran con el símbolo general.
    const campo = (await this.simbologia())[id]?.campo ?? null;
    // La capa de Calles trae el nombre de cada calle, para ponerlo sobre el mapa.
    const campoNombre = CAMPO_ETIQUETA[id] ?? null;
    const parametros = new URLSearchParams({
      where: donde,
      geometry: envolventeGis(area),
      geometryType: 'esriGeometryEnvelope',
      inSR: '32717',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: ['OBJECTID', campo, campoNombre].filter((c): c is string => !!c).join(','),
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
    return { ...esriAGeoJson(respuesta, campo, campoNombre), capa: capa.nombre };
  }

  // Imagen del mapa para el área visible, con los elementos de las capas indicadas, en PNG.
  // Los símbolos llegan con la misma simbología del visor y a buena resolución.
  // seleccion: tipos marcados en la leyenda, por capa (por ejemplo { 11: ['6', '8'] }).
  // Una capa con tipos que no tiene ninguno marcado no se dibuja.
  async imagen(
    area: Area,
    ancho: number,
    alto: number,
    capasPedidas: number[],
    seleccion: Record<number, string[]> = {},
  ): Promise<Buffer> {
    const problema = validarArea(area, AREA_MAXIMA_IMAGEN_GRADOS);
    if (problema) throw new BadRequestException(problema);
    const sim = await this.simbologia();
    const capas = capasPedidas
      .filter((id) => CAPAS_GIS.some((c) => c.id === id))
      .filter((id) => !sim[id]?.campo || (seleccion[id] ?? []).length > 0);
    if (capas.length === 0) throw new BadRequestException('Elige al menos un tipo de elemento para ver.');
    if (!Number.isInteger(ancho) || !Number.isInteger(alto) || ancho < 100 || alto < 100 || ancho > 4000 || alto > 4000) {
      throw new BadRequestException('El tamaño de la imagen no es válido.');
    }

    const filtro = this.filtrosDeTipos(capas, seleccion, sim);
    const parametros = new URLSearchParams({
      bbox: `${area.minLon},${area.minLat},${area.maxLon},${area.maxLat}`,
      bboxSR: '4326',
      imageSR: '4326',
      size: `${ancho},${alto}`,
      dpi: '192',
      format: 'png32',
      transparent: 'true',
      layers: `show:${capas.join(',')}`,
      ...(filtro ? { layerDefs: filtro } : {}),
      f: 'json',
    });
    const exportacion = await this.consultarGis<{ href?: string }>(`${URL_MAPA_GIS}/export?${parametros.toString()}`);
    if (!exportacion.href) {
      throw new ServiceUnavailableException('El servicio de mapas de Geomática no generó la imagen.');
    }
    try {
      const r = await fetch(exportacion.href, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch {
      throw new ServiceUnavailableException('El servicio de mapas de Geomática no entregó la imagen.');
    }
  }

  // Filtro del servicio: muestra solo los tipos marcados. Solo acepta valores sencillos.
  private filtrosDeTipos(
    capas: number[],
    seleccion: Record<number, string[]>,
    sim: Record<number, SimbologiaCapa>,
  ): string | undefined {
    const definiciones: Record<string, string> = {};
    for (const id of capas) {
      const campo = sim[id]?.campo;
      if (!campo) continue;
      const valores = (seleccion[id] ?? []).filter((v) => /^[\w.-]{1,60}$/.test(v));
      // Si están todos los tipos marcados no hace falta filtro (y la dirección sería demasiado larga).
      const condicion = condicionDeTipos(campo, valores, sim[id].leyenda.map((item) => item.valor));
      if (condicion) definiciones[String(id)] = condicion;
    }
    return Object.keys(definiciones).length > 0 ? JSON.stringify(definiciones) : undefined;
  }

  // Consulta al servicio, con un reintento si falla por red o por tiempo.
  private async consultarGis<T>(url: string): Promise<T> {
    let ultimoError: unknown = null;
    for (let intento = 1; intento <= 2; intento++) {
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return (await r.json()) as T;
      } catch (error) {
        ultimoError = error;
      }
    }
    console.error('Geomática no respondió:', url.split('?')[0], ultimoError);
    throw new ServiceUnavailableException('El servicio de mapas de Geomática no respondió.');
  }
}
