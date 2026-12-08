
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { opcionesBaseDeDatos } from './base-de-datos/opciones-base-de-datos.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ArreglosModule } from './arreglos/arreglos.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CatalogoModule } from './catalogo/catalogo.module.js';
import { ContactoModule } from './contacto/contacto.module.js';
import { GbdModule } from './gbd/gbd.module.js';
import { MapaModule } from './mapa/mapa.module.js';
import { ManualesModule } from './manuales/manuales.module.js';
import { SolicitudesModule } from './solicitudes/solicitudes.module.js';
import { UsuariosModule } from './usuarios/usuarios.module.js';
import { UsuariosAdminModule } from './usuarios/usuarios-admin.module.js';
import { MailAdminModule } from './mail/mail-admin.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
  isGlobal: true,
}),
    // Turso si están TURSO_DATABASE_URL y TURSO_AUTH_TOKEN; si no, el archivo SQLite local (ver opciones-base-de-datos.ts).
    // forRootAsync espera a ConfigModule, así las variables de backend/.env ya están cargadas.
    TypeOrmModule.forRootAsync({
      useFactory: () => opcionesBaseDeDatos(process.env),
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

