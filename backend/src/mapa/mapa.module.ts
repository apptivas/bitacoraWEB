import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MapaController } from './mapa.controller';
import { MapaService } from './mapa.service';

@Module({
  imports: [AuthModule],
  controllers: [MapaController],
  providers: [MapaService],
})
export class MapaModule {}
