import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { PeticionAutenticada } from '../auth/tipos';
import {
  DESTINOS_SOLICITUD,
  DestinoSolicitud,
  TIPOS_SOLICITUD,
  TipoSolicitud,
} from './solicitud.entity';
import { DatosSolicitud, SolicitudesService } from './solicitudes.service';

const CANTIDAD_MAXIMA = 1000;

function textoRequerido(valor: unknown, nombre: string): string {
  if (typeof valor !== 'string' || valor.trim() === '') {
    throw new BadRequestException(`${nombre} es obligatorio.`);
  }
  return valor.trim();
}

function validarSolicitud(body: unknown): DatosSolicitud {
  const datos = (body ?? {}) as Record<string, unknown>;

  if (!TIPOS_SOLICITUD.includes(datos.tipoElemento as TipoSolicitud)) {
    throw new BadRequestException(`El tipo debe ser uno de: ${TIPOS_SOLICITUD.join(', ')}.`);
  }
  const cantidad = datos.cantidad;
  if (!Number.isInteger(cantidad) || (cantidad as number) < 1 || (cantidad as number) > CANTIDAD_MAXIMA) {
    throw new BadRequestException(`La cantidad debe ser un entero entre 1 y ${CANTIDAD_MAXIMA}.`);
  }
  if (!DESTINOS_SOLICITUD.includes(datos.destino as DestinoSolicitud)) {
    throw new BadRequestException(`El destino debe ser uno de: ${DESTINOS_SOLICITUD.join(', ')}.`);
  }

  const observaciones = datos.observaciones;
  if (observaciones !== undefined && typeof observaciones !== 'string') {
    throw new BadRequestException('Las observaciones deben ser texto.');
  }

  return {
    tipoElemento: datos.tipoElemento as TipoSolicitud,
    cantidad: cantidad as number,
    destino: datos.destino as DestinoSolicitud,
    proyecto: textoRequerido(datos.proyecto, 'El proyecto o motivo'),
    ubicacion: textoRequerido(datos.ubicacion, 'La ubicación'),
    observaciones: (observaciones as string | undefined)?.trim() ?? '',
  };
}

@Controller('solicitudes')
@UseGuards(JwtAuthGuard)
export class SolicitudesController {
  constructor(private readonly solicitudes: SolicitudesService) {}

  @Post()
  crear(@Req() req: PeticionAutenticada, @Body() body: unknown) {
    return this.solicitudes.crear(req.usuario!.sub, validarSolicitud(body));
  }

  // Solo los administradores pueden consultar todas las solicitudes.
  @Get('admin/todas')
  listarTodas(@Req() req: PeticionAutenticada) {
    if (req.usuario?.rol !== 'admin') {
      throw new ForbiddenException(
        'No tienes permisos para consultar todas las solicitudes.',
      );
    }

    return this.solicitudes.listarTodas();
  }

  // Solo devuelve las solicitudes del usuario que consulta.
  @Get()
  listar(@Req() req: PeticionAutenticada) {
    return this.solicitudes.listarDe(req.usuario!.sub);
  }

  @Patch(':id/aprobar')
  aprobar(
    @Req() req: PeticionAutenticada,
    @Param('id') idTexto: string,
  ) {
    // Comprobar que el usuario sea administrador.
    if (req.usuario?.rol !== 'admin') {
      throw new ForbiddenException(
        'No tienes permisos para aprobar solicitudes.',
      );
    }

    
    
    // Comprobar que el ID sea un número entero positivo.
    const id = Number(idTexto);

    if (!Number.isInteger(id) || id < 1) {
      throw new BadRequestException('El ID de la solicitud no es válido.');
    }

    return this.solicitudes.aprobar(id);
  }
  
  @Patch(':id/rechazar')
  rechazar(
    @Req() req: PeticionAutenticada,
    @Param('id') idTexto: string,
    @Body() body: { motivo?: string },
  ) {
    if (req.usuario?.rol !== 'admin') {
      throw new ForbiddenException(
        'No tienes permisos para rechazar solicitudes.',
      );
    }

    const id = Number(idTexto);

    if (!Number.isInteger(id) || id < 1) {
      throw new BadRequestException('El ID de la solicitud no es válido.');
    }

    const motivo = textoRequerido(
      body?.motivo,
      'El motivo del rechazo',
    );

    return this.solicitudes.rechazar(id, motivo);
  }
}

