import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { generarComprobante } from '../comprobante/comprobante-pdf.js';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull, Not, Repository } from 'typeorm';
import { CodigosService } from '../codigos/codigos.service.js';
import { correoCodigosAsignados, especificacionesDe } from '../mail/plantillas-codigos.js';
import { correoAnulacion } from '../mail/plantillas-anulacion.js';
import { SolicitudEntity } from './solicitud.entity.js';
import { MailService } from '../mail/mail.service.js';
import { aplicarFiltroCategorias, filtrarPorSubcategoria } from '../comun/filtro-categorias.js';
import { CatalogoService } from '../catalogo/catalogo.service.js';
import { ImagenAreaService } from '../mapa/imagen-area.service.js';
import { Vertice, resumenPoligono } from '../mapa/poligono.js';

// Destinatario de las notificaciones de nuevas solicitudes.
export const CORREO_ADMINISTRADOR = 'bitacorasistema572@gmail.com';

export type SolicitudConPermiso = SolicitudEntity & { puedeEliminar: boolean };

// Área de trabajo marcada en el mapa, con los datos de su solicitud.
export interface AreaDeTrabajo {
  numero: string;
  categoria: string;
  subcategoria: string | null;
  unidades: number;
  detalles: string;
  proyecto: string;
  creadoEn: Date;
  poligono: [number, number][];
  // Quién la solicitó: el correo de su cuenta y el nombre que escribió (vacío en las solicitudes anteriores a que se
  // pidiera). Todos los usuarios ven las áreas de todos, y filtran por estos datos.
  solicitante: string;
  nombreSolicitante: string;
}

// Número visible de una solicitud, por ejemplo "SOL-0001".
export function formatearNumeroSolicitud(id: number): string {
  return `SOL-${String(id).padStart(4, '0')}`;
}

// Un tipo de elemento pedido y cuántas unidades.
export interface ElementoSolicitud {
  categoria: string;
  subcategoria: string | null;
  cantidad: number;
}

export interface DatosSolicitud {
  detalles: string;
  // Nombre del proyecto y de la persona que solicita.
  proyecto: string;
  nombreSolicitante: string;
  poligono: Vertice[] | null;
  // Una solicitud puede pedir varios tipos de elemento; todas sus unidades comparten el número de solicitud.
  elementos: ElementoSolicitud[];
}

// Agrupa filas por tipo de elemento (categoría y subcategoría), en el orden en que aparecen.
function agruparPorTipo(filas: SolicitudEntity[]): SolicitudEntity[][] {
  const grupos = new Map<string, SolicitudEntity[]>();
  for (const fila of filas) {
    const clave = `${fila.categoria}|${fila.subcategoria ?? ''}`;
    grupos.set(clave, [...(grupos.get(clave) ?? []), fila]);
  }
  return [...grupos.values()];
}

@Injectable()
export class SolicitudesService {
  constructor(
    @InjectRepository(SolicitudEntity)
    private readonly repositorio: Repository<SolicitudEntity>,
    private readonly mailService: MailService,
    private readonly dataSource: DataSource,
    private readonly codigos: CodigosService,
    private readonly catalogo: CatalogoService,
    private readonly imagenArea: ImagenAreaService,
  ) {}

  // Siguiente número de solicitud: uno más que el mayor usado. No depende de los ids de la base,
  // que cuentan cada unidad, así los números quedan consecutivos.
  private async siguienteNumero(manager: EntityManager): Promise<string> {
    const fila = await manager
      .getRepository(SolicitudEntity)
      .createQueryBuilder('s')
      .select('MAX(CAST(SUBSTR(s.numero, 5) AS INTEGER))', 'maximo')
      .where('s.numero IS NOT NULL')
      .getRawOne<{ maximo: number | null }>();
    return formatearNumeroSolicitud((fila?.maximo ?? 0) + 1);
  }

  // Nombre visible de un tipo de elemento, por ejemplo "Postes · 12 m · Madera".
  private async etiquetaDeTipo(categoria: string, subcategoria: string | null): Promise<string> {
    const nombre = await this.catalogo.etiquetaCategoria(categoria);
    return subcategoria ? `${nombre} · ${await this.catalogo.etiquetaSubcategoria(subcategoria)}` : nombre;
  }

