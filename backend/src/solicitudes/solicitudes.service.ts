import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DestinoSolicitud, SolicitudEntity, TipoSolicitud } from './solicitud.entity';
import { MailService } from '../mail/mail.service';

// Destinatario de las notificaciones de nuevas solicitudes.
export const CORREO_ADMINISTRADOR = 'bitacorasistema572@gmail.com';

export interface DatosSolicitud {
  tipoElemento: TipoSolicitud;
  cantidad: number;
  destino: DestinoSolicitud;
  proyecto: string;
  ubicacion: string;
  observaciones: string;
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
Proyecto: ${solicitud.proyecto}
Ubicación: ${solicitud.ubicacion}
Observaciones: ${solicitud.observaciones}

ID de solicitud: ${solicitud.id}

Ingresa a Bitácora para revisar esta solicitud.`,
      );
    } catch (error) {
      console.error('No se pudo notificar al administrador:', error);
    }

    return solicitud;
  }

  listarDe(solicitante: string): Promise<SolicitudEntity[]> {
    return this.repositorio.find({
      where: { solicitante },
      order: { creadoEn: 'DESC', id: 'DESC' },
    });
  }

  listarTodas(): Promise<SolicitudEntity[]> {
    return this.repositorio.find({
      order: { creadoEn: 'DESC', id: 'DESC' },
    });
  }

  async aprobar(id: number): Promise<SolicitudEntity> {
    const solicitud = await this.buscarPendiente(id);
    solicitud.estado = 'aprobada';
    const actualizada = await this.repositorio.save(solicitud);

    await this.notificarSolicitante(
      actualizada,
      'Solicitud aprobada',
      `Tu solicitud ha sido aprobada.

Tipo de elemento: ${actualizada.tipoElemento}
Cantidad: ${actualizada.cantidad}
Proyecto: ${actualizada.proyecto}
Ubicación: ${actualizada.ubicacion}

Puedes ingresar al sistema para consultar los detalles.`,
    );

    return actualizada;
  }

  async rechazar(id: number, motivo: string): Promise<SolicitudEntity> {
    const solicitud = await this.buscarPendiente(id);
    solicitud.estado = 'rechazada';
    const actualizada = await this.repositorio.save(solicitud);

    await this.notificarSolicitante(
      actualizada,
      'Solicitud rechazada',
      `Tu solicitud de materiales ha sido rechazada.

Tipo de elemento: ${actualizada.tipoElemento}
Cantidad: ${actualizada.cantidad}
Proyecto: ${actualizada.proyecto}
Ubicación: ${actualizada.ubicacion}

Motivo del rechazo:
${motivo}`,
    );

    return actualizada;
  }

  private async buscarPendiente(id: number): Promise<SolicitudEntity> {
    const solicitud = await this.repositorio.findOneBy({ id });
    if (!solicitud) {
      throw new NotFoundException('La solicitud no existe.');
    }
    if (solicitud.estado !== 'pendiente') {
      throw new ConflictException('La solicitud ya fue procesada.');
    }
    return solicitud;
  }

  private async notificarSolicitante(solicitud: SolicitudEntity, asunto: string, mensaje: string) {
    try {
      await this.mailService.enviarCorreo(solicitud.solicitante, asunto, mensaje);
    } catch (error) {
      console.error(`No se pudo enviar el correo "${asunto}":`, error);
    }
  }
}
