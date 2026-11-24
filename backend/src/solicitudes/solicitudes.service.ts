import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DestinoSolicitud, SolicitudEntity, TipoSolicitud } from './solicitud.entity';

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
  ) {}

  crear(solicitante: string, datos: DatosSolicitud): Promise<SolicitudEntity> {
    return this.repositorio.save(this.repositorio.create({ ...datos, solicitante }));
  }

  listarDe(solicitante: string): Promise<SolicitudEntity[]> {
    return this.repositorio.find({
      where: { solicitante },
      order: { creadoEn: 'DESC', id: 'DESC' },
    });
  }
}
