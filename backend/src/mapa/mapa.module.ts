import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MapaController } from './mapa.controller';
import { SimbologiaPersonalEntity } from './simbologia-personal.entity';
import { MapaService } from './mapa.service';
import { RamalesService } from './ramales.service';

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([SimbologiaPersonalEntity])],
  controllers: [MapaController],
  providers: [MapaService, RamalesService],
})
export class MapaModule {}
