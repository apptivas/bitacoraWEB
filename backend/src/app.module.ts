
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { resolve } from 'node:path';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ArreglosModule } from './arreglos/arreglos.module';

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
  ],

  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
