import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Req,
  Put,
  Get,
  Param,
  ParseIntPipe,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Area, validarArea } from './mapa-gis';
import { RamalesService } from './ramales.service';
import { MapaService } from './mapa.service';
import type { PeticionAutenticada } from '../auth/tipos';

function exigirAdministrador(req: PeticionAutenticada): void {
  if (req.usuario?.rol !== 'admin') {
    throw new ForbiddenException('Solo un administrador puede cambiar los iconos del mapa.');
  }
}

// Capas del mapa de Geomática. Pasan por el backend para no depender de los permisos del navegador.
@Controller('mapa')
@UseGuards(JwtAuthGuard)
export class MapaController {
  constructor(
    private readonly mapa: MapaService,
    private readonly ramales: RamalesService,
  ) {}

  @Get('capas')
  listarCapas() {
    return this.mapa.listarCapas();
  }

  // Iconos propios que los administradores asignan a los tipos de elemento.
  @Get('simbologia-personal')
  listarPersonal() {
    return this.mapa.listarPersonal();
  }

  @Put('simbologia-personal')
  guardarPersonal(@Req() req: PeticionAutenticada, @Body() body: Record<string, unknown>) {
    exigirAdministrador(req);
    return this.mapa.guardarPersonal(body ?? {});
  }

  @Delete('simbologia-personal/:capa/:valor')
  async quitarPersonal(
    @Req() req: PeticionAutenticada,
    @Param('capa', ParseIntPipe) capa: number,
    @Param('valor') valor: string,
  ) {
    exigirAdministrador(req);
    await this.mapa.quitarPersonal(capa, valor);
    return { capa, valor };
  }

  // Símbolos de las capas (iconos y colores del visor de Geomática).
  @Get('simbologia')
  simbologia() {
    return this.mapa.simbologia();
  }

  // Imagen del área visible con los elementos de las capas encendidas (PNG).
  @Get('imagen')
  async imagen(
    @Query('minLon') minLon: string,
    @Query('minLat') minLat: string,
    @Query('maxLon') maxLon: string,
    @Query('maxLat') maxLat: string,
    @Query('ancho') ancho: string,
    @Query('alto') alto: string,
    @Query('capas') capas: string,
    @Query('seleccion') seleccion: string | undefined,
    @Res({ passthrough: true }) respuesta: Response,
  ) {
    const area = { minLon: Number(minLon), minLat: Number(minLat), maxLon: Number(maxLon), maxLat: Number(maxLat) };
    if (Object.values(area).some((v) => Number.isNaN(v))) {
      throw new BadRequestException('Indica minLon, minLat, maxLon y maxLat.');
    }
    const ids = (capas ?? '').split(',').map((c) => Number(c)).filter((n) => Number.isInteger(n));
    let seleccionMapa: Record<number, string[]> = {};
    try {
      const datos = seleccion ? (JSON.parse(seleccion) as Record<string, unknown>) : {};
      for (const [capa, valores] of Object.entries(datos)) {
        if (Array.isArray(valores)) seleccionMapa[Number(capa)] = valores.filter((v): v is string => typeof v === 'string');
      }
    } catch {
      throw new BadRequestException('El filtro de tipos no es válido.');
    }
    const png = await this.mapa.imagen(area, Number(ancho), Number(alto), ids, seleccionMapa);
    respuesta.set({ 'Cache-Control': 'no-store' });
    return new StreamableFile(png, { type: 'image/png' });
  }

  // Ramales a las casas del área (tramos de baja tensión que salen de un poste y terminan en el aire), por capa.
  // El mapa los oculta. Solo se atienden zonas pequeñas.
  @Get('ramales')
  async ramalesOcultos(
    @Query('minLon') minLon: string,
    @Query('minLat') minLat: string,
    @Query('maxLon') maxLon: string,
    @Query('maxLat') maxLat: string,
  ) {
    const area = { minLon: Number(minLon), minLat: Number(minLat), maxLon: Number(maxLon), maxLat: Number(maxLat) };
    if (Object.values(area).some((v) => Number.isNaN(v))) {
      throw new BadRequestException('Indica minLon, minLat, maxLon y maxLat.');
    }
    const problema = validarArea(area, 0.02);
    if (problema) throw new BadRequestException(problema);
    return this.ramales.ocultos(area);
  }

  @Get('capas/:id')
  elementos(
    @Param('id', ParseIntPipe) id: number,
    @Query('minLon') minLon?: string,
    @Query('minLat') minLat?: string,
    @Query('maxLon') maxLon?: string,
    @Query('maxLat') maxLat?: string,
  ) {
    const area: Area = {
      minLon: Number(minLon),
      minLat: Number(minLat),
      maxLon: Number(maxLon),
      maxLat: Number(maxLat),
    };
    if (Object.values(area).some((v) => Number.isNaN(v))) {
      throw new BadRequestException('Indica minLon, minLat, maxLon y maxLat.');
    }
    return this.mapa.elementos(id, area);
  }
}
