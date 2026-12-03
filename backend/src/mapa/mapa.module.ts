import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MapaController } from './mapa.controller';
import { SimbologiaPersonalEntity } from './simbologia-personal.entity';
import { MapaService } from './mapa.service';

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([SimbologiaPersonalEntity])],
  controllers: [MapaController],
  providers: [MapaService],
  // El reporte de las solicitudes usa el servicio del mapa para dibujar los elementos de la zona.
  exports: [MapaService],
})
export class MapaModule {}
