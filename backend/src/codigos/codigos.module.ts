import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogoModule } from '../catalogo/catalogo.module.js';
import { CodigoLiberadoEntity } from './codigo-liberado.entity.js';
import { ContadorCodigoEntity } from './contador-codigo.entity.js';
import { CodigosService } from './codigos.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([ContadorCodigoEntity, CodigoLiberadoEntity]), CatalogoModule],
  providers: [CodigosService],
  exports: [CodigosService],
})
export class CodigosModule {}
