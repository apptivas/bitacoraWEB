
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { opcionesBaseDeDatos } from './base-de-datos/opciones-base-de-datos';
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

