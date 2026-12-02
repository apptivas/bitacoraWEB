import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { CatalogoModule } from '../catalogo/catalogo.module';
import { CodigosModule } from '../codigos/codigos.module';
import { MailModule } from '../mail/mail.module';
import { ImagenAreaService } from '../mapa/imagen-area.service';
import { RamalesService } from '../mapa/ramales.service';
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
],
  controllers: [SolicitudesController],
  providers: [SolicitudesService, ImagenAreaService, RamalesService],
})
export class SolicitudesModule {}
