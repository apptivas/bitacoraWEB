import { Injectable } from '@nestjs/common';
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
}
