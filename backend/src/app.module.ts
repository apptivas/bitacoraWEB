
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { resolve } from 'node:path';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ArreglosModule } from './arreglos/arreglos.module';
import { AuthModule } from './auth/auth.module';
import { CatalogoModule } from './catalogo/catalogo.module';
import { ContactoModule } from './contacto/contacto.module';
import { GbdModule } from './gbd/gbd.module';
import { MapaModule } from './mapa/mapa.module';
import { ManualesModule } from './manuales/manuales.module';
import { SolicitudesModule } from './solicitudes/solicitudes.module';
import { UsuariosModule } from './usuarios/usuarios.module';
import { UsuariosAdminModule } from './usuarios/usuarios-admin.module';
import { MailAdminModule } from './mail/mail-admin.module';

@Module({
  imports: [
    ConfigModule.forRoot({
  isGlobal: true,
}),
    TypeOrmModule.forRoot({
      type: 'better-sqlite3',

      database: resolve(
        process.cwd(),
        '..',
        'SLQLITE',
        'data',
        'bitacora.sqlite',
      ),

      autoLoadEntities: true,
      synchronize: true,
    }),

    ArreglosModule,
    CatalogoModule,
    MapaModule,
    ContactoModule,
    GbdModule,
    UsuariosModule,
    UsuariosAdminModule,
    AuthModule,
    SolicitudesModule,
    ManualesModule,
    MailAdminModule,
  ],

  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}

