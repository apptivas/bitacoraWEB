
import { Module } from '@nestjs/common';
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

@Module({
  imports: [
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
    AuthModule,
    ElementosModule,
    SolicitudesModule,
    ManualesModule,
  ],

  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
