import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CodigoLiberadoEntity } from './codigo-liberado.entity';
import { ContadorCodigoEntity } from './contador-codigo.entity';
import { CodigosService } from './codigos.service';

@Module({
  imports: [TypeOrmModule.forFeature([ContadorCodigoEntity, CodigoLiberadoEntity])],
  providers: [CodigosService],
  exports: [CodigosService],
})
export class CodigosModule {}
