
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ArregloEntity } from './arreglo.entity.js';
import { ArreglosService } from './arreglos.service.js';
import { ArreglosController } from './arreglos.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([ArregloEntity]),
  ],

  controllers: [ArreglosController],

  providers: [ArreglosService],
})
export class ArreglosModule {}
