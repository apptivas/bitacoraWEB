import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ElementoEntity } from '../elementos/elemento.entity';
import { ContadorCodigoEntity } from './contador-codigo.entity';
import { CodigosService } from './codigos.service';

@Module({
  imports: [TypeOrmModule.forFeature([ContadorCodigoEntity, ElementoEntity])],
  providers: [CodigosService],
  exports: [CodigosService],
})
export class CodigosModule {}