  // Cada unidad pedida es una fila propia (cantidad 1) con su código, pero todas comparten
  // el mismo número de solicitud, aunque sean de distintos tipos. Se crean en una sola transacción.
  async crear(solicitante: string, datos: DatosSolicitud): Promise<SolicitudEntity[]> {
    const solicitudes = await this.dataSource.transaction(async (manager) => {
      const repositorioTx = manager.getRepository(SolicitudEntity);
      const creadas: SolicitudEntity[] = [];
      const numero = await this.siguienteNumero(manager);
      for (const elemento of datos.elementos) {
        for (let i = 0; i < elemento.cantidad; i++) {
          const guardada = await repositorioTx.save(
            repositorioTx.create({
              categoria: elemento.categoria,
              subcategoria: elemento.subcategoria,
              detalles: datos.detalles,
              proyecto: datos.proyecto,
              nombreSolicitante: datos.nombreSolicitante,
              cantidad: 1,
              solicitante,
              numero,
              poligono: datos.poligono,
            }),
          );
          await this.codigos.asignarParaSolicitud(manager, guardada);
          creadas.push(guardada);
        }
      }
      return creadas;
    });

    const primera = solicitudes[0];
    const grupos = agruparPorTipo(solicitudes);

    // Un solo correo al solicitante con todos sus números y códigos, y las especificaciones de cada tipo de elemento.
    if (solicitudes.some((s) => s.codigo)) {
      // Reporte PDF de la solicitud, adjunto al correo. Si no se pudo generar, el correo sale igual, sin adjunto.
      const reporte = await this.reportePdf(solicitudes).catch((error: unknown) => {
        console.error('No se pudo generar el reporte PDF para el correo:', error);
        return null;
      });
      const plantilla = correoCodigosAsignados({
        reporteAdjunto: reporte !== null,
        detalles: primera.detalles,
        fecha: primera.creadoEn,
        proyecto: primera.proyecto,
        nombreSolicitante: primera.nombreSolicitante,
        grupos: await Promise.all(
          grupos.map(async (grupo) => ({
            categoria: grupo[0].categoria,
            nombreCategoria: await this.catalogo.etiquetaCategoria(grupo[0].categoria),
            subcategoriaEtiqueta: grupo[0].subcategoria
              ? await this.catalogo.etiquetaSubcategoria(grupo[0].subcategoria)
              : null,
            unidades: grupo
              .filter((s) => s.codigo)
              .map((s) => ({ numero: s.numero ?? formatearNumeroSolicitud(s.id), codigo: s.codigo as string })),
          })),
        ),
      });
      try {
        await this.mailService.enviarCorreo(
          primera.solicitante,
          plantilla.asunto,
          plantilla.mensaje,
          reporte
            ? [{ nombre: `reporte-${primera.numero ?? formatearNumeroSolicitud(primera.id)}.pdf`, contenido: reporte, tipo: 'application/pdf' }]
            : [],
          plantilla.html,
        );
      } catch (error) {
        console.error('No se pudo enviar el correo con los códigos:', error);
      }
    }

    // Si el correo falla, las solicitudes ya quedaron guardadas: solo se registra el error.
    const numero = primera.numero ?? formatearNumeroSolicitud(primera.id);
    const lineas = await Promise.all(
      grupos.map(async (grupo) => `  - ${await this.etiquetaDeTipo(grupo[0].categoria, grupo[0].subcategoria)}: ${grupo.length}`),
    );
    try {
      await this.mailService.enviarCorreo(
        CORREO_ADMINISTRADOR,
        'Nueva solicitud de materiales - Bitácora',
        `Se ha registrado una nueva solicitud de materiales.

Proyecto: ${primera.proyecto}
Solicitante: ${primera.nombreSolicitante} (${primera.solicitante})
Elementos:
${lineas.join('\n')}
Motivo: ${primera.detalles}
Cantidad total: ${solicitudes.length}
Ubicación: ${resumenPoligono(primera.poligono)}

Número de solicitud: ${numero}

Ingresa a Bitácora para revisar esta solicitud.`,
      );
    } catch (error) {
      console.error('No se pudo notificar al administrador:', error);
    }

    return solicitudes;
  }

