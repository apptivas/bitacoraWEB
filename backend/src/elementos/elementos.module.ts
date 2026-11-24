import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { ElementoEntity } from './elemento.entity';
import { ElementosController } from './elementos.controller';
import { ElementosService } from './elementos.service';

@Module({
  imports: [TypeOrmModule.forFeature([ElementoEntity]), AuthModule],
  controllers: [ElementosController],
  providers: [ElementosService],
})
export class ElementosModule {}
