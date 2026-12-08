import { Body, Controller, ForbiddenException, Get, HttpCode, Post, Put, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { PeticionAutenticada } from '../auth/tipos.js';
import { validarEnlaceGbd } from './gbd-enlace.reglas.js';
import { GbdService } from './gbd.service.js';

export const MENSAJE_GBD_ADMINISTRADOR =
  'Como administrador, descarga la GBD desde el apartado «Enlace de la GBD». El envío por correo es para los usuarios.';

// Descarga de la GBD: a los usuarios el enlace no se les muestra en pantalla, se les envía por correo. El administrador
// no lo recibe por correo: lo ve, lo descarga y lo cambia en su propio apartado.
@Controller('gbd')
@UseGuards(JwtAuthGuard)
export class GbdController {
  constructor(private readonly gbd: GbdService) {}

  // Solo las cuentas con rol usuario reciben el enlace en el correo de su cuenta.
  @Post('enlace')
  @HttpCode(200)
  enviarEnlace(@Req() req: PeticionAutenticada) {
    if (req.usuario?.rol === 'admin') throw new ForbiddenException(MENSAJE_GBD_ADMINISTRADOR);
    return this.gbd.enviarEnlace(req.usuario!.sub);
  }

  // Solo un administrador ve el enlace que se envía por correo.
  @Get('enlace')
  async verEnlace(@Req() req: PeticionAutenticada) {
    this.exigirAdministrador(req, 'ver');
    return this.gbd.detalle();
  }

  // Solo un administrador cambia el enlace que se envía por correo.
  @Put('enlace')
  async cambiarEnlace(@Req() req: PeticionAutenticada, @Body() cuerpo: unknown) {
    this.exigirAdministrador(req, 'cambiar');
    return this.gbd.guardarEnlace(validarEnlaceGbd(cuerpo), req.usuario!.sub);
  }

  private exigirAdministrador(req: PeticionAutenticada, accion: string) {
    if (req.usuario?.rol !== 'admin') {
      throw new ForbiddenException(`Solo un administrador puede ${accion} el enlace de la GBD.`);
    }
  }
}
