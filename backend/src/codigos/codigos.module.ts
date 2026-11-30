import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogoModule } from '../catalogo/catalogo.module';
import { CodigoLiberadoEntity } from './codigo-liberado.entity';
import { ContadorCodigoEntity } from './contador-codigo.entity';
import { CodigosService } from './codigos.service';

@Module({
  imports: [TypeOrmModule.forFeature([ContadorCodigoEntity, CodigoLiberadoEntity]), CatalogoModule],
  providers: [CodigosService],
  exports: [CodigosService],
})
export class CodigosModule {}
