import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { IslaSolicitud, SolicitudEntity, TipoSolicitud } from './solicitud.entity';
import { MailService } from '../mail/mail.service';
import { aplicarFiltroCategorias } from '../comun/filtro-categorias';

// Destinatario de las notificaciones de nuevas solicitudes.
export const CORREO_ADMINISTRADOR = 'bitacorasistema572@gmail.com';

export type SolicitudConPermiso = SolicitudEntity & { puedeEliminar: boolean };

export interface DatosSolicitud {
  tipoElemento: TipoSolicitud;
  nombre: string;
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
Tipo de elemento: ${solicitud.tipoElemento}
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

  // Panel de administración: todas las solicitudes, marcando cuáles pueden eliminarse.
  // Regla: solo la más reciente de cada tipo de material puede eliminarse.
  async listarTodasConPermisos(): Promise<SolicitudConPermiso[]> {
    const todas = await this.repositorio.find({ order: { creadoEn: 'DESC', id: 'DESC' } })
    const ultimaPorTipo = new Map<TipoSolicitud, number>()
    for (const s of todas) {
      const actual = ultimaPorTipo.get(s.tipoElemento)
      if (actual === undefined || s.id > actual) ultimaPorTipo.set(s.tipoElemento, s.id)
    }
    return todas.map((s) =>
      Object.assign(s, { puedeEliminar: ultimaPorTipo.get(s.tipoElemento) === s.id }),
    ) as SolicitudConPermiso[]
  }

  // Elimina una solicitud solo si es la más reciente de su tipo de material.
  async eliminarUltimaDeTipo(id: number): Promise<{ id: number }> {
    const solicitud = await this.repositorio.findOneBy({ id })
    if (!solicitud) {
      throw new NotFoundException('La solicitud no existe.')
    }

    const ultima = await this.repositorio.findOne({
      where: { tipoElemento: solicitud.tipoElemento },
      order: { id: 'DESC' },
    })
    if (ultima?.id !== id) {
      throw new ConflictException(
        'Solo se puede eliminar la solicitud más reciente de cada tipo de material.',
      )
    }

    await this.repositorio.delete({ id })
    return { id }
  }

  // Historial compartido: todas las solicitudes del sistema, visibles para cualquier usuario con sesión.
  listarTodas(categorias: string[] = [], subcategorias: string[] = []): Promise<SolicitudEntity[]> {
    const consulta = this.repositorio.createQueryBuilder('s');
    return aplicarFiltroCategorias(consulta, 's', categorias, subcategorias)
      .orderBy('s.creadoEn', 'DESC')
      .addOrderBy('s.id', 'DESC')
      .getMany();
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
