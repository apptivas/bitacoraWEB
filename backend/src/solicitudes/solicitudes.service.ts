import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { IslaSolicitud, SolicitudEntity } from './solicitud.entity';
import { MailService } from '../mail/mail.service';
import { aplicarFiltroCategorias } from '../comun/filtro-categorias';

// Destinatario de las notificaciones de nuevas solicitudes.
export const CORREO_ADMINISTRADOR = 'bitacorasistema572@gmail.com';

export type SolicitudConPermiso = SolicitudEntity & { puedeEliminar: boolean };

export interface DatosSolicitud {
  detalles: string;
  isla: IslaSolicitud;
  cantidad: number;
  destino: string;
  ubicacion: string | null;
  categoria: string;
  subcategoria: string | null;
}

@Injectable()
export class SolicitudesService {
  constructor(
    @InjectRepository(SolicitudEntity)
    private readonly repositorio: Repository<SolicitudEntity>,
    private readonly mailService: MailService,
  ) {}

  async crear(solicitante: string, datos: DatosSolicitud): Promise<SolicitudEntity> {
    const solicitud = await this.repositorio.save(
      this.repositorio.create({ ...datos, solicitante }),
    );

    // Si el correo falla, la solicitud ya quedó guardada: solo se registra el error.
    try {
      await this.mailService.enviarCorreo(
        CORREO_ADMINISTRADOR,
        'Nueva solicitud de materiales - Bitácora',
        `Se ha registrado una nueva solicitud de materiales.

Solicitante: ${solicitud.solicitante}
Categoría: ${solicitud.categoria}${solicitud.subcategoria ? ` · ${solicitud.subcategoria}` : ''}
Detalles: ${solicitud.detalles}
Cantidad: ${solicitud.cantidad}
Destino: ${solicitud.destino}
Ubicación: ${solicitud.ubicacion ?? 'por marcar en el mapa'}

ID de solicitud: ${solicitud.id}

Ingresa a Bitácora para revisar esta solicitud.`,
      );
    } catch (error) {
      console.error('No se pudo notificar al administrador:', error);
    }

    return solicitud;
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

    await this.repositorio.delete({ id })
    return { id }
  }

  // Historial compartido: todas las solicitudes del sistema, para cualquier usuario con sesión.
  // puedeEliminar solo es true para administradores y solo en la más reciente de cada tipo.
  // La regla se calcula sobre toda la tabla, no sobre la lista filtrada.
  async listarTodas(
    categorias: string[] = [],
    subcategorias: string[] = [],
    esAdmin = false,
  ): Promise<SolicitudConPermiso[]> {
    const consulta = this.repositorio.createQueryBuilder('s');
    const filtradas = await aplicarFiltroCategorias(consulta, 's', categorias, subcategorias)
      .orderBy('s.creadoEn', 'DESC')
      .addOrderBy('s.id', 'DESC')
      .getMany();

    const ultimas = await this.repositorio
      .createQueryBuilder('s')
      .select('s.categoria', 'tipo')
      .addSelect('MAX(s.id)', 'maxId')
      .groupBy('s.categoria')
      .getRawMany<{ tipo: string; maxId: number }>();
    const ultimaPorTipo = new Map(ultimas.map((u) => [u.tipo, Number(u.maxId)]));

    return filtradas.map((s) =>
      Object.assign(s, {
        puedeEliminar: esAdmin && ultimaPorTipo.get(s.categoria) === s.id,
      }),
    ) as SolicitudConPermiso[];
  }

  listarDe(
    solicitante: string,
    categorias: string[] = [],
    subcategorias: string[] = [],
  ): Promise<SolicitudEntity[]> {
    const consulta = this.repositorio
      .createQueryBuilder('s')
      .where('s.solicitante = :solicitante', { solicitante });
    return aplicarFiltroCategorias(consulta, 's', categorias, subcategorias)
      .orderBy('s.creadoEn', 'DESC')
      .addOrderBy('s.id', 'DESC')
      .getMany();
  }
}
