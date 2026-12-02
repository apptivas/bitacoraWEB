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
import { DatosSolicitud, ElementoSolicitud, SolicitudesService } from './solicitudes.service';

const CANTIDAD_MAXIMA = 1000;

function textoRequerido(valor: unknown, nombre: string): string {
  if (typeof valor !== 'string' || valor.trim() === '') {
    throw new BadRequestException(`${nombre} es obligatorio.`);
  }
  return valor.trim();
}

// Nombres cortos (proyecto y solicitante): obligatorios y de hasta 150 caracteres.
const NOMBRE_MAXIMO = 150;

function nombreRequerido(valor: unknown, nombre: string): string {
  const texto = textoRequerido(valor, nombre);
  if (texto.length > NOMBRE_MAXIMO) {
    throw new BadRequestException(`${nombre} no puede pasar de ${NOMBRE_MAXIMO} caracteres.`);
  }
  return texto;
}

// Máximo de tipos de elemento distintos en una misma solicitud.
const ELEMENTOS_MAXIMOS = 20;

async function validarElemento(crudo: unknown, catalogo: CatalogoService): Promise<ElementoSolicitud> {
  const datos = (crudo ?? {}) as Record<string, unknown>;
  const cantidad = datos.cantidad;
  if (!Number.isInteger(cantidad) || (cantidad as number) < 1 || (cantidad as number) > CANTIDAD_MAXIMA) {
    throw new BadRequestException(`La cantidad debe ser un entero entre 1 y ${CANTIDAD_MAXIMA}.`);
  }
  const categoria = typeof datos.categoria === 'string' ? datos.categoria : '';
  const subcategoria = await catalogo.validarSubcategoria(categoria, datos.subcategoria);
  return { categoria, subcategoria, cantidad: cantidad as number };
}

// Una solicitud puede pedir varios tipos de elemento ("elementos"). Los campos categoria, subcategoria y cantidad
// sueltos equivalen a una solicitud de un solo tipo.
async function validarSolicitud(body: unknown, catalogo: CatalogoService): Promise<DatosSolicitud> {
  const datos = (body ?? {}) as Record<string, unknown>;

  const crudos: unknown[] = Array.isArray(datos.elementos) ? datos.elementos : datos.elementos === undefined ? [datos] : [];
  if (crudos.length === 0) {
    throw new BadRequestException('Agrega al menos un elemento a la solicitud.');
  }
  if (crudos.length > ELEMENTOS_MAXIMOS) {
    throw new BadRequestException(`Una solicitud admite hasta ${ELEMENTOS_MAXIMOS} tipos de elemento.`);
  }

  const elementos: ElementoSolicitud[] = [];
  const vistos = new Set<string>();
  for (const crudo of crudos) {
    const elemento = await validarElemento(crudo, catalogo);
    const clave = `${elemento.categoria}|${elemento.subcategoria ?? ''}`;
    if (vistos.has(clave)) {
      throw new BadRequestException('No repitas el mismo tipo de elemento: ajusta su cantidad.');
    }
    vistos.add(clave);
    elementos.push(elemento);
  }
  const total = elementos.reduce((suma, e) => suma + e.cantidad, 0);
  if (total > CANTIDAD_MAXIMA) {
    throw new BadRequestException(`Una solicitud no puede pasar de ${CANTIDAD_MAXIMA} unidades en total.`);
  }

  return {
    elementos,
    detalles: textoRequerido(datos.detalles, 'El motivo de la solicitud'),
    proyecto: nombreRequerido(datos.proyecto, 'El nombre del proyecto'),
    nombreSolicitante: nombreRequerido(datos.nombreSolicitante, 'El nombre del solicitante'),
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
