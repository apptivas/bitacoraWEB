import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { PeticionAutenticada } from '../auth/tipos.js';
import { CatalogoService } from './catalogo.service.js';

function exigirAdministrador(req: PeticionAutenticada): void {
  if (req.usuario?.rol !== 'admin') {
    throw new ForbiddenException('Solo un administrador puede cambiar el catálogo.');
  }
}

// Catálogo de materiales. Lectura para cualquier usuario con sesión; cambios solo para administradores.
@Controller('catalogo')
@UseGuards(JwtAuthGuard)
export class CatalogoController {
  constructor(private readonly catalogo: CatalogoService) {}

  @Get()
  listar() {
    return this.catalogo.listarParaUsuarios();
  }

  @Get('administracion')
  listarParaAdministracion(@Req() req: PeticionAutenticada) {
    exigirAdministrador(req);
    return this.catalogo.listarParaAdministracion();
  }

  @Post('categorias')
  crearCategoria(@Req() req: PeticionAutenticada, @Body() body: unknown) {
    exigirAdministrador(req);
    return this.catalogo.crearCategoria(datos(body) as never);
  }

  @Post('categorias/:clave/grupos')
  crearGrupo(@Req() req: PeticionAutenticada, @Param('clave') clave: string, @Body() body: unknown) {
    exigirAdministrador(req);
    return this.catalogo.crearGrupo(clave, datos(body) as never);
  }

  @Post('grupos/:id/opciones')
  crearOpcion(
    @Req() req: PeticionAutenticada,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: unknown,
  ) {
    exigirAdministrador(req);
    return this.catalogo.crearOpcion(id, datos(body) as never);
  }

  @Delete('categorias/:clave')
  async desactivarCategoria(@Req() req: PeticionAutenticada, @Param('clave') clave: string) {
    exigirAdministrador(req);
    await this.catalogo.desactivarCategoria(clave);
    return { clave, activa: false };
  }

  @Delete('grupos/:id')
  async desactivarGrupo(@Req() req: PeticionAutenticada, @Param('id', ParseIntPipe) id: number) {
    exigirAdministrador(req);
    await this.catalogo.desactivarGrupo(id);
    return { id, activo: false };
  }

  @Delete('opciones/:id')
  async desactivarOpcion(@Req() req: PeticionAutenticada, @Param('id', ParseIntPipe) id: number) {
    exigirAdministrador(req);
    await this.catalogo.desactivarOpcion(id);
    return { id, activa: false };
  }
}

function datos(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new BadRequestException('Se esperaba un objeto con los datos.');
  }
  return body as Record<string, unknown>;
}
