import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogoModule } from '../catalogo/catalogo.module.js';
import { CodigosModule } from '../codigos/codigos.module.js';
import { MailModule } from '../mail/mail.module.js';
import { ImagenAreaService } from '../mapa/imagen-area.service.js';
import { MapaModule } from '../mapa/mapa.module.js';
import { SolicitudEntity } from './solicitud.entity.js';
import { SolicitudesController } from './solicitudes.controller.js';
import { SolicitudesService } from './solicitudes.service.js';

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
