import {
  BadRequestException,
  Controller,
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
import { Area } from './mapa-gis';
import { MapaService } from './mapa.service';

// Capas del mapa de Geomática. Pasan por el backend para no depender de los permisos del navegador.
@Controller('mapa')
@UseGuards(JwtAuthGuard)
export class MapaController {
  constructor(private readonly mapa: MapaService) {}

  @Get('capas')
  listarCapas() {
    return this.mapa.listarCapas();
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
    @Res({ passthrough: true }) respuesta: Response,
  ) {
    const area = { minLon: Number(minLon), minLat: Number(minLat), maxLon: Number(maxLon), maxLat: Number(maxLat) };
    if (Object.values(area).some((v) => Number.isNaN(v))) {
      throw new BadRequestException('Indica minLon, minLat, maxLon y maxLat.');
    }
    const ids = (capas ?? '').split(',').map((c) => Number(c)).filter((n) => Number.isInteger(n));
    const png = await this.mapa.imagen(area, Number(ancho), Number(alto), ids);
    respuesta.set({ 'Cache-Control': 'no-store' });
    return new StreamableFile(png, { type: 'image/png' });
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
