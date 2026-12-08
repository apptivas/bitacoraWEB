import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { AuthService, esAdministradorPrincipal } from '../auth/auth.service.js';
import type { PeticionAutenticada } from '../auth/tipos.js';
import { RolUsuario } from './usuario.entity.js';
import { UsuariosService } from './usuarios.service.js';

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

// Quién puede deshabilitar una cuenta: cualquier administrador, salvo sobre sí mismo y sobre la principal; y a otro
// administrador solo lo deshabilita la principal. Devuelve el motivo si no puede, o null.
function motivoParaNoDeshabilitar(
  quien: { correo: string; esPrincipal: boolean },
  objetivo: { correo: string; rol: string },
): string | null {
  if (objetivo.correo === quien.correo) return 'No puedes deshabilitar tu propia cuenta.';
  if (esAdministradorPrincipal(objetivo.correo)) return 'La cuenta del administrador principal no se puede deshabilitar.';
  if (objetivo.rol === 'admin' && !quien.esPrincipal) return 'Solo el administrador principal puede deshabilitar a otro administrador.';
  return null;
}

// Quién puede restablecer la contraseña de una cuenta: cualquier administrador, salvo la propia (para eso está
// "¿Olvidaste tu contraseña?") y la de la principal; a otro administrador solo la restablece la principal. Devuelve el
// motivo si no puede, o null.
function motivoParaNoRestablecer(
  quien: { correo: string; esPrincipal: boolean },
  objetivo: { correo: string; rol: string },
): string | null {
  if (objetivo.correo === quien.correo) return 'Para cambiar tu propia contraseña usa "¿Olvidaste tu contraseña?" en el inicio de sesión.';
  if (esAdministradorPrincipal(objetivo.correo)) return 'La contraseña del administrador principal no se puede restablecer desde aquí.';
  if (objetivo.rol === 'admin' && !quien.esPrincipal) return 'Solo el administrador principal puede restablecer la contraseña de otro administrador.';
  return null;
}

// Gestión de cuentas: solo las cuentas con rol admin llegan aquí.
@Controller('admin/usuarios')
@UseGuards(JwtAuthGuard)
export class UsuariosAdminController {
  constructor(
    private readonly usuarios: UsuariosService,
    private readonly auth: AuthService,
  ) {}

  // puedeCambiarRol y puedeDeshabilitar los calcula el servidor: la pantalla no decide nada por su cuenta.
  @Get()
  async listar(@Req() req: PeticionAutenticada) {
    exigirAdministrador(req);
    const principal = process.env.ADMINISTRADOR_PRINCIPAL?.trim().toLowerCase();
    const soyPrincipal = esAdministradorPrincipal(req.usuario!.sub);
    const quien = { correo: req.usuario!.sub, esPrincipal: soyPrincipal };
    const cuentas = await this.usuarios.listar();
    return cuentas.map((c) => {
      const esPrincipal = c.correo === principal;
      return {
        ...c,
        esPrincipal,
        puedeCambiarRol: soyPrincipal && !esPrincipal,
        // Habilitar de nuevo una cuenta deshabilitada sigue las mismas reglas.
        puedeDeshabilitar: motivoParaNoDeshabilitar(quien, c) === null,
        // Solo las cuentas activas tienen contraseña que restablecer.
        puedeRestablecerClave: c.estado === 'activa' && motivoParaNoRestablecer(quien, c) === null,
      };
    });
  }

  // Ayuda a un usuario que olvidó su contraseña: genera una temporal, se la envía por correo y se la devuelve al
  // administrador una sola vez. Mismas reglas que deshabilitar (no la propia, no la principal, a otro administrador solo
  // la principal) y solo sobre cuentas activas.
  @Post(':correo/restablecer-clave')
  async restablecerClave(@Req() req: PeticionAutenticada, @Param('correo') correo: string) {
    exigirAdministrador(req);
    const correoNormalizado = correo.trim().toLowerCase();
    const objetivo = await this.usuarios.buscarPorCorreo(correoNormalizado);
    if (!objetivo) {
      throw new NotFoundException('No existe una cuenta con ese correo.');
    }
    const motivo = motivoParaNoRestablecer(
      { correo: req.usuario!.sub, esPrincipal: esAdministradorPrincipal(req.usuario!.sub) },
      objetivo,
    );
    if (motivo) throw new ForbiddenException(motivo);
    return this.auth.restablecerClaveDeCuenta(correoNormalizado);
  }

  // Deshabilita o vuelve a habilitar una cuenta. Una cuenta deshabilitada no puede ingresar y sus sesiones dejan de servir.
  @Patch(':correo/habilitada')
  async cambiarHabilitada(
    @Req() req: PeticionAutenticada,
    @Param('correo') correo: string,
    @Body() body: { habilitada?: unknown },
  ) {
    exigirAdministrador(req);
    if (typeof body?.habilitada !== 'boolean') {
      throw new BadRequestException('Indica si la cuenta queda habilitada (true) o deshabilitada (false).');
    }
    const correoNormalizado = correo.trim().toLowerCase();
    const objetivo = await this.usuarios.buscarPorCorreo(correoNormalizado);
    if (!objetivo) {
      throw new NotFoundException('No existe una cuenta con ese correo.');
    }
    const soyPrincipal = esAdministradorPrincipal(req.usuario!.sub);
    if (!body.habilitada) {
      const motivo = motivoParaNoDeshabilitar({ correo: req.usuario!.sub, esPrincipal: soyPrincipal }, objetivo);
      if (motivo) throw new ForbiddenException(motivo);
    } else if (objetivo.rol === 'admin' && !soyPrincipal) {
      // Solo la principal toca a otro administrador, también para volver a habilitarlo.
      throw new ForbiddenException('Solo el administrador principal puede habilitar a otro administrador.');
    }
    await this.usuarios.cambiarHabilitada(correoNormalizado, body.habilitada);
    return { correo: correoNormalizado, habilitada: body.habilitada };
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
