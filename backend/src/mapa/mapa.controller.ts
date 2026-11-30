import { BadRequestException, Controller, Get, Param, ParseIntPipe, Query, UseGuards } from '@nestjs/common';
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
