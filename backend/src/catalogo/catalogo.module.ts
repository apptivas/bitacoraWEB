import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { CatalogoController } from './catalogo.controller';
import { CatalogoService } from './catalogo.service';
import { CategoriaCatalogoEntity } from './categoria-catalogo.entity';
import { GrupoCatalogoEntity } from './grupo-catalogo.entity';
import { OpcionCatalogoEntity } from './opcion-catalogo.entity';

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
