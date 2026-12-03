import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { ContactoController } from './contacto.controller';
import { ContactoEntity } from './contacto.entity';
import { ContactoService } from './contacto.service';

@Module({
  imports: [TypeOrmModule.forFeature([ContactoEntity]), AuthModule],
  controllers: [ContactoController],
  providers: [ContactoService],
})
export class ContactoModule {}
