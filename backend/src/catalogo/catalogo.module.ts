import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogoController } from './catalogo.controller.js';
import { CatalogoService } from './catalogo.service.js';
import { CategoriaCatalogoEntity } from './categoria-catalogo.entity.js';
import { GrupoCatalogoEntity } from './grupo-catalogo.entity.js';
import { OpcionCatalogoEntity } from './opcion-catalogo.entity.js';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([CategoriaCatalogoEntity, GrupoCatalogoEntity, OpcionCatalogoEntity]),
  ],
  controllers: [CatalogoController],
  providers: [CatalogoService],
  exports: [CatalogoService],
})
export class CatalogoModule {}
