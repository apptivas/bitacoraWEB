
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { resolve } from 'node:path';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ArreglosModule } from './arreglos/arreglos.module';
import { AuthModule } from './auth/auth.module';
import { ElementosModule } from './elementos/elementos.module';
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
    UsuariosModule,
    UsuariosAdminModule,
    AuthModule,
    ElementosModule,
    SolicitudesModule,
    ManualesModule,
    MailAdminModule,
  ],

  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}

