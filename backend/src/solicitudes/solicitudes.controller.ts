import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { PeticionAutenticada } from '../auth/tipos';
import { CatalogoService } from '../catalogo/catalogo.service';
import { listaDeQuery } from '../comun/filtro-categorias';
import { validarPoligono } from '../mapa/poligono';
import { ISLAS_SOLICITUD, IslaSolicitud } from './solicitud.entity';
import { DatosSolicitud, SolicitudesService } from './solicitudes.service';

const CANTIDAD_MAXIMA = 1000;

function textoRequerido(valor: unknown, nombre: string): string {
  if (typeof valor !== 'string' || valor.trim() === '') {
    throw new BadRequestException(`${nombre} es obligatorio.`);
  }
  return valor.trim();
}

async function validarSolicitud(body: unknown, catalogo: CatalogoService): Promise<DatosSolicitud> {
  const datos = (body ?? {}) as Record<string, unknown>;

  const cantidad = datos.cantidad;
  if (!Number.isInteger(cantidad) || (cantidad as number) < 1 || (cantidad as number) > CANTIDAD_MAXIMA) {
    throw new BadRequestException(`La cantidad debe ser un entero entre 1 y ${CANTIDAD_MAXIMA}.`);
  }
  if (!ISLAS_SOLICITUD.includes(datos.isla as IslaSolicitud)) {
    throw new BadRequestException(`La isla debe ser una de: ${ISLAS_SOLICITUD.join(', ')}.`);
  }

  const categoria = typeof datos.categoria === 'string' ? datos.categoria : '';
  const subcategoria = await catalogo.validarSubcategoria(categoria, datos.subcategoria);

  return {
    categoria,
    subcategoria,
    detalles: textoRequerido(datos.detalles, 'El motivo de la solicitud'),
    isla: datos.isla as IslaSolicitud,
    cantidad: cantidad as number,
    destino: textoRequerido(datos.destino, 'El destino (dirección)'),
    // Polígono marcado en el mapa (latitud y longitud de cada punto). Opcional por ahora.
    poligono: validarPoligono(datos.poligono),
  };
}

@Controller('solicitudes')
@UseGuards(JwtAuthGuard)
export class SolicitudesController {
  constructor(
    private readonly solicitudes: SolicitudesService,
    private readonly catalogo: CatalogoService,
  ) {}

  @Post()
  async crear(@Req() req: PeticionAutenticada, @Body() body: unknown) {
    return this.solicitudes.crear(req.usuario!.sub, await validarSolicitud(body, this.catalogo));
  }

  // Solo devuelve las solicitudes del usuario que consulta.
  @Get()
  async listar(
    @Req() req: PeticionAutenticada,
    @Query('categoria') categoria?: string | string[],
    @Query('subcategoria') subcategoria?: string | string[],
  ) {
    const categorias = listaDeQuery(categoria);
    const subcategorias = listaDeQuery(subcategoria);
    await this.catalogo.validarFiltro(categorias, subcategorias);
    return this.solicitudes.listarDe(req.usuario!.sub, categorias, subcategorias);
  }

  // Historial del sistema: todas las solicitudes. Solo para administradores.
  // Cada una indica si puede eliminarse (solo la más reciente de su tipo).
  @Get('todas')
  async listarDelSistema(
    @Req() req: PeticionAutenticada,
    @Query('categoria') categoria?: string | string[],
    @Query('subcategoria') subcategoria?: string | string[],
  ) {
    exigirAdministrador(req);
    const categorias = listaDeQuery(categoria);
    const subcategorias = listaDeQuery(subcategoria);
    await this.catalogo.validarFiltro(categorias, subcategorias);
    return this.solicitudes.listarTodas(categorias, subcategorias);
  }

  // Áreas de trabajo marcadas en el mapa: las propias del usuario (el administrador ve todas).
  @Get('areas')
  areas(@Req() req: PeticionAutenticada) {
    return this.solicitudes.areasDeTrabajo(req.usuario!.sub, req.usuario?.rol === 'admin');
  }

  // Comprobante PDF de una solicitud (todas sus unidades). Solo el solicitante o un administrador.
  @Get('numero/:numero/comprobante')
  async comprobante(
    @Req() req: PeticionAutenticada,
    @Param('numero') numero: string,
    @Res({ passthrough: true }) respuesta: Response,
  ) {
    if (!/^SOL-\d{4,}$/.test(numero)) {
      throw new BadRequestException('El número de solicitud no es válido.');
    }
    const { nombre, pdf } = await this.solicitudes.comprobantePorNumero(
      numero,
      req.usuario!.sub,
      req.usuario?.rol === 'admin',
    );
    respuesta.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${nombre}"`,
    });
    return new StreamableFile(pdf);
  }

  // Solo la solicitud más reciente de cada tipo de material puede eliminarse.
  @Delete('admin/:id')
  eliminar(@Req() req: PeticionAutenticada, @Param('id') idTexto: string) {
    exigirAdministrador(req);
    const id = Number(idTexto);
    if (!Number.isInteger(id) || id < 1) {
      throw new BadRequestException('El ID de la solicitud no es válido.');
    }
    return this.solicitudes.eliminarUltimaDeTipo(id);
  }
}

function exigirAdministrador(req: PeticionAutenticada): void {
  if (req.usuario?.rol !== 'admin') {
    throw new ForbiddenException('Solo un administrador puede hacer esto.');
  }
}
