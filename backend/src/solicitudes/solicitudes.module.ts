import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { CatalogoModule } from '../catalogo/catalogo.module';
import { CodigosModule } from '../codigos/codigos.module';
import { MailModule } from '../mail/mail.module';
import { ImagenAreaService } from '../mapa/imagen-area.service';
import { MapaModule } from '../mapa/mapa.module';
import { SolicitudEntity } from './solicitud.entity';
import { SolicitudesController } from './solicitudes.controller';
import { SolicitudesService } from './solicitudes.service';

@Module({
imports: [
  TypeOrmModule.forFeature([SolicitudEntity]),
  AuthModule,
  MailModule,
  CodigosModule,
  CatalogoModule,
  MapaModule,
],
  controllers: [SolicitudesController],
  providers: [SolicitudesService, ImagenAreaService],
})
export class SolicitudesModule {}
