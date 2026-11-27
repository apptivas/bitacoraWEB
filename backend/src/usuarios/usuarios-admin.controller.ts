import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { esAdministradorPrincipal } from '../auth/auth.service';
import type { PeticionAutenticada } from '../auth/tipos';
import { RolUsuario } from './usuario.entity';
import { UsuariosService } from './usuarios.service';

function exigirAdministrador(req: PeticionAutenticada): void {
  if (req.usuario?.rol !== 'admin') {
    throw new ForbiddenException('Solo un administrador puede gestionar cuentas.');
  }
}

// Dar o quitar el rol de administrador es exclusivo de la cuenta principal.
function exigirPrincipal(req: PeticionAutenticada): void {
  if (!req.usuario || !esAdministradorPrincipal(req.usuario.sub)) {
    throw new ForbiddenException('Solo el administrador principal puede cambiar roles.');
  }
}

// Gestión de administradores: solo las cuentas con rol admin llegan aquí.
@Controller('admin/usuarios')
@UseGuards(JwtAuthGuard)
export class UsuariosAdminController {
  constructor(private readonly usuarios: UsuariosService) {}

  // puedeCambiarRol lo calcula el servidor: solo la principal, y no sobre sí misma.
  @Get()
  async listar(@Req() req: PeticionAutenticada) {
    exigirAdministrador(req);
    const principal = process.env.ADMINISTRADOR_PRINCIPAL?.trim().toLowerCase();
    const soyPrincipal = esAdministradorPrincipal(req.usuario!.sub);
    const cuentas = await this.usuarios.listar();
    return cuentas.map((c) => {
      const esPrincipal = c.correo === principal;
      return { ...c, esPrincipal, puedeCambiarRol: soyPrincipal && !esPrincipal };
    });
  }

  @Patch(':correo/rol')
  cambiarRol(
    @Req() req: PeticionAutenticada,
    @Param('correo') correo: string,
    @Body() body: { rol?: unknown },
  ) {
    exigirAdministrador(req);
    exigirPrincipal(req);
    if (body?.rol !== 'admin' && body?.rol !== 'usuario') {
      throw new BadRequestException('El rol debe ser "admin" o "usuario".');
    }
    return this.usuarios.asignarRol(
      correo.trim().toLowerCase(),
      body.rol as RolUsuario,
      process.env.ADMINISTRADOR_PRINCIPAL,
    );
  }
}
