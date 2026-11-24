
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ArregloEntity } from './arreglo.entity';
import { ArreglosService } from './arreglos.service';
import { ArreglosController } from './arreglos.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([ArregloEntity]),
  ],

  controllers: [ArreglosController],

  providers: [ArreglosService],
})
export class ArreglosModule {}