  // Elimina una solicitud solo si es la más reciente de su categoría.
  async eliminarUltimaDeTipo(id: number): Promise<{ id: number }> {
    const solicitud = await this.repositorio.findOneBy({ id })
    if (!solicitud) {
      throw new NotFoundException('La solicitud no existe.')
    }

    const ultima = await this.repositorio.findOne({
      where: { categoria: solicitud.categoria },
      order: { id: 'DESC' },
    })
    if (ultima?.id !== id) {
      throw new ConflictException(
        'Solo se puede eliminar la solicitud más reciente de cada categoría.',
      )
    }

    // Borrar la solicitud y devolver sus números al contador va en una sola transacción.
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(SolicitudEntity).delete({ id });
      await this.codigos.liberar(manager, solicitud.categoria, solicitud.codigo);
      // Si no quedan solicitudes, el número de la siguiente vuelve a empezar en 1.
      const quedan = await manager.getRepository(SolicitudEntity).count();
      if (quedan === 0) {
        await manager.query("DELETE FROM sqlite_sequence WHERE name = 'solicitudes'");
      }
    });

    // Aviso al solicitante: sus códigos quedan anulados. Si el envío falla, la anulación ya se hizo.
    if (solicitud.codigo) {
      const codigos = solicitud.codigo.split(',').map((c) => c.trim()).filter((c) => c !== '');
      const plantilla = correoAnulacion({
        numero: solicitud.numero ?? formatearNumeroSolicitud(solicitud.id),
        codigos,
      });
      try {
        await this.mailService.enviarCorreo(solicitud.solicitante, plantilla.asunto, plantilla.mensaje, [], plantilla.html);
      } catch (error) {
        console.error('No se pudo enviar el correo de anulación:', error);
      }
    }
    return { id }
  }

  // Historial del sistema: todas las solicitudes. El controlador exige administrador.
  // puedeEliminar es true solo en la más reciente de cada tipo.
  // La regla se calcula sobre toda la tabla, no sobre la lista filtrada.
  async listarTodas(
    categorias: string[] = [],
    subcategorias: string[] = [],
  ): Promise<SolicitudConPermiso[]> {
    const consulta = this.repositorio.createQueryBuilder('s');
    const todas = await aplicarFiltroCategorias(consulta, 's', categorias)
      .orderBy('s.creadoEn', 'DESC')
      .addOrderBy('s.id', 'DESC')
      .getMany();
    const filtradas = filtrarPorSubcategoria(todas, subcategorias, await this.catalogo.mapaGrupos());

    const ultimas = await this.repositorio
      .createQueryBuilder('s')
      .select('s.categoria', 'tipo')
      .addSelect('MAX(s.id)', 'maxId')
      .groupBy('s.categoria')
      .getRawMany<{ tipo: string; maxId: number }>();
    const ultimaPorTipo = new Map(ultimas.map((u) => [u.tipo, Number(u.maxId)]));

    return filtradas.map((s) =>
      Object.assign(s, {
        puedeEliminar: ultimaPorTipo.get(s.categoria) === s.id,
      }),
    ) as SolicitudConPermiso[];
  }

  async listarDe(
    solicitante: string,
    categorias: string[] = [],
    subcategorias: string[] = [],
  ): Promise<SolicitudEntity[]> {
    const consulta = this.repositorio
      .createQueryBuilder('s')
      .where('s.solicitante = :solicitante', { solicitante });
    const propias = await aplicarFiltroCategorias(consulta, 's', categorias)
      .orderBy('s.creadoEn', 'DESC')
      .addOrderBy('s.id', 'DESC')
      .getMany();
    return filtrarPorSubcategoria(propias, subcategorias, await this.catalogo.mapaGrupos());
  }

  // Reporte PDF de una solicitud (todas las filas comparten el número): un bloque por tipo de elemento,
  // con sus códigos y las especificaciones de marcado. Lo usan el correo y la descarga.
  private async reportePdf(filas: SolicitudEntity[]): Promise<Buffer> {
    const base = filas[0];
    return generarComprobante({
      numero: base.numero ?? formatearNumeroSolicitud(base.id),
      fecha: base.creadoEn,
      solicitante: base.solicitante,
      detalles: base.detalles,
      proyecto: base.proyecto,
      nombreSolicitante: base.nombreSolicitante,
      poligono: base.poligono,
      // Mapa de la zona de trabajo con el área marcada. Si no hay área, o el servicio no responde, el reporte sale sin imagen.
      imagenArea: base.poligono ? await this.imagenArea.generar(base.poligono) : null,
      elementos: await Promise.all(
        agruparPorTipo(filas).map(async (grupo) => ({
          categoria: await this.catalogo.etiquetaCategoria(grupo[0].categoria),
          subcategoria: grupo[0].subcategoria ? await this.catalogo.etiquetaSubcategoria(grupo[0].subcategoria) : null,
          cantidad: grupo.length,
          codigos: grupo.map((f) => f.codigo).filter((c): c is string => !!c),
          especificaciones: especificacionesDe(grupo[0].categoria),
        })),
      ),
    });
  }

  // Reporte PDF de un número de solicitud: incluye todas sus unidades y sus códigos.
  // Lo puede descargar quien la registró, y también el administrador.
  async comprobantePorNumero(
    numero: string,
    usuario: string,
    esAdmin: boolean,
  ): Promise<{ nombre: string; pdf: Buffer }> {
    const filas = await this.repositorio.find({ where: { numero }, order: { id: 'ASC' } });
    if (filas.length === 0) {
      throw new NotFoundException('No existe una solicitud con ese número.');
    }
    const base = filas[0];
    if (!esAdmin && base.solicitante !== usuario) {
      throw new ForbiddenException('Solo puedes descargar tus propias solicitudes.');
    }

    const pdf = await this.reportePdf(filas);
    return { nombre: `reporte-${numero}.pdf`, pdf };
  }

  // Áreas de trabajo marcadas: una por número de solicitud (todas sus unidades comparten el área).
  // Todos los usuarios (y el administrador) ven las áreas de todo el sistema, con quién las solicitó.
  async areasDeTrabajo(): Promise<AreaDeTrabajo[]> {
    const filas = await this.repositorio.find({
      where: { poligono: Not(IsNull()) },
      order: { id: 'ASC' },
    });
    const porNumero = new Map<string, SolicitudEntity[]>();
    for (const fila of filas) {
      const clave = fila.numero ?? `#${fila.id}`;
      porNumero.set(clave, [...(porNumero.get(clave) ?? []), fila]);
    }
    const areas: AreaDeTrabajo[] = [];
    // Identificador de la primera unidad de cada área, para desempatar el orden.
    const idPorArea = new Map<string, number>();
    for (const [numero, grupo] of porNumero) {
      const base = grupo[0];
      idPorArea.set(numero, base.id);
      const tipos = agruparPorTipo(grupo);
      // Con un solo tipo se muestra como siempre; con varios, la lista de tipos con sus cantidades.
      const resumen =
        tipos.length === 1
          ? {
              categoria: await this.catalogo.etiquetaCategoria(base.categoria),
              subcategoria: base.subcategoria ? await this.catalogo.etiquetaSubcategoria(base.subcategoria) : null,
            }
          : {
              categoria: (
                await Promise.all(
                  tipos.map(async (t) => `${await this.etiquetaDeTipo(t[0].categoria, t[0].subcategoria)} (${t.length})`),
                )
              ).join(', '),
              subcategoria: null,
            };
      areas.push({
        numero,
        ...resumen,
        unidades: grupo.length,
        detalles: base.detalles,
        proyecto: base.proyecto,
        creadoEn: base.creadoEn,
        poligono: base.poligono as [number, number][],
        solicitante: base.solicitante,
        nombreSolicitante: base.nombreSolicitante,
      });
    }
    // Las más recientes primero. La fecha llega al segundo: si dos coinciden, va antes la creada después.
    return areas.sort(
      (a, b) =>
        new Date(b.creadoEn).getTime() - new Date(a.creadoEn).getTime() || (idPorArea.get(b.numero) ?? 0) - (idPorArea.get(a.numero) ?? 0),
    );
  }
}
