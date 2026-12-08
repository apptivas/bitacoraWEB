import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { ContactoController } from './contacto.controller.js';
import { ContactoEntity } from './contacto.entity.js';
import { ContactoService } from './contacto.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([ContactoEntity]), AuthModule],
  controllers: [ContactoController],
  providers: [ContactoService],
})
export class ContactoModule {}
